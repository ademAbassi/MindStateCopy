import { apiClient, getAuthToken, buildApiUrl } from "./client/apiClient";

// ---------------------------------------------
// Types
// ---------------------------------------------
export interface UploadResponse {
    session_id: string;
    file_id: string;
    message: string;
}

export interface AskResponse {
    session_id: string;
    result: string;
    task: string;
    kpis?: Record<string, any>;
    pdf_url?: string;
}

export interface HistoryResponse {
    session_id: string;
    messages: Message[];
}

export interface Message {
    role: "user" | "assistant";
    content: string;
    task?: string;
    kpis?: Record<string, any>;
    pdf_url?: string;
}

export interface Conversation {
    id: string;
    sessionId: string;
    title: string;
    date: string;
    preview: string;
    messages: Message[];
}

export interface StartSessionResponse {
    conversation_id: string;
    response: string;
    file_received: boolean;
    file_info?: {
        filename: string;
        rows: number;
        columns: string[];
    };
    charts?: ChartData[];
}

export interface ChartData {
    id: string;
    type: string;  // bar, line, pie, scatter, histogram, heatmap, box
    title: string;
    plotly_json: string;  // JSON string for Plotly rendering
}

export interface ChatResponse {
    conversation_id: string;
    response: string;
    file_received?: boolean;
    kpis?: Record<string, any>;
    charts?: ChartData[];
    file_info?: {
        filename: string;
        rows: number;
        columns: string[];
    };
}

export interface ConversationDetail {
    id: string;
    user_id: string;
    title: string;
    uploaded_filename?: string;
    created_at: string;
    updated_at: string;
}

export interface HistoryResponse {
    conversation_id: string;
    messages: Message[];
    count: number;
    charts?: ChartData[];  // All charts generated in this conversation
}

export interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

export interface RagDocInfo {
    filename: string;
    size_kb: number;
}

export interface RagUploadResponse {
    status: string;
    filename: string;
    chunks_created: number;
    message: string;
}

// ---------------------------------------------
// URL (backend: /ai/api/finance-agent/v2/...)
// apiClient already adds:  http://localhost:8000/ai
// ---------------------------------------------

const API_BASE = "/api/finance-agent/v2";

// ---------------------------------------------
// LOCAL STORAGE
// ---------------------------------------------
const STORAGE_KEY = "finance-conversations";

export const getStoredConversations = (): Conversation[] => {
    if (typeof window === "undefined") return [];

    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
};

export const saveConversations = (
    conversations: Conversation[]
): void => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {
    }
};

export const deleteConversation = (
    conversationId: string
): Conversation[] => {
    const conversations = getStoredConversations();
    const updated = conversations.filter((c) => c.id !== conversationId);
    saveConversations(updated);
    return updated;
};

class FinanceAgentService {
    // Get current user ID (you may want to get this from auth context)
    private getUserId(): string {
        // TODO: Get from authentication context
        return localStorage.getItem('user_id') || 'default_user';
    }

