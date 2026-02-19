// src/api/insuranceAgent/insuranceAgentApi.ts
import { apiClient } from "../client/apiClient";
import keycloak from "../../auth/keycloak";

const BASE_URL = "/api/insurance-agent";

/**
 * Start a new insurance conversation
 */
export const startConversation = async (
    userId: string,
    message: string,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void
) => {
    const form = new FormData();
    form.append("user_id", userId);
    form.append("message", message);
    form.append("streaming", String(streaming ?? false));

    try {
        if (streaming && onStreamChunk) {
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {};

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${BASE_URL}/chat`, {
                method: "POST",
                body: form,
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            const conversationId = response.headers.get("X-Conversation-Id") || "";
            const reader = response.body?.getReader();
            if (!reader) throw new Error("No response body");

            const decoder = new TextDecoder();
            let fullResponse = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const text = decoder.decode(value, { stream: true });
                if (text) {
                    fullResponse += text;
                    onStreamChunk(text);
                }
            }

            return { response: fullResponse, conversation_id: conversationId };
        } else {
            const response = await apiClient.post(`${BASE_URL}/chat`, form);
            return response.data;
        }
    } catch (err: any) {
        console.error("Insurance start conversation error:", err);
        throw err;
    }
};

/**
 * Continue an existing insurance conversation
 */
export const continueConversation = async (
    conversationId: string,
    userId: string,
    message: string,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void
) => {
    const form = new FormData();
    form.append("user_id", userId);
    form.append("message", message);
    form.append("streaming", String(streaming ?? false));

    try {
        if (streaming && onStreamChunk) {
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {};

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${BASE_URL}/chat/${conversationId}`, {
                method: "POST",
                body: form,
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            const streamConversationId = response.headers.get("X-Conversation-Id") || conversationId;
            const reader = response.body?.getReader();
            if (!reader) throw new Error("No response body");

            const decoder = new TextDecoder();
            let fullResponse = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const text = decoder.decode(value, { stream: true });
                if (text) {
                    fullResponse += text;
                    onStreamChunk(text);
                }
            }

            return { response: fullResponse, conversation_id: streamConversationId };
        } else {
            const response = await apiClient.post(`${BASE_URL}/chat/${conversationId}`, form);
            return response.data;
        }
    } catch (err: any) {
        console.error("Insurance continue conversation error:", err);
        throw err;
    }
};

/**
 * List all conversations for the insurance agent
 */
export const listConversations = async (userId: string, limit = 50, offset = 0) => {
    const res = await apiClient.get(`${BASE_URL}/conversations`, {
        params: { user_id: userId, limit, offset }
    });
    return res.data;
};

/**
 * Get messages for a specific insurance conversation
 */
export const getConversationMessages = async (conversationId: string, userId: string) => {
    const res = await apiClient.get(`${BASE_URL}/conversations/${conversationId}/messages`, {
        params: { user_id: userId }
    });
    return res.data;
};

/**
 * Delete an insurance conversation
 */
export const deleteConversation = async (conversationId: string, userId: string) => {
    await apiClient.delete(`${BASE_URL}/conversations/${conversationId}`, {
        params: { user_id: userId }
    });
};
