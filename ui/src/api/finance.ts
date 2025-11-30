import {apiClient} from "./client/apiClient";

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
    session_id: string;
    file_id: string;
    message: string;
}

export interface ChatResponse {
    session_id: string;
    result: {
        response?: string;
        kpis?: Record<string, any>;
        pdf_url?: string;
    };
}

export interface AskResponse {
    session_id: string;
    result: string;
    task: string;
}

export interface HistoryResponse {
    session_id: string;
    messages: Message[];
}

export interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

// ---------------------------------------------
// URL (backend: /ai/finance/file/...)
// apiClient already adds:  http://localhost:8000/ai
// ---------------------------------------------

const API_BASE = "/finance/file";

// ---------------------------------------------
// API OPERATIONS
// ---------------------------------------------
export const uploadFile = async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);

    console.log("💰 Upload finance:", file.name);

    const res = await apiClient.post(`${API_BASE}/initialize`, formData, {
        headers: {"Content-Type": "multipart/form-data"},
    });

    return res.data;
};

export const askQuestion = async (
    sessionId: string,
    message: string
): Promise<AskResponse> => {
    const formData = new FormData();
    formData.append("user_query", message);

    console.log("💬 Finance question (session):", sessionId);

    const res = await apiClient.post(`${API_BASE}/ask`, formData, {
        headers: {
            "Session-ID": sessionId,
        },
    });

    return res.data;
};

export const getHistory = async (
    sessionId: string
): Promise<HistoryResponse> => {
    const res = await apiClient.get(`${API_BASE}/history/${sessionId}`);
    return res.data;
};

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
    async uploadFile(file: File, sheetName: string = "Sheet1"): Promise<StartSessionResponse> {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('sheet_name', sheetName);

        try {
            const response = await apiClient.post(`${API_BASE}/initialize`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Erreur lors de l\'upload du fichier');
        }
    }

// Send message to agent
    async sendMessage(userQuery: string, sessionId: string): Promise<ChatResponse> {
        const formData = new FormData();
        formData.append('session_id', sessionId);
        formData.append('user_query', userQuery);
        formData.append('sheet_name', 'Sheet1');

        try {
            const response = await apiClient.post(`${API_BASE}/ask`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            const askResponse: AskResponse = response.data;
            return this.parseAgentResponse(askResponse);

        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Erreur lors de l\'envoi du message');
        }
    }

// Get chat history
    async getHistory(sessionId: string): Promise<HistoryResponse> {
        try {
            const response = await apiClient.get(`${API_BASE}/history/${sessionId}`);
            return response.data;
        } catch (error: any) {
            throw new Error(error.response?.data?.detail || 'Erreur lors de la récupération de l\'historique');
        }
    }

// ✅ NOUVEAU: Get available sessions from localStorage
    async getSessions(): Promise<SessionInfo[]> {
        try {
            const stored = localStorage.getItem('finance_sessions');
            if (stored) {
                return JSON.parse(stored);
            }
        } catch (error) {
            console.log('Aucune session enregistrée');
        }
        return [];
    }

// ✅ NOUVEAU: Save session to localStorage
    async saveSession(session: SessionInfo): Promise<void> {
        try {
            const existingSessions = await this.getSessions();
            const updatedSessions = [
                session,
                ...existingSessions.filter(s => s.id !== session.id)
            ].slice(0, 10); // Garder les 10 dernières sessions

            localStorage.setItem('finance_sessions', JSON.stringify(updatedSessions));
        } catch (error) {
            console.log('Erreur sauvegarde session');
        }
    }

// Check if session is active
    async checkSession(sessionId: string): Promise<boolean> {
        try {
            await this.getHistory(sessionId);
            return true;
        } catch {
            return false;
        }
    }

// Parser intelligent des réponses de l'agent
    private parseAgentResponse(askResponse: AskResponse): ChatResponse {
        const {result, task} = askResponse;

        const parsedResult: ChatResponse['result'] = {
            response: result
        };

        console.log("🔍 Réponse de l'agent:", {task, result});

        switch (task) {
            case "analyse_transactions":
                const kpis = this.extractKPIsFromResponse(result);
                if (kpis) {
                    parsedResult.kpis = kpis;
                    parsedResult.response = this.cleanResponseFromJSON(result);
                }
                break;

            case "generate_daily_report":
                const pdfUrl = this.extractPDFUrlFromResponse(result);
                if (pdfUrl) {
                    parsedResult.pdf_url = pdfUrl;
                    parsedResult.response = "📊 **Rapport PDF généré avec succès !**\n\nVotre rapport financier détaillé est prêt au format PDF.";
                }
                break;

            case "summarize_kpis":
                parsedResult.response = result;
                break;

            default:
                parsedResult.response = result;
        }

        return {
            session_id: askResponse.session_id,
            result: parsedResult
        };
    }

// Extraire les KPIs d'une réponse JSON
    private extractKPIsFromResponse(response: string): Record<string, any> | null {
        try {
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const jsonStr = jsonMatch[0];
                const kpisData = JSON.parse(jsonStr);

                if (typeof kpisData === 'object' && kpisData !== null) {
                    console.log("✅ KPIs extraits:", kpisData);
                    return kpisData;
                }
            }
        } catch (error) {
            console.log("❌ Impossible de parser les KPIs JSON:", error);
        }
        return null;
    }

// Nettoyer la réponse en enlevant le JSON
    private cleanResponseFromJSON(response: string): string {
        return response.replace(/\{[\s\S]*\}/, '').trim() || "Analyse des transactions complétée avec les KPIs ci-dessus.";
    }

// Extraire l'URL PDF de la réponse
    private extractPDFUrlFromResponse(response: string): string | null {
        const pdfUrlMatch = response.match(/(https?:\/\/[^\s]+\.pdf)/);
        if (pdfUrlMatch) {
            console.log("✅ PDF URL trouvée:", pdfUrlMatch[0]);
            return pdfUrlMatch[0];
        }

        const urlMatch = response.match(/(https?:\/\/[^\s]+)/);
        return urlMatch ? urlMatch[0] : null;
    }
}

export const financeAgentService = new FinanceAgentService();
