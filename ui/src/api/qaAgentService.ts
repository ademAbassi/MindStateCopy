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

export interface HistoryMessage {
  type: "human" | "ai";
  content: string;
  timestamp?: string;
}

export interface SessionInfo {
  id: string;
  title: string;
  preview: string;
  lastActivity: string;
  messageCount: number;
  testCasesCount?: number;
  hasSeleniumCode?: boolean;
  messages?: { role: "user" | "assistant"; content: string }[];
  testCases?: TestCase[];
  seleniumCode?: string;
}

class QAAgentService {
  private localStorageKey = "qa_sessions_history";
  private currentSessionKey = "qa_current_session";

  async initialize(): Promise<string> {
    const res = await apiClient.post<{ session_id: string }>(`${API_BASE}/initialize`);
    
    // Créer une entrée locale pour cette session
    const sessionId = res.data.session_id;
    const newSession: SessionInfo = {
      id: sessionId,
      title: `Session ${new Date().toLocaleDateString()}`,
      preview: "Nouvelle session",
      lastActivity: new Date().toISOString(),
      messageCount: 0,
      testCasesCount: 0,
      hasSeleniumCode: false,
      messages: [],
      testCases: [],
      seleniumCode: ""
    };
    
    // Sauvegarder la session courante
    this.saveCurrentSession(sessionId, newSession);
    
    return sessionId;
  }

  async talk(sessionId: string, message: string): Promise<TalkResponse> {
    const formData = new FormData();
    formData.append("user_input", message);

    const res = await apiClient.post<TalkResponse>(`${API_BASE}/talk/${sessionId}`, formData);
    
    // Mettre à jour l'historique local
    this.updateSessionHistory(sessionId, {
      userMessage: message,
      aiResponse: res.data.response,
      testCases: res.data.test_cases || [],
      seleniumCode: res.data.selenium_code || ""
    });

    return res.data;
  }

  async rerunWithCode(
    sessionId: string,
    seleniumCode: string,
    testCases?: TestCase[]
  ): Promise<{
    session_id: string;
    results: string;
    selenium_code: string;
    test_cases: TestCase[] | null;
  }> {
    const payload = {
      selenium_code: seleniumCode,
      test_cases: testCases ?? null,
    };

    const res = await apiClient.post(`${API_BASE}/rerun/${sessionId}`, payload);
    
    // Mettre à jour l'historique local
    if (res.data.results) {
      this.updateSessionHistory(sessionId, {
        aiResponse: `Code exécuté : ${res.data.results}`,
        seleniumCode: res.data.selenium_code || seleniumCode,
        testCases: res.data.test_cases || testCases || []
      });
    }

    return res.data;
  }

  // Gestion locale de l'historique
  private saveCurrentSession(sessionId: string, session: SessionInfo): void {
    localStorage.setItem(this.currentSessionKey, JSON.stringify({ sessionId, session }));
  }

  private updateSessionHistory(
    sessionId: string, 
    update: {
      userMessage?: string;
      aiResponse?: string;
      testCases?: TestCase[];
      seleniumCode?: string;
    }
  ): void {
    try {
      // Récupérer toutes les sessions
      const allSessions = this.getLocalSessions();
      
      // Trouver ou créer la session
      let sessionIndex = allSessions.findIndex(s => s.id === sessionId);
      let session: SessionInfo;
      
      if (sessionIndex === -1) {
        // Nouvelle session
        session = {
          id: sessionId,
          title: `Session ${new Date().toLocaleDateString()}`,
          preview: update.userMessage?.substring(0, 50) || "Session QA",
          lastActivity: new Date().toISOString(),
          messageCount: 0,
          testCasesCount: 0,
          hasSeleniumCode: false,
          messages: [],
          testCases: [],
          seleniumCode: ""
        };
        allSessions.unshift(session);
        sessionIndex = 0;
      } else {
        session = allSessions[sessionIndex];
      }
      
      // Mettre à jour les messages
      if (update.userMessage) {
        session.messages = [
          ...(session.messages || []),
          { role: "user" as const, content: update.userMessage }
        ];
        session.messageCount++;
      }
      
      if (update.aiResponse) {
        session.messages = [
          ...(session.messages || []),
          { role: "assistant" as const, content: update.aiResponse }
        ];
        session.messageCount++;
      }
      
      // Mettre à jour les test cases
      if (update.testCases && update.testCases.length > 0) {
        session.testCases = update.testCases;
        session.testCasesCount = update.testCases.length;
      }
      
      // Mettre à jour le code Selenium
      if (update.seleniumCode) {
        session.seleniumCode = update.seleniumCode;
        session.hasSeleniumCode = true;
      }
      
      // Mettre à jour le titre et l'aperçu
      if (update.userMessage) {
        const previewText = update.userMessage.length > 50 
          ? update.userMessage.substring(0, 50) + "..." 
          : update.userMessage;
        session.preview = previewText;
        session.title = `Session: ${previewText}`;
      }
      
      session.lastActivity = new Date().toISOString();
      
      // Sauvegarder
      allSessions[sessionIndex] = session;
      localStorage.setItem(this.localStorageKey, JSON.stringify(allSessions));
      
    } catch (error) {
      console.error("Erreur mise à jour historique:", error);
    }
  }

  async getAllSessions(): Promise<SessionInfo[]> {
    return this.getLocalSessions();
  }

  private getLocalSessions(): SessionInfo[] {
    try {
      const stored = localStorage.getItem(this.localStorageKey);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  async loadSession(sessionId: string): Promise<SessionInfo | null> {
    const sessions = this.getLocalSessions();
    const session = sessions.find(s => s.id === sessionId);
    
    if (session) {
      // Sauvegarder comme session courante
      this.saveCurrentSession(sessionId, session);
    }
    
    return session || null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    try {
      const sessions = this.getLocalSessions();
      const filtered = sessions.filter(s => s.id !== sessionId);
      localStorage.setItem(this.localStorageKey, JSON.stringify(filtered));
    } catch (error) {
      console.error("Erreur suppression session:", error);
    }
  }

  async getCurrentSession(): Promise<{ sessionId: string | null; session: SessionInfo | null }> {
    try {
      const stored = localStorage.getItem(this.currentSessionKey);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      console.error("Erreur récupération session courante:", error);
    }
    return { sessionId: null, session: null };
  }
}

export const qaAgentService = new QAAgentService();