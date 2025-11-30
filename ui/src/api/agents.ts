import axios from "axios";
import { AgentConfig } from "../types";
import { apiClient } from "./client/apiClient";



export const getAgents = async () => {
    const res = await apiClient.get("/agents");
    return res.data;
};
export const getAgentsByUser = async (userId: string) => {
    const res = await apiClient.get(`/agents/user/${userId}`);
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
    model: string,
    conversationId?: string | null
) {
    const payload: any = {
        user_id: userId,
        message,
        model, // <-- IMPORTANT
    };

    if (conversationId) {
        payload.conversation_id = conversationId;
    }

    // FIXED: relative to baseURL
    const res = await apiClient.post(`/agents/${agentId}/chat`, payload);
    return res.data;
}


export const selectAgent = async (userId: string, agentId: string, workspaceId?: string) => {
    const res = await apiClient.post("/agents/select", {
        user_id: userId,
        agent_id: agentId,
        workspace_id: workspaceId,
    });
    return res.data;
};