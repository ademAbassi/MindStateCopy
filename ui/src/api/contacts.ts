import { apiClient } from "./client/apiClient";

export interface EmailContact {
    id: number;
    user_id: string;
    name: string | null;
    email: string;
    company: string | null;
    label: string | null;
    usage_count: number;
    last_used_at: string | null;
    created_at: string | null;
    updated_at: string | null;
}

export const getContactsByUser = async (userId: string, search?: string) => {
    const params: any = {};
    if (search) params.search = search;
    const res = await apiClient.get(`/contacts/user/${userId}`, { params });
    return res.data;
};

export const createContact = async (data: {
    userId: string;
    name?: string;
    email: string;
    company?: string;
    label?: string;
}) => {
    const res = await apiClient.post("/contacts/", data);
    return res.data;
};

export const updateContact = async (
    contactId: number,
    data: { name?: string; email?: string; company?: string; label?: string }
) => {
    const res = await apiClient.put(`/contacts/${contactId}`, data);
    return res.data;
};

export const deleteContact = async (contactId: number) => {
    const res = await apiClient.delete(`/contacts/${contactId}`);
    return res.data;
};
