import axios from "axios";

import { apiClient } from "./client/apiClient";

export async function listConversations(
    userId: string,
    limit: number = 20,
    workspaceId?: string,
) {
    const params: any = { user_id: userId, limit };
    if (workspaceId) {
        params.workspace_id = workspaceId;
    }
    const response = await apiClient.get("/conversations", { params });
    return response.data;
}

export async function getConversationMessages(conversationId: string, userId: string) {
    const response = await apiClient.get(`/conversations/${conversationId}/messages`, {
        params: { user_id: userId },
    });
    return response.data;
}

export async function updateConversationMcpSettings(
    conversationId: string,
    userId: string,
    mcpSettings: {
        enable_github_mcp?: boolean;
        enable_outlook_mcp?: boolean;
        enable_teams_mcp?: boolean;
        enable_sharepoint_mcp?: boolean;
        github_repo_url?: string | null;
    }
) {
    const params: any = { user_id: userId };
    if (mcpSettings.enable_github_mcp !== undefined) {
        params.enable_github_mcp = mcpSettings.enable_github_mcp;
    }
    if (mcpSettings.enable_outlook_mcp !== undefined) {
        params.enable_outlook_mcp = mcpSettings.enable_outlook_mcp;
    }
    if (mcpSettings.enable_teams_mcp !== undefined) {
        params.enable_teams_mcp = mcpSettings.enable_teams_mcp;
    }
    if (mcpSettings.enable_sharepoint_mcp !== undefined) {
        params.enable_sharepoint_mcp = mcpSettings.enable_sharepoint_mcp;
    }
    if (mcpSettings.github_repo_url !== undefined) {
        params.github_repo_url = mcpSettings.github_repo_url;
    }

    const response = await apiClient.put(`/conversations/${conversationId}/settings`, {}, { params });
    return response.data;
}

export async function deleteConversation(conversationId: string, userId: string) {
    const response = await apiClient.delete(`/conversations/${conversationId}`, {
        params: { user_id: userId },
    });
    return response.data;
}

export async function shareConversation(conversationId: string, userId: string, isShared: boolean) {
    const response = await apiClient.put(`/conversations/${conversationId}/share`, {}, {
        params: { user_id: userId, is_shared: isShared },
    });
    return response.data; // { conversation_id, is_shared }
}

export async function forkConversation(conversationId: string, userId: string, workspaceId?: string) {
    const params: any = { user_id: userId };
    if (workspaceId) params.workspace_id = workspaceId;
    const response = await apiClient.post(`/conversations/${conversationId}/fork`, {}, { params });
    return response.data; // { new_conversation_id, title, messages_copied }
}

export async function generateConversationReport(conversationId: string, userId: string): Promise<Blob> {
    const response = await apiClient.get(`/conversations/${conversationId}/report`, {
        params: { user_id: userId },
        responseType: "blob",
    });
    return response.data; // PDF blob
}

export interface ConversationAsset {
    id: string;
    filename: string;
    title: string | null;
    format: string;          // docx | pdf | xlsx | csv | png ...
    size_bytes: number | null;
    download_url: string | null;
    created_at: string | null;
}

export async function listConversationAssets(
    conversationId: string,
    userId: string,
): Promise<ConversationAsset[]> {
    const res = await apiClient.get(`/conversations/${conversationId}/assets`, {
        params: { user_id: userId },
    });
    return res.data.assets || [];
}

export async function deleteConversationAsset(
    conversationId: string,
    assetId: string,
    userId: string,
): Promise<void> {
    await apiClient.delete(`/conversations/${conversationId}/assets/${assetId}`, {
        params: { user_id: userId },
    });
}

export type ConversationFeedbackValue = "like" | "dislike";

export interface ConversationFeedbackPayload {
    user_id: string;
    feedback: ConversationFeedbackValue;
    message_index?: number;
    user_prompt?: string;
    assistant_response?: string;
}

export async function saveConversationFeedback(
    conversationId: string,
    payload: ConversationFeedbackPayload,
): Promise<{ id: number; feedback: ConversationFeedbackValue }> {
    const res = await apiClient.post(`/conversations/${conversationId}/feedback`, payload);
    return res.data;
}

export async function deleteConversationFeedback(
    conversationId: string,
    userId: string,
    messageIndex?: number,
): Promise<{ deleted: number }> {
    const res = await apiClient.delete(`/conversations/${conversationId}/feedback`, {
        params: {
            user_id: userId,
            ...(messageIndex !== undefined ? { message_index: messageIndex } : {}),
        },
    });
    return res.data;
}

export interface AdminConversationFeedbackItem {
    id: number;
    created_at: string | null;
    updated_at: string | null;
    conversation_id: string;
    user_id: string;
    user_name: string | null;
    user_email: string | null;
    client_id: string | null;
    client_name: string | null;
    workspace_id: string | null;
    workspace_name: string | null;
    agent_id: string | null;
    feedback: ConversationFeedbackValue;
    message_index: number | null;
    user_prompt: string | null;
    assistant_response: string | null;
}

export interface AdminConversationFeedbackPage {
    total: number;
    limit: number;
    offset: number;
    stats: { likes: number; dislikes: number; total: number };
    items: AdminConversationFeedbackItem[];
}

export async function listAdminConversationFeedback(params: {
    feedback?: ConversationFeedbackValue;
    client_id?: string;
    user_id?: string;
    search?: string;
    limit?: number;
    offset?: number;
} = {}): Promise<AdminConversationFeedbackPage> {
    const res = await apiClient.get("/conversations/feedback/admin", { params });
    return res.data;
}


// ===== Message comments =====

export interface MessageComment {
    id: number;
    message_index: number;
    user_id: string;
    author_name: string | null;
    body: string;
    created_at: string | null;
    is_own: boolean;
}

export async function listMessageComments(conversationId: string, userId: string): Promise<MessageComment[]> {
    const res = await apiClient.get(`/conversations/${conversationId}/comments`, {
        params: { user_id: userId },
    });
    return res.data;
}

export async function createMessageComment(
    conversationId: string,
    payload: { user_id: string; message_index: number; body: string; author_name?: string | null },
): Promise<MessageComment> {
    const res = await apiClient.post(`/conversations/${conversationId}/comments`, payload);
    return res.data;
}

export async function deleteMessageComment(
    conversationId: string,
    commentId: number,
    userId: string,
): Promise<void> {
    await apiClient.delete(`/conversations/${conversationId}/comments/${commentId}`, {
        params: { user_id: userId },
    });
}


export async function truncateConversationMessages(
    conversationId: string,
    fromIndex: number,
    userId: string,
): Promise<void> {
    await apiClient.delete(`/conversations/${conversationId}/messages`, {
        params: { from_index: fromIndex, user_id: userId },
    });
}
