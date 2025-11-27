import axios from "axios";

const financeApi = axios.create({
  baseURL: `${import.meta.env.VITE_AI_URL || 'http://localhost:8000'}/ai/finance`,
  timeout: 30000
});

// Debug interceptors
financeApi.interceptors.request.use(config => {
  console.log('🔄 Requête Finance API:', config.method?.toUpperCase(), config.url);
  return config;
});

financeApi.interceptors.response.use(
  response => {
    console.log('✅ Réponse Finance API:', response.status, response.data);
    return response;
  },
  error => {
    console.log('❌ Erreur Finance API:', error.response?.status, error.message);
    console.log('📋 Détails erreur:', error.response?.data);
    return Promise.reject(error);
  }
);

export interface UploadResponse {
  session_id: string;
  file_id: string;
  message?: string;
}

export interface ChatResponse {
  result: {
    response: string;
    kpis?: Record<string, any>;
    pdf_url?: string;
  };
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
  file?: File;
  kpis?: Record<string, any>;
  pdfUrl?: string;
}

export interface Conversation {
  id: string;
  sessionId: string;
  title: string;
  date: string;
  preview: string;
  messages: Message[];
}

// Opérations fichiers financiers
export const uploadFinancialFile = async (file: File): Promise<UploadResponse> => {
  const formData = new FormData();
  formData.append('file', file);

  console.log('📁 Upload fichier financier:', file.name);
  const res = await financeApi.post("/file/initialize", formData);
  return res.data;
};

export const askFinancialQuestion = async (sessionId: string, message: string): Promise<ChatResponse> => {
  console.log('🎯 Question financière - Session:', sessionId);
  console.log('💬 Message:', message);
  
  try {
    const res = await financeApi.post("/chat", {
      user_query: message,
      session_id: sessionId,
    });
    console.log('✅ Réponse financière reçue:', res.data);
    return res.data;
  } catch (error: any) {
    console.error('❌ Erreur question financière:', {
      status: error.response?.status,
      data: error.response?.data,
      message: error.message
    });
    throw error;
  }
};

// Stockage local des conversations financières
const STORAGE_KEY = 'finance-agent-conversations';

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