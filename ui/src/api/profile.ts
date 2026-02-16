import axios from "axios";
import { apiClient } from "./client/apiClient";


export interface Profile {
    user_id: string;
    display_name?: string;
    locale?: string;
    notifications_enabled?: boolean;
    default_workspace_id?: string;
    default_agent_id?: string;
    default_model?: string;
    prefer_original_language?: boolean;
}

// ✅ Get a profile
export async function getProfile(userId: string) {
    try {
        const response = await apiClient.get(`/profile/${userId}`);
        return response.data as Profile;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to fetch profile";
        throw new Error(message);
    }
}

// ✅ Update a profile
export async function updateProfile(userId: string, data: Profile) {
    try {
        const response = await apiClient.put(`/profile/${userId}`, data);
        return response.data; // { ok: true, profile: {...} }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to update profile";
        throw new Error(message);
    }
}
