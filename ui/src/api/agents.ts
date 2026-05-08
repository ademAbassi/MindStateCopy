import { AgentConfig } from "../types";
import { apiClient } from "./client/apiClient";
import keycloak from "../auth/keycloak";

export interface AgentShareTarget {
    id: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    role?: string;
    client_id?: string | null;
}

export interface AgentShare {
    id: number;
    agent_id: number;
    targetUserId: string;
    targetName?: string | null;
    targetEmail?: string | null;
}


export const getAgents = async () => {
    const res = await apiClient.get("/agents");
    return res.data;
};

export const getAgentsByUser = async (userId: string, workspaceId?: string) => {
    const params: any = {};
    if (workspaceId) {
        params.workspace_id = workspaceId;   // 🆕
    }

    const res = await apiClient.get(`/agents/user/${userId}`, { params });
    return res.data;
};

export const createAgent = async (agent: AgentConfig) => {
    try {
        const res = await apiClient.post("/agents", agent);
        return res.data;
    } catch (error: any) {
        const message =
            error.response?.data?.detail ||
            error.response?.data?.message ||
            error.message ||
            "Failed to create agent";
        throw new Error(message);
    }
};

export const updateAgent = async (agentId: number, agentData: Partial<AgentConfig>) => {
    const res = await apiClient.put(`/agents/${agentId}`, agentData);
    return res.data;
};

export const deleteAgent = async (agentId: number) => {
    const res = await apiClient.delete(`/agents/${agentId}`);
    return res.data;
};

export const getAgentShareTargets = async () => {
    const res = await apiClient.get("/agents/share-targets");
    return res.data.users as AgentShareTarget[];
};

export const getAgentShares = async (agentId: number) => {
    const res = await apiClient.get(`/agents/${agentId}/shares`);
    return res.data.shares as AgentShare[];
};

export const replaceAgentShares = async (agentId: number, targetUserIds: string[]) => {
    const res = await apiClient.put(`/agents/${agentId}/shares`, { targetUserIds });
    return res.data;
};


// Live activity step from NDJSON stream
export interface ActivityStep {
    id: string;
    event: "start" | "end";
    name: string;
    label: string;
    duration_ms?: number;
    detail?: string;
    sources?: { url: string; title: string }[];
}

// Smart Tool Suggestion from NDJSON stream
export interface ToolSuggestion {
    tool: "web_search" | "code_interpreter";
    reason: string;
    reason_en: string;
}

export interface StreamDoneMetadata {
    usage?: {
        input_tokens?: number;
        output_tokens?: number;
        total_tokens?: number;
    };
}

