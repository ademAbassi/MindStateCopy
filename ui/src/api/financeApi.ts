// src/api/finance.ts
import { apiClient } from "./apiClient";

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

// ---------------------------------------------
// BASE URL (backend: /ai/finance/file/...)
// apiClient already adds:  http://localhost:8000/ai
// ---------------------------------------------
const BASE = "/finance/file";

// ---------------------------------------------
// API OPERATIONS
// ---------------------------------------------
export const uploadFile = async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);

    console.log("💰 Upload finance:", file.name);

    const res = await apiClient.post(`${BASE}/initialize`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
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

    const res = await apiClient.post(`${BASE}/ask`, formData, {
        headers: {
            "Session-ID": sessionId,
        },
    });

    return res.data;
};

export const getHistory = async (
    sessionId: string
): Promise<HistoryResponse> => {
    const res = await apiClient.get(`${BASE}/history/${sessionId}`);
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
    } catch {}
};

export const deleteConversation = (
    conversationId: string
): Conversation[] => {
    const conversations = getStoredConversations();
    const updated = conversations.filter((c) => c.id !== conversationId);
    saveConversations(updated);
    return updated;
};
