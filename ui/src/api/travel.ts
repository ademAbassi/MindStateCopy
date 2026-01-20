import {apiClient} from "./client/apiClient";
import keycloak from "../auth/keycloak";

export interface Client {
    id: string;
    first_name: string;
    last_name: string;
    phone?: string;
    email?: string;
    user_id?: string
    created_at: string;
}

export interface ChatResponse {
    conversation_id: string;
    response: string;
    stage: string;
    filename?: string;
}

export interface ConversationResponse {
    id: string;
    user_id: string;
    title: string;
    stage: string;
    document_type?: string;
    created_at: string;
    updated_at: string;
    client_id?: string;

}

export interface ConversationListResponse {
    conversations: ConversationResponse[];
    total: number;
    limit: number;
    offset: number;
}

export interface Message {
    role: "user" | "assistant";
    content: string;
}

export interface HistoryResponse {
    conversation_id: string;
    messages: Message[];
}

// Internal message type for UI
export interface LegalMessage {
    role: "user" | "assistant";
    content: string;
    timestamp: Date;
    files?: Array<{ name: string; url: string; type: string }>;
}

// ============================================
// API Base URL
// ============================================

const API_BASE = "/api/travel";

// ============================================
// Helper Functions
// ============================================

export const clientService = {
    list: async (userId: string | null) => {
        const { data } = await apiClient.get(
            `${API_BASE}/clients`,
            { params: { user_id: userId } }
        );
        return data;
    },

    create: async (payload: {
        first_name: string;
        last_name: string;
        phone?: string;
        email?: string;
        user_id: string | null;
    }) => {
        const { data } = await apiClient.post(
            `${API_BASE}/clients`,
            payload
        );
        return data;
    },

    update: async (id: string, payload: Partial<Client>) => {
        const { data } = await apiClient.put(
            `${API_BASE}/clients/${id}`,
            payload
        );
        return data;
    },

    delete: async (id: string) => {
        await apiClient.delete(`${API_BASE}/clients/${id}`);
    },
};


/**
 * Extract file information from agent response
 */
export const extractFilesFromResponse = (
    content: string,
    filename?: string
): Array<{ name: string; url: string; type: string }> => {
    const files: Array<{ name: string; url: string; type: string }> = [];

    // If backend returned a filename, create download link
    if (filename) {
        files.push({
            name: filename,
            url: `${API_BASE}/download/${encodeURIComponent(filename)}`,
            type: filename.split(".").pop()?.toLowerCase() || "docx",
        });
    }

    // Also check for filenames in content (pattern: Document 'filename.docx')
    const filenameRegex = /Document\s*['"]([^'"]+\.docx)['"]/gi;
    let match;
    while ((match = filenameRegex.exec(content)) !== null) {
        const name = match[1];
        if (!files.some((f) => f.name === name)) {
            files.push({
                name,
                url: `${API_BASE}/download/${encodeURIComponent(name)}`,
                type: "docx",
            });
        }
    }

    // Check for direct URLs in content
    const urlRegex = /(https?:\/\/[^\s]+\.(docx|pdf|txt))/gi;
    const urls = content.match(urlRegex) || [];
    urls.forEach((url) => {
        const name = decodeURIComponent(url.split("/").pop() || "document.docx").split("?")[0];
        if (!files.some((f) => f.url === url || f.name === name)) {
            files.push({
                name,
                url,
                type: name.split(".").pop()?.toLowerCase() || "docx",
            });
        }
    });

    return files;
};

/**
 * Clean message content for display
 */
export const cleanMessageContent = (content: string): string => {
    if (!content) return "";
    let cleaned = content;

    // Remove technical messages
    const blockedPatterns = [
        /DOCUMENT_TYPE:.*$/gim,
        /DOCUMENT_DETAILS:.*$/gim,
        /LEGAL_CONTEXT:.*$/gim,
        /DRAFT_CONTENT:.*$/gim,
        /READY_FOR_WEBSEARCH/gi,
        /READY_TO_DRAFT/gi,
        /DRAFT_READY/gi,
        /APPROVED/gi,
    ];
    blockedPatterns.forEach((r) => (cleaned = cleaned.replace(r, "")));

    // Clean up multiple newlines
    cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, "\n\n").trim();

    return cleaned || "Votre document a été traité avec succès.";
};

// ============================================
// Stream Metadata Parser
// ============================================

interface StreamMetadata {
    filename?: string | null;
    conversation_id?: string;
    status?: string;
}

/**
 * Parse [[FINAL]] metadata from streamed response
 * Returns the cleaned content and extracted metadata
 */
const parseStreamWithMetadata = (content: string): { cleanContent: string; metadata: StreamMetadata } => {
    const marker = "[[FINAL]]";
    const markerIndex = content.indexOf(marker);

    if (markerIndex === -1) {
        return {cleanContent: content, metadata: {}};
    }

    const cleanContent = content.substring(0, markerIndex).trim();
    const metaJson = content.substring(markerIndex + marker.length);

    let metadata: StreamMetadata = {};
    try {
        metadata = JSON.parse(metaJson);
    } catch (e) {
        console.warn("Failed to parse stream metadata:", e);
    }

    return {cleanContent, metadata};
};

// ============================================
// V2 API Service Class
// ============================================