export async function sendMessage(
    agentId: string,
    userId: string,
    message: string,
    llm: string,
    conversationId?: string | null,
    workspaceId?: string | null,
    file?: File | null,
    enableWebSearch?: boolean,
    enableCodeInterpreter?: boolean,
    enableWorkspaceFiles?: boolean,
    enableGithubMcp?: boolean,
    enableOutlookMcp?: boolean,
    enableTeamsMcp?: boolean,
    enableSharePointMcp?: boolean,
    githubRepoUrl?: string | null,
    fileInfo?: { id: string; filename: string; content_type: string } | null,
    streaming?: boolean,
    onStreamChunk?: (chunk: string) => void,
    language?: string | null,
    onActivityStep?: (step: ActivityStep) => void,
    skipSuggestions?: boolean,
    onToolSuggestion?: (suggestion: ToolSuggestion) => void,
    teamId?: number | null,
    extraAgentIds?: number[],
    onStreamDone?: (metadata: StreamDoneMetadata) => void,
) {
    const form = new FormData();

    form.append("user_id", userId);
    form.append("message", message);
    form.append("model", llm);
    form.append("enable_web_search", String(enableWebSearch ?? false));
    form.append("enable_code_interpreter", String(enableCodeInterpreter ?? false));
    form.append("enable_workspace_files", String(enableWorkspaceFiles ?? false));
    form.append("enable_github_mcp", String(enableGithubMcp ?? false));
    form.append("enable_outlook_mcp", String(enableOutlookMcp ?? false));
    form.append("enable_teams_mcp", String(enableTeamsMcp ?? false));
    form.append("enable_sharepoint_mcp", String(enableSharePointMcp ?? false));
    if (githubRepoUrl) {
        form.append("github_repo_url", githubRepoUrl);
    }
    form.append("streaming", String(streaming ?? false));
    form.append("skip_suggestions", String(skipSuggestions ?? false));
    if (teamId != null) {
        form.append("team_id", String(teamId));
    }
    // Multi-tag: send each extra agent id under the same key so FastAPI
    // collects them as `List[int]` (extra_agent_ids: int = Form(...)).
    if (extraAgentIds && extraAgentIds.length > 0) {
        for (const id of extraAgentIds) {
            form.append("extra_agent_ids", String(id));
        }
    }

    if (workspaceId) {
        form.append("workspace_id", workspaceId);
    }

    if (file) {
        form.append("file", file);
    }

    // Add language if provided
    if (language) {
        form.append("language", language);
    }

    // Send file info if available (for workspace files)
    if (fileInfo) {
        form.append("file_id", fileInfo.id);
        form.append("file_content_type", fileInfo.content_type);
    }

    // Smart endpoint selection based on conversation state
    const endpoint = conversationId
        ? `/agents/${agentId}/chat/${conversationId}`
        : `/agents/${agentId}/chat`;

    try {
        if (streaming && onStreamChunk) {
            // Use fetch for streaming with auth headers
            const baseURL = apiClient.defaults.baseURL || "";
            const headers: HeadersInit = {};

            // Add auth header if authenticated
            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(`${baseURL}${endpoint}`, {
                method: "POST",
                body: form,
                headers,
            });

            if (!response.ok) {
                let detail = `Streaming failed: ${response.status}`;
                try {
                    const errBody = await response.json();
                    if (errBody?.detail) detail = errBody.detail;
                } catch { /* ignore parse errors */ }
                throw new Error(detail);
            }

            // Read conversation metadata from headers
            const streamConversationId = response.headers.get("X-Conversation-Id") || "";
            const rawConversationTitle = response.headers.get("X-Conversation-Title") || "";
            let streamConversationTitle = "";
            if (rawConversationTitle) {
                try {
                    streamConversationTitle = decodeURIComponent(rawConversationTitle);
                } catch {
                    streamConversationTitle = rawConversationTitle;
                }
            }

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error("No response body");
            }

            const decoder = new TextDecoder();
            let fullResponse = "";
            let lineBuffer = "";
            let isNdjson: boolean | null = null; // auto-detect on first chunk
            let hasSuggestions = false;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const text = decoder.decode(value, { stream: true });
                if (!text) continue;

                // Auto-detect format on first chunk
                if (isNdjson === null) {
                    isNdjson = text.trimStart().startsWith("{");
                }

                if (!isNdjson) {
                    // Legacy plain-text fallback
                    fullResponse += text;
                    onStreamChunk(text);
                    continue;
                }

                // NDJSON parsing: buffer lines, handle partial lines across chunks
                lineBuffer += text;
                const lines = lineBuffer.split("\n");
                // Last element may be incomplete — keep it in buffer
                lineBuffer = lines.pop() || "";

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed) continue;

                    try {
                        const data = JSON.parse(trimmed);

                        if (data.type === "token") {
                            fullResponse += data.content;
                            onStreamChunk(data.content);
                        } else if (data.type === "step" && onActivityStep) {
                            onActivityStep(data as ActivityStep);
                        } else if (data.type === "suggestion" && onToolSuggestion) {
                            hasSuggestions = true;
                            onToolSuggestion(data as ToolSuggestion);
                        } else if (data.type === "done" && onStreamDone) {
                            onStreamDone(data as StreamDoneMetadata);
                        } else if (data.type === "error") {
                            throw new Error(data.message || "Streaming error");
                        }
                        // "done" / "keepalive" — ignore, stream closes naturally
                    } catch (parseErr) {
                        if (parseErr instanceof SyntaxError) {
                            // Not valid JSON — treat as plain text token
                            fullResponse += trimmed;
                            onStreamChunk(trimmed);
                        } else {
                            throw parseErr;
                        }
                    }
                }
            }

            // Process any remaining buffer
            if (lineBuffer.trim()) {
                try {
                    const data = JSON.parse(lineBuffer.trim());
                    if (data.type === "token") {
                        fullResponse += data.content;
                        onStreamChunk(data.content);
                    } else if (data.type === "step" && onActivityStep) {
                        onActivityStep(data as ActivityStep);
                    } else if (data.type === "suggestion" && onToolSuggestion) {
                        hasSuggestions = true;
                        onToolSuggestion(data as ToolSuggestion);
                    } else if (data.type === "done" && onStreamDone) {
                        onStreamDone(data as StreamDoneMetadata);
                    }
                } catch {
                    // Not JSON — treat as plain text
                    fullResponse += lineBuffer.trim();
                    onStreamChunk(lineBuffer.trim());
                }
            }

            // Return a compatible response structure with conversation_id
            return {
                reply: fullResponse,
                conversation_id: streamConversationId,
                conversation_title: streamConversationTitle,
                has_suggestions: hasSuggestions,
            };
        } else {
            // Original axios behavior
            const response = await apiClient.post(
                endpoint,
                form,
                {
                    headers: {
                        "Content-Type": "multipart/form-data",
                    },
                }
            );

            return response.data;
        }
    } catch (err: any) {
        console.error("Error sending message:", err);
        throw new Error(
            err?.response?.data?.detail || err?.message || "Failed to send message"
        );
    }
}


export const selectAgent = async (userId: string, agentId: string, workspaceId?: string) => {
    const res = await apiClient.post("/agents/select", {
        user_id: userId,
        agent_id: agentId,
        workspace_id: workspaceId,
    });
    return res.data;
};
