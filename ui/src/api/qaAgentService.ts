import { apiClient } from "./client/apiClient";

const API_BASE = "/api/qa-agent";


export interface TestCase {
  test_id?: string;
  title: string;
  steps: string[];
  expected_result: string;
  priority?: string;
  checked?: boolean;
}

export interface TalkResponse {
  session_id: string;
  response: string;
  test_cases: TestCase[] | null;
  selenium_code: string | null;
}

export interface SessionInfo {
  id: string;
  title: string;
  preview: string;
  lastActivity: string;
  messageCount: number;
}

class QAAgentService {
  async initialize(): Promise<string> {
    const res = await apiClient.post(`${API_BASE}/initialize`);
    return res.data.session_id;
  }

  async talk(sessionId: string, message: string): Promise<TalkResponse> {
    const formData = new FormData();
    formData.append("user_input", message);

    const res = await apiClient.post(`${API_BASE}/talk/${sessionId}`, formData);
    return res.data;
  }

  async getHistory(sessionId: string): Promise<any[]> {
    try {
      const res = await apiClient.get(`${API_BASE}/history/${sessionId}`);
      return res.data.messages || [];
    } catch {
      return [];
    }
  }

  async getSessions(): Promise<SessionInfo[]> {
    try {
      const stored = localStorage.getItem("qa_sessions");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  async saveSession(session: SessionInfo): Promise<void> {
    const existing = await this.getSessions();
    const updated = [
      session,
      ...existing.filter((s) => s.id !== session.id),
    ].slice(0, 15);
    localStorage.setItem("qa_sessions", JSON.stringify(updated));
  }
}

export const qaAgentService = new QAAgentService();