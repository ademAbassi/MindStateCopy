import axios from "axios";

const workspaces = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/workspaces`,
});

export interface WorkspaceIn {
    name: string;
    description?: string;
    client_id?: string;
}


export async function createWorkspace(payload: WorkspaceIn) {
    try {
        const response = await workspaces.post("", payload);
        return response.data; // { id, name, description }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to create workspace";
        throw new Error(message);
    }
}

// ✅ List all workspaces
export async function listWorkspaces() {
    try {
        const response = await workspaces.get("");
        return response.data; // { workspaces: [...] }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to fetch workspaces";
        throw new Error(message);
    }
}

// ✅ Select a workspace
export async function selectWorkspace(clientId: string, workspaceId: string) {
    try {
        const response = await workspaces.post("/select", null, {
            params: { client_id: clientId, workspace_id: workspaceId },
        });
        return response.data; // { ok, client_id, workspace_id }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to select workspace";
        throw new Error(message);
    }
}
