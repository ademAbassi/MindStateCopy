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

export interface TestResult {
  status: 'success' | 'failure' | 'error';
  message: string;
  details?: any;
  execution_time?: number;
}

export interface TalkResponse {
  session_id: string;
  response: string;
  test_cases: TestCase[] | null;
  selenium_code: string | null;
  test_results: TestResult[] | null;
}

export interface SessionInfo {
  id: string;
  title: string;
  preview: string;
  lastActivity: string;
  messageCount: number;
  testCasesCount?: number;
  hasSeleniumCode?: boolean;
  hasTestResults?: boolean;
  messages?: { role: "user" | "assistant"; content: string }[];
  testCases?: TestCase[];
  seleniumCode?: string;
  testResults?: TestResult[];
}

interface RerunResponse {
  session_id: string;
  results: string;
  selenium_code: string;
  test_cases: TestCase[] | null;
  test_results?: TestResult[] | null;
}

class QAAgentService {
  private localStorageKey = "qa_sessions_history";
  private currentSessionKey = "qa_current_session";

  async initialize(): Promise<string> {
    const res = await apiClient.post<{ session_id: string }>(`${API_BASE}/initialize`);
    
    const sessionId = res.data.session_id;
    const newSession: SessionInfo = {
      id: sessionId,
      title: `Session ${new Date().toLocaleDateString()}`,
      preview: "Nouvelle session",
      lastActivity: new Date().toISOString(),
      messageCount: 0,
      testCasesCount: 0,
      hasSeleniumCode: false,
      hasTestResults: false,
      messages: [],
      testCases: [],
      seleniumCode: "",
      testResults: []
    };
    
    this.saveCurrentSession(sessionId, newSession);
    
    return sessionId;
  }

