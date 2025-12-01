import axios from "axios";

import { apiClient } from "./client/apiClient";

export async function listConversations(
    userId: string,
    limit: number = 20,
    workspaceId?: string,
    
) {
    const params = { user_id: userId,workspace_id: workspaceId, limit };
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

export async function deleteConversation(conversationId: string, userId: string) {
    const response = await apiClient.delete(`/conversations/${conversationId}`, {
        params: { user_id: userId },
    });
    return response.data;
}