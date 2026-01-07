import { apiClient } from "./client/apiClient";

const API_BASE_V1 = "/api/qa-agent";
const API_BASE_V2 = "/api/qa-agent-v2";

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
  version?: string;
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
  version?: string;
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
  private useV2 = false; // Par défaut v1

  constructor(useV2 = false) {
    this.useV2 = useV2;
  }

  setVersion(useV2: boolean) {
    this.useV2 = useV2;
  }

  getApiBase(): string {
    return this.useV2 ? API_BASE_V2 : API_BASE_V1;
  }

  async initialize(): Promise<string> {
    const apiBase = this.getApiBase();
    console.log(`Initializing with API: ${apiBase}/initialize`);
    
    const res = await apiClient.post<{ session_id: string; version?: string }>(
      `${apiBase}/initialize`
    );
    
    const sessionId = res.data.session_id;
    const newSession: SessionInfo = {
      id: sessionId,
      title: `Session ${this.useV2 ? 'v2' : 'v1'} - ${new Date().toLocaleDateString()}`,
      preview: "Nouvelle session",
      lastActivity: new Date().toISOString(),
      messageCount: 0,
      testCasesCount: 0,
      hasSeleniumCode: false,
      hasTestResults: false,
      messages: [],
      testCases: [],
      seleniumCode: "",
      testResults: [],
      version: this.useV2 ? 'v2' : 'v1'
    };
    
    this.saveCurrentSession(sessionId, newSession);
    
    return sessionId;
  }

  async talk(sessionId: string, message: string): Promise<TalkResponse> {
    const apiBase = this.getApiBase();
    console.log(`Talking with API: ${apiBase}/talk/${sessionId}`);
    
    // IMPORTANT: v2 utilise FormData, v1 aussi mais vérifions
    const formData = new FormData();
    formData.append("user_input", message);

    try {
      const res = await apiClient.post<TalkResponse>(`${apiBase}/talk/${sessionId}`, formData);
      
      this.updateSessionHistory(sessionId, {
        userMessage: message,
        aiResponse: res.data.response,
        testCases: res.data.test_cases || [],
        seleniumCode: res.data.selenium_code || "",
        testResults: res.data.test_results || []
      });

      return res.data;
    } catch (error: any) {
      console.error("Error in talk method:", error);
      
      // Si c'est une erreur 404, essayons l'autre format
      if (error.response?.status === 404) {
        console.log("Trying alternative format...");
        
        // Essayer avec JSON pour v2
        try {
          const res = await apiClient.post<TalkResponse>(
            `${apiBase}/talk/${sessionId}`,
            { user_input: message },
            {
              headers: {
                'Content-Type': 'application/json'
              }
            }
          );
          
          this.updateSessionHistory(sessionId, {
            userMessage: message,
            aiResponse: res.data.response,
            testCases: res.data.test_cases || [],
            seleniumCode: res.data.selenium_code || "",
            testResults: res.data.test_results || []
          });

          return res.data;
        } catch (secondError) {
          console.error("Second attempt failed:", secondError);
          throw secondError;
        }
      }
      
      throw error;
    }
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
    // Note: v2 n'a pas d'endpoint rerun, on utilise v1 uniquement
    console.log("Using v1 rerun endpoint (v2 doesn't have rerun)");
    
    const payload = {
      selenium_code: seleniumCode,
      test_cases: testCases ?? null,
    };

    const res = await apiClient.post<RerunResponse>(`${API_BASE_V1}/rerun/${sessionId}`, payload);
    
    let testResults: TestResult[] = [];
    
    if (res.data.results) {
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

  private parseTestResultsFromText(text: string): TestResult[] {
    const results: TestResult[] = [];
    
    try {
      const lines = text.split('\n');
      let currentStatus: 'success' | 'failure' | 'error' | null = null;
      let currentMessage = '';
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        
        if (line.includes('Status:') || line.includes('Status :')) {
          if (line.toLowerCase().includes('success') || line.includes('✅') || line.includes('✓')) {
            currentStatus = 'success';
          } else if (line.toLowerCase().includes('failure') || line.toLowerCase().includes('failed') || line.includes('❌') || line.includes('✗')) {
            currentStatus = 'failure';
          } else if (line.toLowerCase().includes('error') || line.includes('⚠️') || line.includes('⚠')) {
            currentStatus = 'error';
          }
        } else if (line.includes('Output Log:') || line.includes('Output Log :')) {
          currentMessage = lines.slice(i + 1).join('\n').trim();
          break;
        } else if (line.includes('❌') || line.includes('✅') || line.includes('⚠️')) {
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
    localStorage.setItem(this.currentSessionKey, JSON.stringify({ 
      sessionId, 
      session 
    }));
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
          title: `Session ${this.useV2 ? 'v2' : 'v1'} - ${new Date().toLocaleDateString()}`,
          preview: update.userMessage?.substring(0, 50) || `Session QA ${this.useV2 ? 'v2' : 'v1'}`,
          lastActivity: new Date().toISOString(),
          messageCount: 0,
          testCasesCount: 0,
          hasSeleniumCode: false,
          hasTestResults: false,
          messages: [],
          testCases: [],
          seleniumCode: "",
          testResults: [],
          version: this.useV2 ? 'v2' : 'v1'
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
        session.title = `Session ${session.version || (this.useV2 ? 'v2' : 'v1')}: ${previewText}`;
      } else if (update.aiResponse && !session.title.includes('Session:')) {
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
      if (stored) {
        const sessions = JSON.parse(stored);
        console.log(`Loaded ${sessions.length} sessions from localStorage`);
        return sessions;
      }
      return [];
    } catch (error) {
      console.error("Error loading sessions from localStorage:", error);
      return [];
    }
  }

  async loadSession(sessionId: string): Promise<SessionInfo | null> {
    const sessions = this.getLocalSessions();
    const session = sessions.find(s => s.id === sessionId);
    
    if (session) {
      this.saveCurrentSession(sessionId, session);
      // Mettre à jour la version
      if (session.version === 'v2') {
        this.useV2 = true;
      } else {
        this.useV2 = false;
      }
    }
    
    return session || null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    try {
      const sessions = this.getLocalSessions();
      const filtered = sessions.filter(s => s.id !== sessionId);
      localStorage.setItem(this.localStorageKey, JSON.stringify(filtered));
      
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

  async clearAllSessions(): Promise<void> {
    try {
      localStorage.removeItem(this.localStorageKey);
      localStorage.removeItem(this.currentSessionKey);
    } catch (error) {
      console.error("Erreur nettoyage sessions:", error);
    }
  }

  // Méthode utilitaire pour tester les endpoints
  async testEndpoints(): Promise<void> {
    console.log("Testing endpoints...");
    console.log(`V1 Initialize: ${API_BASE_V1}/initialize`);
    console.log(`V1 Talk: ${API_BASE_V1}/talk/{session_id}`);
    console.log(`V2 Initialize: ${API_BASE_V2}/initialize`);
    console.log(`V2 Talk: ${API_BASE_V2}/talk/{session_id}`);
  }
}

export const qaAgentService = new QAAgentService(false); // v1 par défaut
export const qaAgentServiceV2 = new QAAgentService(true); // v2