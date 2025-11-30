// src/api/clients.ts
import { apiClient } from "./client/apiClient";
import { Client } from "../types";

// This matches your style: create uses ClientConfig + PATCH uses Partial<ClientConfig>
export interface ClientConfig {
    id?: string;
    name: string;
    prompt: string; // HEX color
    selected_workspace_id?: string | null;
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
    const res = await apiClient.post("/clients", data);
    return res.data;
};

/* ========================
   UPDATE CLIENT
======================== */
export const updateClient = async (
    clientId: string,
    updates: Partial<ClientConfig>
): Promise<Client> => {
    const res = await apiClient.patch(`/clients/${clientId}`, updates);
    return res.data;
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
