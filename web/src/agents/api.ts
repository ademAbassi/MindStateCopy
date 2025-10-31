import axios from "axios";
import { AgentConfig } from "../types";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
});

export const getAgents = async () => {
    const res = await api.get("/agents");
    return res.data;
};

export const createAgent = async (agent: AgentConfig) => {
    const res = await api.post("/agents", agent);
    return res.data;
};

export const sendMessage = async (agentId: string, message: string) => {
    const res = await api.post(`/agents/${agentId}/chat`, { message });
    return res.data;
};
