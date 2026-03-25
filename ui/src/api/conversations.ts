import axios from "axios";

import { apiClient } from "./client/apiClient";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getWithRetry<T>(
    url: string,
    config: any,
    retries: number = 1,
    retryDelayMs: number = 250,
): Promise<T> {
    try {
        const response = await apiClient.get(url, config);
        return response.data as T;
    } catch (err) {
        const isNetworkError = axios.isAxiosError(err) && !err.response && err.code === "ERR_NETWORK";
        if (!isNetworkError || retries <= 0) {
            throw err;
        }

        await sleep(retryDelayMs);
        return getWithRetry<T>(url, config, retries - 1, retryDelayMs * 2);
    }
}

export async function listConversations(
    userId: string,
    limit: number = 20,
    workspaceId?: string,
) {
    const params: any = { user_id: userId, limit };
    if (workspaceId) {
        params.workspace_id = workspaceId;
    }
    return getWithRetry("/conversations", { params });
}

export async function getConversationMessages(conversationId: string, userId: string) {
    return getWithRetry(`/conversations/${conversationId}/messages`, {
        params: { user_id: userId },
    });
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
