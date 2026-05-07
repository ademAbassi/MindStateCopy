// src/api/clients.ts
import { apiClient } from "./client/apiClient";
import { Client } from "../types";

const extractApiError = (error: any, fallback: string) => {
    const detail = error?.response?.data?.detail;
    if (Array.isArray(detail)) {
        return detail
            .map((item) => item?.msg || item?.message || String(item))
            .join(" ");
    }
    return detail || error?.message || fallback;
};

// This matches your style: create uses ClientConfig + PATCH uses Partial<ClientConfig>
export interface ClientConfig {
    id?: string;
    name: string;
    prompt: string; // HEX color
    selected_workspace_id?: string | null;

    // Branding
    display_name?: string | null;
    logo_scale?: number | null;
    logo_offset_x?: number | null;
    logo_offset_y?: number | null;
    icon_scale?: number | null;
    icon_offset_x?: number | null;
    icon_offset_y?: number | null;
    primary_color?: string | null;
    accent_color?: string | null;
    gradient_from?: string | null;
    gradient_to?: string | null;
}

/* ========================
   GET ALL CLIENTS
======================== */
export const getClients = async (
    workspaceId?: string,
    search?: string
): Promise<Client[]> => {
    const params: any = {};

    if (workspaceId) params.workspace_id = workspaceId;
    if (search) params.search = search;

    const res = await apiClient.get("/clients", { params });
    return res.data; // Backend returns array of clients
};

/* ========================
   GET CLIENT BY ID
======================== */
export const getClientById = async (
    clientId: string
): Promise<Client> => {
    const res = await apiClient.get(`/clients/${clientId}`);
    return res.data;
};

/* ========================
   CREATE CLIENT
======================== */
export const createClient = async (
    data: ClientConfig
): Promise<Client> => {
    try {
        const res = await apiClient.post("/clients", data);
        return res.data;
    } catch (error: any) {
        throw new Error(extractApiError(error, "Failed to create client"));
    }
};

/* ========================
   UPDATE CLIENT
======================== */
export const updateClient = async (
    clientId: string,
    updates: Partial<ClientConfig>
): Promise<Client> => {
    try {
        const res = await apiClient.patch(`/clients/${clientId}`, updates);
        return res.data;
    } catch (error: any) {
        throw new Error(extractApiError(error, "Failed to update client"));
    }
};

/* ========================
   DELETE CLIENT
======================== */
export const deleteClient = async (
    clientId: string
) => {
    const res = await apiClient.delete(`/clients/${clientId}`);
    return res.data;
};

/* ========================
   BRANDING — current user's tenant
======================== */
import type { Branding } from "../types";

export const getMyBranding = async (): Promise<Branding> => {
    const res = await apiClient.get("/clients/me/branding");
    return res.data;
};

/* ========================
   BRANDING — upload logo / icon (super admin)
======================== */
export const uploadClientLogo = async (
    clientId: string,
    file: File
): Promise<Client> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await apiClient.put(`/clients/${clientId}/logo`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
};

export const uploadClientIcon = async (
    clientId: string,
    file: File
): Promise<Client> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await apiClient.put(`/clients/${clientId}/icon`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
};

export const deleteClientLogo = async (clientId: string): Promise<Client> => {
    const res = await apiClient.delete(`/clients/${clientId}/logo`);
    return res.data;
};

export const deleteClientIcon = async (clientId: string): Promise<Client> => {
    const res = await apiClient.delete(`/clients/${clientId}/icon`);
    return res.data;
};
