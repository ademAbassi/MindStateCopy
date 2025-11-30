import axios from "axios";


import { apiClient } from "./client/apiClient";

export interface WorkspaceIn {
    name: string;
    description?: string;
    user_id: string;
}


export async function createWorkspace(payload: WorkspaceIn) {
    try {
        const response = await apiClient.post("/workspaces", payload);
        return response.data;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to create workspace";
        throw new Error(message);
    }
}

// ✅ List all workspaces
export async function listWorkspaces(userId?: string) {
    try {
        const response = await apiClient.get("/workspaces", {
            params: userId ? { user_id: userId } : {}
        });

        return response.data;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to fetch workspaces";
        throw new Error(message);
    }
}

// ✅ Select a workspace
export async function selectWorkspace(workspaceId: string) {
    try {
        const response = await apiClient.post("/workspaces/select", null, {
            params: {workspace_id: workspaceId },
        });
        return response.data; // { ok, client_id, workspace_id }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to select workspace";
        throw new Error(message);
    }
}


export async function updateWorkspace(id: string, payload: WorkspaceIn) {
    try {
        const res = await apiClient.patch(`/workspaces/${id}`, payload);
        return res.data;
    } catch (error: any) {
        throw new Error(error.response?.data?.detail || "Failed to update workspace");
    }
}

export async function deleteWorkspace(id: string) {
    try {
        const res = await apiClient.delete(`/workspaces/${id}`);
        return res.data;
    } catch (error: any) {
        throw new Error(error.response?.data?.detail || "Failed to delete workspace");
    }
}