  async talk(sessionId: string, message: string): Promise<TalkResponse> {
    const formData = new FormData();
    formData.append("user_input", message);

    const res = await apiClient.post<TalkResponse>(`${API_BASE}/talk/${sessionId}`, formData);
    
    this.updateSessionHistory(sessionId, {
      userMessage: message,
      aiResponse: res.data.response,
      testCases: res.data.test_cases || [],
      seleniumCode: res.data.selenium_code || "",
      testResults: res.data.test_results || []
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
    test_results: TestResult[] | null;
  }> {
    const payload = {
      selenium_code: seleniumCode,
      test_cases: testCases ?? null,
    };

    const res = await apiClient.post<RerunResponse>(`${API_BASE}/rerun/${sessionId}`, payload);
    
    // Correction : le backend retourne 'results' mais pas 'test_results' dans rerun
    // On doit parser les résultats depuis le message 'results'
    let testResults: TestResult[] = [];
    
    if (res.data.results) {
      // Essayer de parser les résultats depuis le texte de résultat
      testResults = this.parseTestResultsFromText(res.data.results);
      
      this.updateSessionHistory(sessionId, {
        aiResponse: `Code exécuté : ${res.data.results.substring(0, 100)}...`,
        seleniumCode: res.data.selenium_code || seleniumCode,
        testCases: res.data.test_cases || testCases || [],
        testResults: testResults
      });
    }

    return {
      session_id: res.data.session_id,
      results: res.data.results,
      selenium_code: res.data.selenium_code,
      test_cases: res.data.test_cases,
      test_results: testResults
    };
  }

  // Méthode pour parser les résultats de tests depuis le texte
  private parseTestResultsFromText(text: string): TestResult[] {
    const results: TestResult[] = [];
    
    try {
      // Chercher les patterns de résultats dans le texte
      const lines = text.split('\n');
      let currentStatus: 'success' | 'failure' | 'error' | null = null;
      let currentMessage = '';
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        
        if (line.includes('Status:') || line.includes('Status :')) {
          // Déterminer le statut
          if (line.toLowerCase().includes('success') || line.includes('✅') || line.includes('✓')) {
            currentStatus = 'success';
          } else if (line.toLowerCase().includes('failure') || line.toLowerCase().includes('failed') || line.includes('❌') || line.includes('✗')) {
            currentStatus = 'failure';
          } else if (line.toLowerCase().includes('error') || line.includes('⚠️') || line.includes('⚠')) {
            currentStatus = 'error';
          }
        } else if (line.includes('Output Log:') || line.includes('Output Log :')) {
          // Capturer le message
          currentMessage = lines.slice(i + 1).join('\n').trim();
          break;
        } else if (line.includes('❌') || line.includes('✅') || line.includes('⚠️')) {
          // Chercher des indicateurs visuels
          if (line.includes('❌')) currentStatus = 'failure';
          if (line.includes('✅')) currentStatus = 'success';
          if (line.includes('⚠️') || line.includes('⚠')) currentStatus = 'error';
          currentMessage = line;
        }
      }
      
      if (currentStatus) {
        results.push({
          status: currentStatus,
          message: currentMessage || `Test ${currentStatus}`,
          details: { rawText: text },
          execution_time: undefined
        });
      }
    } catch (error) {
      console.error("Erreur parsing résultats:", error);
    }
    
    return results;
  }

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
      testResults?: TestResult[];
    }
  ): void {
    try {
      const allSessions = this.getLocalSessions();
      let sessionIndex = allSessions.findIndex(s => s.id === sessionId);
      let session: SessionInfo;
      
      if (sessionIndex === -1) {
        session = {
          id: sessionId,
          title: `Session ${new Date().toLocaleDateString()}`,
          preview: update.userMessage?.substring(0, 50) || "Session QA",
          lastActivity: new Date().toISOString(),
          messageCount: 0,
          testCasesCount: 0,
          hasSeleniumCode: false,
          hasTestResults: false,
          messages: [],
          testCases: [],
          seleniumCode: "",
          testResults: []
        };
        allSessions.unshift(session);
        sessionIndex = 0;
      } else {
        session = allSessions[sessionIndex];
      }
      
      if (update.userMessage) {
        session.messages = [
          ...(session.messages || []),
          { role: "user" as const, content: update.userMessage }
        ];
        session.messageCount = (session.messageCount || 0) + 1;
      }
      
      if (update.aiResponse) {
        session.messages = [
          ...(session.messages || []),
          { role: "assistant" as const, content: update.aiResponse }
        ];
        session.messageCount = (session.messageCount || 0) + 1;
      }
      
      if (update.testCases && update.testCases.length > 0) {
        session.testCases = update.testCases;
        session.testCasesCount = update.testCases.length;
      }
      
      if (update.seleniumCode) {
        session.seleniumCode = update.seleniumCode;
        session.hasSeleniumCode = true;
      }
      
      if (update.testResults && update.testResults.length > 0) {
        session.testResults = update.testResults;
        session.hasTestResults = true;
      }
      
      if (update.userMessage) {
        const previewText = update.userMessage.length > 50 
          ? update.userMessage.substring(0, 50) + "..." 
          : update.userMessage;
        session.preview = previewText;
        session.title = `Session: ${previewText}`;
      } else if (update.aiResponse && !session.title.includes('Session:')) {
        // Si c'est une réponse sans nouveau message utilisateur, mettre à jour le titre avec la première réponse
        const previewText = update.aiResponse.length > 50 
          ? update.aiResponse.substring(0, 50) + "..." 
          : update.aiResponse;
        session.preview = previewText;
      }
      
      session.lastActivity = new Date().toISOString();
      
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
      this.saveCurrentSession(sessionId, session);
    }
    
    return session || null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    try {
      const sessions = this.getLocalSessions();
      const filtered = sessions.filter(s => s.id !== sessionId);
      localStorage.setItem(this.localStorageKey, JSON.stringify(filtered));
      
      // Si on supprime la session courante, la supprimer aussi
      const current = await this.getCurrentSession();
      if (current.sessionId === sessionId) {
        localStorage.removeItem(this.currentSessionKey);
      }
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

  // Méthode pour nettoyer toutes les sessions
  async clearAllSessions(): Promise<void> {
    try {
      localStorage.removeItem(this.localStorageKey);
      localStorage.removeItem(this.currentSessionKey);
    } catch (error) {
      console.error("Erreur nettoyage sessions:", error);
    }
  }
}

export const qaAgentService = new QAAgentService();