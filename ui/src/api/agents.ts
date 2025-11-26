import axios from "axios";
import { AgentConfig } from "../types";

const agents = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/agents`
});

export const getAgents = async () => {
    const res = await agents.get("/");
    return res.data;
};
export const getAgentsByUser = async (userId: string) => {
    const res = await agents.get(`/user/${userId}`);
    return res.data;
};

export const createAgent = async (agent: AgentConfig) => {
    const res = await agents.post("/", agent);
    return res.data;
};
export const updateAgent = async (agentId: number, agentData: Partial<AgentConfig>) => {
    const res = await agents.put(`/${agentId}`, agentData);
    return res.data;
};
export const deleteAgent = async (agentId: number) => {
    const res = await agents.delete(`/${agentId}`);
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
    const res = await agents.post(`/${agentId}/chat`, payload);
    return res.data;
}


export const selectAgent = async (userId: string, agentId: string, workspaceId?: string) => {
    const res = await agents.post("/select", {
        user_id: userId,
        agent_id: agentId,
        workspace_id: workspaceId,
    });
    return res.data;
};