import { apiClient } from "./client/apiClient";

const API_BASE_V1 = "/api/qa-agent/v2";    // V1 persistent endpoints
const API_BASE_V2 = "/api/qa-agent-v2/v2"; // V2 persistent endpoints

// ============== Types ==============

export interface TestCase {
  test_id?: string;
  title: string;
  steps: string[];
  expected_result: string;
  priority?: string;
  checked?: boolean;
}

export interface TestResult {
  status: 'success' | 'failure' | 'error';
  message: string;
  details?: any;
  execution_time?: number;
}

export interface ChatResponse {
  conversation_id: string;
  response: string;
  test_cases: TestCase[] | null;
  selenium_code?: string | null;  // Only for V1
  test_results: TestResult[] | null;
  version?: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string | null;
  target_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationListResponse {
  conversations: Conversation[];
  total: number;
  limit: number;
  offset: number;
}

export interface Message {
  role: "user" | "assistant";
  content: string;
}

export interface HistoryResponse {
  session_id: string;
  messages: Message[];
}

// ============== Service ==============

class QAAgentService {
  private useV2 = false;

  constructor(useV2 = false) {
    this.useV2 = useV2;
  }

  setVersion(useV2: boolean) {
    this.useV2 = useV2;
  }

  getVersion(): boolean {
    return this.useV2;
  }

  private getApiBase(): string {
    return this.useV2 ? API_BASE_V2 : API_BASE_V1;
  }

  /**
   * Start a new conversation
   */
  async startChat(userId: string, message: string): Promise<ChatResponse> {
    const apiBase = this.getApiBase();
    console.log(`[QA Service] Starting chat - API: ${apiBase}/chat, userId: ${userId}`);

    const formData = new FormData();
    formData.append("user_id", userId);
    formData.append("message", message);

    const res = await apiClient.post<ChatResponse>(`${apiBase}/chat`, formData);
    return res.data;
  }

  /**
   * Continue an existing conversation
   */
  async continueChat(conversationId: string, userId: string, message: string): Promise<ChatResponse> {
    const apiBase = this.getApiBase();
    console.log(`[QA Service] Continuing chat - conversationId: ${conversationId}`);

    const formData = new FormData();
    formData.append("user_id", userId);
    formData.append("message", message);

    const res = await apiClient.post<ChatResponse>(`${apiBase}/chat/${conversationId}`, formData);
    return res.data;
  }

  /**
   * List all conversations for a user
   */
  async getConversations(userId: string, limit = 50, offset = 0): Promise<ConversationListResponse> {
    const apiBase = this.getApiBase();
    console.log(`[QA Service] Getting conversations - userId: ${userId}`);

    const res = await apiClient.get<ConversationListResponse>(
      `${apiBase}/conversations`,
      { params: { user_id: userId, limit, offset } }
    );
    return res.data;
  }

  /**
   * Get messages from a conversation
   */
  async getMessages(conversationId: string, userId: string): Promise<HistoryResponse> {
    const apiBase = this.getApiBase();
    console.log(`[QA Service] Getting messages - conversationId: ${conversationId}`);

    const res = await apiClient.get<HistoryResponse>(
      `${apiBase}/conversations/${conversationId}/messages`,
      { params: { user_id: userId } }
    );
    return res.data;
  }

  /**
   * Delete a conversation
   */
  async deleteConversation(conversationId: string, userId: string): Promise<void> {
    const apiBase = this.getApiBase();
    console.log(`[QA Service] Deleting conversation - conversationId: ${conversationId}`);

    await apiClient.delete(
      `${apiBase}/conversations/${conversationId}`,
      { params: { user_id: userId } }
    );
  }

  /**
   * Rerun test with modified code (V1 only)
   */
  async rerunWithCode(
    conversationId: string,
    userId: string,
    seleniumCode: string
  ): Promise<ChatResponse> {
    if (this.useV2) {
      throw new Error("Rerun is not available for V2 (MCP agent)");
    }

    const apiBase = this.getApiBase();
    console.log(`[QA Service] Rerunning test - conversationId: ${conversationId}`);

    const formData = new FormData();
    formData.append("user_id", userId);
    formData.append("selenium_code", seleniumCode);

    const res = await apiClient.post<ChatResponse>(
      `${apiBase}/chat/${conversationId}/rerun`,
      formData
    );
    return res.data;
  }
}

// Export singleton instances
export const qaAgentService = new QAAgentService(false);   // V1 (Selenium)
export const qaAgentServiceV2 = new QAAgentService(true);  // V2 (MCP)

// Export class for custom instances
export { QAAgentService };