    // Start new conversation (with optional file)
    async startSession(
        initialMessage: string,
        file?: File,
        streaming?: boolean,
        onStreamChunk?: (chunk: string) => void
    ): Promise<StartSessionResponse> {
        const formData = new FormData();
        if (file) {
            formData.append('file', file);
        }
        formData.append('user_id', this.getUserId());
        formData.append('message', initialMessage);
        formData.append('streaming', String(streaming ?? false));

        try {
            if (streaming && onStreamChunk) {
                const baseURL = apiClient.defaults.baseURL || "";
                const headers: HeadersInit = {};
                const token = getAuthToken();

                if (token) {
                    headers["Authorization"] = `Bearer ${token}`;
                }

                const response = await fetch(`${baseURL}${API_BASE}/chat`, {
                    method: "POST",
                    body: formData,
                    headers,
                });

                if (!response.ok) {
                    throw new Error(`Streaming failed: ${response.status}`);
                }

                const conversationId = response.headers.get("X-Conversation-Id") || "";
                const reader = response.body?.getReader();
                if (!reader) throw new Error("No response body");

                const decoder = new TextDecoder();
                let fullResponse = "";

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const text = decoder.decode(value, { stream: true });
                    if (text) {
                        fullResponse += text;
                        onStreamChunk(text);
                    }
                }

                return { response: fullResponse, conversation_id: conversationId, file_received: false };
            } else {
                const response = await apiClient.post(`${API_BASE}/chat`, formData);
                return response.data;
            }
        } catch (error: any) {
            console.error('[FINANCE] Start session error:', error);
            throw new Error(error.response?.data?.detail || error.message || 'Erreur lors de la création de la session');
        }
    }

    // Send message to agent (continue conversation)
    async sendMessage(
        userQuery: string,
        conversationId: string,
        file?: File,
        streaming?: boolean,
        onStreamChunk?: (chunk: string) => void
    ): Promise<ChatResponse> {
        const formData = new FormData();
        formData.append('message', userQuery);
        formData.append('user_id', this.getUserId());
        formData.append('streaming', String(streaming ?? false));

        if (file) {
            formData.append('file', file);
        }

        try {
            if (streaming && onStreamChunk) {
                const baseURL = apiClient.defaults.baseURL || "";
                const headers: HeadersInit = {};
                const token = getAuthToken();

                if (token) {
                    headers["Authorization"] = `Bearer ${token}`;
                }

                const response = await fetch(`${baseURL}${API_BASE}/chat/${conversationId}`, {
                    method: "POST",
                    body: formData,
                    headers,
                });

                if (!response.ok) {
                    throw new Error(`Streaming failed: ${response.status}`);
                }

                const reader = response.body?.getReader();
                if (!reader) throw new Error("No response body");

                const decoder = new TextDecoder();
                let fullResponse = "";

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const text = decoder.decode(value, { stream: true });
                    if (text) {
                        fullResponse += text;
                        onStreamChunk(text);
                    }
                }

                return { response: fullResponse, conversation_id: conversationId };
            } else {
                const response = await apiClient.post(`${API_BASE}/chat/${conversationId}`, formData);
                return response.data;
            }
        } catch (error: any) {
            console.error('[FINANCE] Send message error:', error);
            throw new Error(error.response?.data?.detail || error.message || 'Erreur lors de l\'envoi du message');
        }
    }

    // Get chat history
    async getHistory(conversationId: string): Promise<HistoryResponse> {
        try {
            const response = await apiClient.get(`${API_BASE}/conversations/${conversationId}/history`);
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Erreur lors de la récupération de l\'historique');
        }
    }

    // Get available conversations from backend
    async getSessions(): Promise<SessionInfo[]> {
        try {
            const response = await apiClient.get(`${API_BASE}/conversations`, {
                params: {
                    user_id: this.getUserId(),
                    limit: 10
                }
            });

            // Convert backend response to SessionInfo format
            const conversations = response.data.conversations || [];
            return conversations.map((conv: ConversationDetail) => ({
                id: conv.id,
                title: conv.title,
                preview: conv.title,
                lastActivity: conv.updated_at,
                messageCount: 0
            }));
        } catch (error: any) {
            console.error('Erreur lors de la récupération des sessions:', error);
            return [];
        }
    }

    // Get specific conversation details
    async getConversation(conversationId: string): Promise<ConversationDetail> {
        try {
            const response = await apiClient.get(`${API_BASE}/conversations/${conversationId}`);
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Conversation non trouvée');
        }
    }

    // Delete conversation from backend
    async deleteConversationFromServer(conversationId: string): Promise<void> {
        try {
            await apiClient.delete(`${API_BASE}/conversations/${conversationId}`);
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Erreur lors de la suppression');
        }
    }

    // Check if conversation is active
    async checkSession(conversationId: string): Promise<boolean> {
        try {
            await this.getConversation(conversationId);
            return true;
        } catch {
            return false;
        }
    }

    // Save session (Stub)
    async saveSession(session: any): Promise<void> {
        // Backend handles persistence. This is a stub to satisfy the UI interface.
        return;
    }

    // ── RAG Document Management ─────────────────────────────────────────

    /** Upload a PDF document for RAG ingestion */
    async uploadRagDocument(file: File): Promise<RagUploadResponse> {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await apiClient.post(`${API_BASE}/rag/docs`, formData);
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Error uploading document');
        }
    }

    /** List all RAG documents */
    async listRagDocuments(): Promise<RagDocInfo[]> {
        try {
            const response = await apiClient.get(`${API_BASE}/rag/docs`);
            return response.data;
        } catch (error: any) {
            console.error('Error listing RAG documents:', error);
            return [];
        }
    }

    /** Delete a RAG document */
    async deleteRagDocument(filename: string): Promise<void> {
        try {
            await apiClient.delete(`${API_BASE}/rag/docs/${encodeURIComponent(filename)}`);
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Error deleting document');
        }
    }
}

export const financeAgentService = new FinanceAgentService();
