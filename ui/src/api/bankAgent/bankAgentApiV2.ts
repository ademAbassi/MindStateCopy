// src/api/bankAgent/bankAgentApiV2.ts
import { apiClient } from "../client/apiClient";
import { getKeycloak } from "../../auth/keycloak-singleton.ts";

const keycloak = getKeycloak();  // ← shared instance

/* ============================================
   BANK AGENT V2 – DATABASE-PERSISTED CONVERSATIONS
   ============================================ */

const V2_BASE = "/api/bank-agent/v2";

/**
 * Start a new conversation with first message
 */
export const startConversation = async (
    userId: string,
    message: string,
    file?: File | null,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void
) => {
    const form = new FormData();
    form.append("user_id", userId);
    form.append("message", message);
    form.append("streaming", String(streaming ?? false));
    if (file) form.append("file", file);

    try {
        if (streaming && onStreamChunk) {
            // Use fetch for streaming with auth headers
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {};

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${V2_BASE}/chat`, {
                method: "POST",
                body: form,
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            // Read conversation ID from header
            const conversationId = response.headers.get("X-Conversation-Id") || "";

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error("No response body");
            }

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
            // Original axios behavior
            const response = await apiClient.post(
                `${V2_BASE}/chat`,
                form,
                {
                    responseType: "blob",
                    headers: { "Content-Type": "multipart/form-data" },
                }
            );
            return parseAgentResponse(response);
        }
    } catch (err: any) {
        console.error("[V2] Start conversation error:", err);
        throw err;
    }
};

/**
 * Continue an existing conversation
 */
export const continueConversation = async (
    conversationId: string,
    userId: string,
    message: string,
    file?: File | null,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void
) => {
    const form = new FormData();
    form.append("user_id", userId);
    form.append("message", message);
    form.append("streaming", String(streaming ?? false));
    if (file) form.append("file", file);

    try {
        if (streaming && onStreamChunk) {
            // Use fetch for streaming with auth headers
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {};

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${V2_BASE}/chat/${conversationId}`, {
                method: "POST",
                body: form,
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            // Read conversation ID from header (should match path param)
            const streamConversationId = response.headers.get("X-Conversation-Id") || conversationId;

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error("No response body");
            }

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
            // Original axios behavior
            const response = await apiClient.post(
                `${V2_BASE}/chat/${conversationId}`,
                form,
                {
                    responseType: "blob",
                    headers: { "Content-Type": "multipart/form-data" },
                }
            );
            return parseAgentResponse(response);
        }
    } catch (err: any) {
        console.error("[V2] Continue conversation error:", err);
        throw err;
    }
};

/**
 * List all conversations for a user
 */
export const listConversations = async (
    userId: string,
    limit: number = 50,
    offset: number = 0
) => {
    const res = await apiClient.get(`${V2_BASE}/conversations`, {
        params: { user_id: userId, limit, offset }
    });
    return res.data;
};

/**
 * Get messages for a specific conversation
 */
export const getConversationMessages = async (
    conversationId: string,
    userId: string
) => {
    const res = await apiClient.get(
        `${V2_BASE}/conversations/${conversationId}/messages`,
        { params: { user_id: userId } }
    );
    return res.data;
};

/**
 * Delete a conversation and all associated data
 */
export const deleteConversation = async (
    conversationId: string,
    userId: string
) => {
    await apiClient.delete(
        `${V2_BASE}/conversations/${conversationId}`,
        { params: { user_id: userId } }
    );
};

/* ============================================
   HELPER: Parse agent response (file or JSON)
   ============================================ */
const parseAgentResponse = async (response: any) => {
    const contentType = response.headers["content-type"];

    // Case 1: Response is a file (DOCX)
    if (
        contentType &&
        contentType.includes("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    ) {
        // Decode URL-encoded message (backend encodes to handle Unicode in headers)
        const encodedMessage = response.headers["x-agent-response"] || "";
        const assistantMessage = decodeURIComponent(encodedMessage);
        return {
            file: response.data,
            filename: "edited_document.docx",
            response: assistantMessage,
            file_received: true,
            conversation_id: response.headers["x-conversation-id"] || null,
        };
    }

    // Case 2: Response is JSON (blob → text → json)
    const text = await response.data.text();
    const json = JSON.parse(text);
    return json;
};
