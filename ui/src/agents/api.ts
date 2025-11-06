import axios from "axios";
import { AgentConfig } from "../types";

const api = axios.create({
  baseURL: import.meta.env.VITE_AI_URL || "http://localhost:8000",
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



export async function uploadToMinio(clientId: string, file: File) {
  const formData = new FormData();
  formData.append("client_id", clientId);
  formData.append("file", file);

  const response = await fetch("http://localhost:8000/documents/upload", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Upload failed: ${response.statusText}`);
  }

  return await response.json();
}

