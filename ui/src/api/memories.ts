import { apiClient } from "./client/apiClient";

export type MemoryType = "preference" | "fact" | "instruction" | "project_context";

export interface UserMemory {
    id: number;
    user_id: string;
    client_id?: string | null;
    workspace_id?: string | null;
    agent_id?: string | null;
    type: MemoryType;
    content: string;
    confidence: number;
    source_conversation_id?: string | null;
    last_used_at?: string | null;
    is_active: boolean;
    created_at?: string | null;
    updated_at?: string | null;
}

export async function listUserMemories(userId: string): Promise<UserMemory[]> {
    const res = await apiClient.get(`/memories/user/${userId}`);
    return res.data.items || [];
}

export async function createUserMemory(payload: {
    user_id: string;
    content: string;
    type: MemoryType;
    client_id?: string | null;
    workspace_id?: string | null;
    agent_id?: string | null;
}): Promise<UserMemory> {
    const res = await apiClient.post("/memories", payload);
    return res.data;
}

export async function deleteUserMemory(memoryId: number, userId: string): Promise<void> {
    await apiClient.delete(`/memories/${memoryId}`, { params: { user_id: userId } });
}
