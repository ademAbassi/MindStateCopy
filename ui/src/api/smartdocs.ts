// src/api/documents.ts
import { apiClient } from "./client/apiClient";

// ---------------------------------------------
// Types
// ---------------------------------------------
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
  role: "user" | "assistant";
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

// ---------------------------------------------
// API CALLS (using apiClient)
// ---------------------------------------------
const BASE = "api/documents";

export const uploadDocument = async (
  file: File
): Promise<UploadResponse> => {
  const formData = new FormData();
  formData.append("file", file);

  console.log("📤 Uploading document...");

  const res = await apiClient.post(`${BASE}/upload`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return res.data;
};

export const askQuestion = async (
  sessionId: string,
  message: string
): Promise<AskResponse> => {
  const formData = new FormData();
  formData.append("user_query", message);

  console.log("💬 Asking question for session:", sessionId);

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
// Local Storage Logic (unchanged)
// ---------------------------------------------
const STORAGE_KEY = "smart-docs-conversations";

export const getStoredConversations = (): Conversation[] => {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (err) {
    console.error("Erreur lecture localStorage:", err);
    return [];
  }
};

export const saveConversations = (
  conversations: Conversation[]
): void => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  } catch (err) {
    console.error("Erreur sauvegarde localStorage:", err);
  }
};

export const deleteConversation = (
  conversationId: string
): Conversation[] => {
  const conversations = getStoredConversations();
  const updated = conversations.filter(
    (c) => c.id !== conversationId
  );
  saveConversations(updated);
  return updated;
};
