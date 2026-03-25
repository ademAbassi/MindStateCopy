import axios from "axios";


import { apiClient } from "./client/apiClient";

export interface WorkspaceIn {
    name: string;
    description?: string;
    user_id: string;
    default?: boolean; // 👈 optional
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

export async function getDefaultWorkspace(userId: string) {
    try {
        const response = await apiClient.get("/workspaces/default", {
            params: { user_id: userId }
        });

        // returns { workspace: {...} } or { workspace: null }
        return response.data.workspace;
    } catch (error: any) {
        const status = error?.response?.status;
        if (status === 404 || status === 204) {
            return null;
        }
        const message = error.response?.data?.detail || error.message || "Failed to fetch default workspace";
        throw new Error(message);
    }
}

// ✅ Select a workspace
export async function selectWorkspace(workspaceId: string) {
    try {
        const response = await apiClient.post("/workspaces/select", null, {
            params: { workspace_id: workspaceId },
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

export async function getWorkspace(id: string) {
    try {
        const response = await apiClient.get(`/workspaces/${id}`);
        return response.data; // Expects { id, name, ... } or { workspace: ... } depending on backend
    } catch (error: any) {
        throw new Error(error.response?.data?.detail || "Failed to fetch workspace");
    }
}


export interface WorkspaceFile {
    id: string;
    workspace_id: string;
    filename: string;
    content_type: string | null;
    object_path: string;
    uploaded_by?: string | null;
    created_at: string;
    file_size_bytes: number;
}

export interface WorkspaceFileListResponse {
    files: WorkspaceFile[];
    count: number; // 🔹 total number of files
}

// 🔹 Upload a file to a specific workspace
export const uploadWorkspaceFile = async (
    workspaceId: string,
    file: File
): Promise<WorkspaceFile> => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await apiClient.post(
        `/workspaces/${workspaceId}/files/v2`,
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }
    );

    return res.data;
};

// 🔹 (Ready for later) List files for a workspace
export const listWorkspaceFiles = async (
    workspaceId: string
): Promise<WorkspaceFileListResponse> => {
    const res = await apiClient.get(`/workspaces/${workspaceId}/files/v2`);
    return res.data;
};

export const deleteWorkspaceFile = async (
    workspaceId: string,
    fileId: string
): Promise<void> => {
    await apiClient.delete(`/workspaces/${workspaceId}/files/v2/${fileId}`);
};

export const downloadWorkspaceFile = async (
    workspaceId: string,
    fileId: string,
    filename: string
): Promise<void> => {
    const res = await apiClient.get(
        `/workspaces/${workspaceId}/files/v2/${fileId}/download`,
        {
            responseType: "blob",
        }
    );

    const blob = new Blob([res.data]);
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);
};