class TravelAgentService {
    /**
     * Start a new conversation
     */
    async startChat(
        message: string,
        userId: string,
        streaming?: boolean,
        onStreamChunk?: (chunk: string) => void,
        clientId?: string
    ): Promise<ChatResponse> {
        if (streaming && onStreamChunk) {
            // Use fetch for streaming with auth headers
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {
                "Content-Type": "application/json",
            };

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${API_BASE}/chat`, {
                method: "POST",
                body: JSON.stringify({
                    message,
                    user_id: userId,
                    streaming: true,
                    client_id: clientId,
                }),
                headers,
            });

            if (!response.ok) {
                throw new Error(`Streaming failed: ${response.status}`);
            }

            // Read conversation ID from header
            const streamConversationId = response.headers.get("X-Conversation-Id") || "";

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error("No response body");
            }

            const decoder = new TextDecoder();
            let fullResponse = "";

            while (true) {
                const {done, value} = await reader.read();
                if (done) break;

                const text = decoder.decode(value, {stream: true});

                // Always accumulate full response (including [[FINAL]]) for parsing
                fullResponse += text;

                // Only show content part to UI (hide [[FINAL]] metadata)
                if (text.includes("[[FINAL]]")) {
                    const [contentPart] = text.split("[[FINAL]]");
                    if (contentPart) {
                        onStreamChunk(contentPart);
                    }
                } else if (text) {
                    onStreamChunk(text);
                }
            }

            // Parse final metadata from accumulated response
            const {cleanContent, metadata} = parseStreamWithMetadata(fullResponse);

            return {
                conversation_id: streamConversationId || metadata.conversation_id || "",
                response: cleanContent,
                stage: "",
                filename: metadata.filename || undefined,
            } as ChatResponse;
        }

        // Original axios behavior
        const response = await apiClient.post(`${API_BASE}/chat`, {
            message,
            user_id: userId,
            streaming: false,
            client_id: clientId,
        });
        return response.data;
    }

    /**
     * Continue an existing conversation
     */
    async continueChat(
        conversationId: string,
        message: string,
        userId: string,
        streaming?: boolean,
        onStreamChunk?: (chunk: string) => void,
        clientId?: string
    ): Promise<ChatResponse> {
        if (streaming && onStreamChunk) {
            // Use fetch for streaming with auth headers
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {
                "Content-Type": "application/json",
            };

            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${API_BASE}/chat/${conversationId}`, {
                method: "POST",
                body: JSON.stringify({
                    message,
                    user_id: userId,
                    streaming: true,
                    client_id: clientId,
                }),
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
                const {done, value} = await reader.read();
                if (done) break;

                const text = decoder.decode(value, {stream: true});

                // Always accumulate full response (including [[FINAL]]) for parsing
                fullResponse += text;

                // Only show content part to UI (hide [[FINAL]] metadata)
                if (text.includes("[[FINAL]]")) {
                    const [contentPart] = text.split("[[FINAL]]");
                    if (contentPart) {
                        onStreamChunk(contentPart);
                    }
                } else if (text) {
                    onStreamChunk(text);
                }
            }

            // Parse final metadata from accumulated response
            const {cleanContent, metadata} = parseStreamWithMetadata(fullResponse);

            return {
                conversation_id: streamConversationId || metadata.conversation_id || "",
                response: cleanContent,
                stage: "",
                filename: metadata.filename || undefined,
            } as ChatResponse;
        }

        // Original axios behavior
        const response = await apiClient.post(
            `${API_BASE}/chat/${conversationId}`,
            {
                message,
                user_id: userId,
                streaming: false,
                client_id: clientId,
            }
        );
        return response.data;
    }

    /**
     * List all conversations for a user
     */
    async listConversations(
        userId: string,
        limit: number = 50,
        offset: number = 0
    ): Promise<ConversationListResponse> {
        const response = await apiClient.get(`${API_BASE}/conversations`, {
            params: {user_id: userId, limit, offset},
        });
        return response.data;
    }

    /**
     * Get messages for a conversation
     */
    async getMessages(conversationId: string, userId: string): Promise<HistoryResponse> {
        const response = await apiClient.get(
            `${API_BASE}/conversations/${conversationId}/messages`,
            {params: {user_id: userId}}
        );
        return response.data;
    }

    /**
     * Delete a conversation
     */
    async deleteConversation(conversationId: string, userId: string): Promise<void> {
        await apiClient.delete(`${API_BASE}/conversations/${conversationId}`, {
            params: {user_id: userId}
        });
    }

    async downloadDocument(filename: string): Promise<void> {
        try {
            const token = keycloak.token;
            if (!token) {
                throw new Error("Non authentifié");
            }

            const baseURL = apiClient.defaults.baseURL || "";
            const url = `${baseURL}${API_BASE}/download/${encodeURIComponent(filename)}`;

            console.log("Download URL:", url);

            const response = await apiClient.get(
                `${API_BASE}/download/${encodeURIComponent(filename)}`,
                {
                    responseType: 'blob' // Important pour les fichiers
                }
            );

            const blob = new Blob([response.data], {
                type: response.headers['content-type'] || 'application/octet-stream'
            });

            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();

            // Nettoyer
            window.URL.revokeObjectURL(downloadUrl);
            document.body.removeChild(link);

        } catch (error) {
            console.error("Download failed:", error);

            try {
                const fallbackUrl = `${API_BASE}/download/${encodeURIComponent(filename)}`;
                console.log("Trying fallback:", fallbackUrl);
                window.open(fallbackUrl, "_blank", "noopener,noreferrer");
            } catch (fallbackError) {
                console.error("Fallback also failed:", fallbackError);
                alert("Impossible de télécharger le document. Veuillez réessayer.");
            }
        }
    }
}

export const travelAgentService = new TravelAgentService();
