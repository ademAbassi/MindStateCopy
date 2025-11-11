import axios from "axios";
import { AgentConfig } from "../types";

const agents = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/agents`
});

export const getAgents = async () => {
    const res = await agents.get("/");
    return res.data;
};

export const createAgent = async (agent: AgentConfig) => {
    const res = await agents.post("/", agent);
    return res.data;
};

export const sendMessage = async (agentId: string, message: string) => {
    const res = await agents.post(`/${agentId}/chat`, { message });
    return res.data;
};

export const selectAgent = async (userId: string, agentId: string, workspaceId?: string) => {
    const res = await agents.post("/select", {
        user_id: userId,
        agent_id: agentId,
        workspace_id: workspaceId,
    });
    return res.data;
};