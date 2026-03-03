// ui/src/api/realtime.ts
// API helpers for the Realtime Voice Chat endpoints.

import { apiClient, buildApiUrl, getAuthToken } from "./client/apiClient";

/** Tool flags matching the backend's Form/Query parameters. */
export interface RealtimeToolFlags {
    enable_web_search?: boolean;
    enable_code_interpreter?: boolean;
    enable_workspace_files?: boolean;
    enable_github_mcp?: boolean;
    enable_outlook_mcp?: boolean;
    enable_teams_mcp?: boolean;
    enable_sharepoint_mcp?: boolean;
    github_repo_url?: string | null;
}

/** Response from POST /agents/{agentId}/realtime/start */
export interface StartRealtimeResponse {
    conversation_id: string;
    agent_id: number;
    workspace_id: string;
}

/**
 * Create a new conversation row for a realtime voice session.
 * Mirrors the first half of `POST /agents/{agentId}/chat`.
 */
export async function startRealtimeConversation(
    agentId: string,
    userId: string,
    workspaceId?: string | null,
    conversationId?: string | null,
    tools?: RealtimeToolFlags
): Promise<StartRealtimeResponse> {
    const form = new FormData();
    form.append("user_id", userId);
    if (workspaceId) form.append("workspace_id", workspaceId);
    if (conversationId) form.append("conversation_id", conversationId);

    // Tool flags (DB-persisted ones)
    form.append("enable_workspace_files", String(tools?.enable_workspace_files ?? false));
    form.append("enable_github_mcp", String(tools?.enable_github_mcp ?? false));
    form.append("enable_outlook_mcp", String(tools?.enable_outlook_mcp ?? false));
    form.append("enable_teams_mcp", String(tools?.enable_teams_mcp ?? false));
    form.append("enable_sharepoint_mcp", String(tools?.enable_sharepoint_mcp ?? false));
    if (tools?.github_repo_url) form.append("github_repo_url", tools.github_repo_url);

    const response = await apiClient.post(
        `/agents/${agentId}/realtime/start`,
        form,
        { headers: { "Content-Type": "multipart/form-data" } }
    );
    return response.data;
}

/**
 * Build the WebSocket URL for the realtime voice session.
 *
 * Converts the HTTP base URL (VITE_AI_URL) to ws:// or wss://
 * and appends the runtime tool flags as query parameters.
 */
export function buildRealtimeWebSocketUrl(
    agentId: string,
    conversationId: string,
    userId: string,
    tools?: RealtimeToolFlags
): string {
    // Build HTTP URL first, then convert protocol
    const httpUrl = buildApiUrl(`/agents/${agentId}/realtime/${conversationId}`);
    const wsUrl = httpUrl.replace(/^http/, "ws"); // http→ws, https→wss

    const params = new URLSearchParams();
    params.set("user_id", userId);

    // Runtime-only flags (not on the Conversation model)
    params.set("enable_web_search", String(tools?.enable_web_search ?? false));
    params.set("enable_code_interpreter", String(tools?.enable_code_interpreter ?? false));

    // DB-persisted flags (also sent as query params for the WS handler)
    params.set("enable_workspace_files", String(tools?.enable_workspace_files ?? false));
    params.set("enable_github_mcp", String(tools?.enable_github_mcp ?? false));
    params.set("enable_outlook_mcp", String(tools?.enable_outlook_mcp ?? false));
    params.set("enable_teams_mcp", String(tools?.enable_teams_mcp ?? false));
    params.set("enable_sharepoint_mcp", String(tools?.enable_sharepoint_mcp ?? false));

    return `${wsUrl}?${params.toString()}`;
}
