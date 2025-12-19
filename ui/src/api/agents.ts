import axios from "axios";
import { AgentConfig } from "../types";
import { apiClient } from "./client/apiClient";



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
    const res = await apiClient.post("/agents", agent);
    return res.data;
};
export const updateAgent = async (agentId: number, agentData: Partial<AgentConfig>) => {
    const res = await apiClient.put(`/agents/${agentId}`, agentData);
    return res.data;
};
export const deleteAgent = async (agentId: number) => {
    const res = await apiClient.delete(`/agents/${agentId}`);
    return res.data;
};


export async function sendMessage(
    agentId: string,
    userId: string,
    message: string,
    llm: string,
    conversationId?: string | null,
    workspaceId?: string | null,
    file?: File | null,
    enableWebSearch?: boolean,
    fileInfo?: { id: string; filename: string; content_type: string } | null  // NEW parameter
) {
    const form = new FormData();

    form.append("user_id", userId);
    form.append("message", message);
    form.append("model", llm);
    form.append("conversation_id", conversationId ?? "");
    form.append("workspace_id", workspaceId ?? "");
    form.append("enable_web_search", String(enableWebSearch ?? false));

    if (file) {
        form.append("file", file);
    }
    
    // NEW: Send file info if available (for workspace files)
    if (fileInfo) {
        form.append("file_id", fileInfo.id);
        form.append("file_content_type", fileInfo.content_type);
    }

    try {
        const response = await apiClient.post(
            `/agents/${agentId}/chat`,
            form,
            {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }
        );

        return response.data;
    } catch (err: any) {
        console.error("❌ Error sending message:", err);
        throw new Error(
            err?.response?.data?.detail || "Failed to send message"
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