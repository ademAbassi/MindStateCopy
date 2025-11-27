import axios from "axios";

const financeApi = axios.create({
    // ✅ ENDPOINT EXACT
    baseURL: `${import.meta.env.VITE_AI_URL || 'http://localhost:8000'}/ai/finance/file`,
    timeout: 120000  // 2min pour analyses financières
});

// 🔍 Debug interceptors
financeApi.interceptors.request.use(config => {
    console.log('💰 Finance API:', config.method?.toUpperCase(), config.url);
    return config;
});

financeApi.interceptors.response.use(
    response => {
        console.log('✅ Finance Réponse:', response.status, response.data);
        return response;
    },
    error => {
        console.log('❌ Finance Erreur:', error.response?.status, error.message);
        return Promise.reject(error);
    }
);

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
    role: 'user' | 'assistant';
    content: string;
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

// 📁 Upload fichier Excel/CSV
export const uploadFile = async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    console.log('💰 Upload finance:', file.name);
    const res = await financeApi.post("/initialize", formData);
    console.log('✅ Finance session créée:', res.data.session_id);
    return res.data;
};

// 💬 Poser question
export const askQuestion = async (sessionId: string, message: string): Promise<AskResponse> => {
    const formData = new FormData();
    formData.append('user_query', message);

    console.log('💰 Question finance - Session:', sessionId);
    console.log('💬 Message:', message);
    
    const res = await financeApi.post("/ask", formData, {
        headers: {
            'Session-ID': sessionId,
        },
    });
    
    console.log('✅ Réponse finance:', res.data);
    return res.data;
};

// 📜 Historique
export const getHistory = async (sessionId: string): Promise<HistoryResponse> => {
    const res = await financeApi.get(`/history/${sessionId}`);
    return res.data;
};

// 💾 LocalStorage conversations
const STORAGE_KEY = 'finance-conversations';

export const getStoredConversations = (): Conversation[] => {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
};

export const saveConversations = (conversations: Conversation[]): void => {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {}
};

export const deleteConversation = (conversationId: string): Conversation[] => {
    const conversations = getStoredConversations();
    const updated = conversations.filter(c => c.id !== conversationId);
    saveConversations(updated);
    return updated;
};