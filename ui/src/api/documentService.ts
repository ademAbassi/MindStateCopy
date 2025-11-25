import axios from "axios";

const documentsApi = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL || 'http://localhost:8000'}/api/documents`,
    timeout: 30000
});

// Debug interceptors
documentsApi.interceptors.request.use(config => {
    console.log('🔄 Requête API:', config.method?.toUpperCase(), config.url);
    console.log('📦 Headers:', config.headers);
    return config;
});

documentsApi.interceptors.response.use(
    response => {
        console.log('✅ Réponse API:', response.status, response.data);
        return response;
    },
    error => {
        console.log('❌ Erreur API:', error.response?.status, error.message);
        console.log('📋 Détails erreur:', error.response?.data);
        return Promise.reject(error);
    }
);

export interface UploadResponse {
    session_id: string;
    message?: string;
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

export interface Message {
    role: 'user' | 'assistant';
    content: string;
}

export interface Conversation {
    id: string;
    sessionId: string;
    title: string;
    date: string;
    preview: string;
    messages: Message[];
}

// Opérations documents
export const uploadDocument = async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    const res = await documentsApi.post("/upload", formData);
    return res.data;
};

export const askQuestion = async (sessionId: string, message: string): Promise<AskResponse> => {
    const formData = new FormData();
    formData.append('user_query', message);

    console.log('🎯 Envoi question avec session:', sessionId);
    console.log('💬 Message:', message);
    
    try {
        const res = await documentsApi.post("/ask", formData, {
            headers: {
                'Session-ID': sessionId,
            },
        });
        console.log('✅ Réponse ask reçue:', res.data);
        return res.data;
    } catch (error: any) {
        console.error('❌ Erreur ask détaillée:', {
            status: error.response?.status,
            data: error.response?.data,
            message: error.message
        });
        throw error;
    }
};

export const getHistory = async (sessionId: string): Promise<HistoryResponse> => {
    const res = await documentsApi.get(`/history/${sessionId}`);
    return res.data;
};

// Stockage local des conversations
const STORAGE_KEY = 'smart-docs-conversations';

export const getStoredConversations = (): Conversation[] => {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch (error) {
        console.error('Erreur lecture localStorage:', error);
        return [];
    }
};

export const saveConversations = (conversations: Conversation[]): void => {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch (error) {
        console.error('Erreur sauvegarde localStorage:', error);
    }
};

export const deleteConversation = (conversationId: string): Conversation[] => {
    const conversations = getStoredConversations();
    const updated = conversations.filter(c => c.id !== conversationId);
    saveConversations(updated);
    return updated;
};