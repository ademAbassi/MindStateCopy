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
    connector_outlook?: boolean;
    connector_teams?: boolean;
    connector_sharepoint?: boolean;
    connector_slack?: boolean;
    connector_github?: boolean;
    connector_google_drive?: boolean;
    connector_gmail?: boolean;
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

// ── Microsoft 365 OAuth ─────────────────────────────────────────

export async function getMicrosoftConnectUrl(userId: string, advanced = false): Promise<string> {
    const response = await apiClient.get(`/profile/${userId}/microsoft/connect`, {
        params: { advanced },
    });
    return response.data.auth_url;
}

export async function getMicrosoftAdminConsentUrl(userId: string, tenant?: string): Promise<string> {
    const response = await apiClient.get(`/profile/${userId}/microsoft/admin-consent-url`, {
        params: tenant ? { tenant } : {},
    });
    return response.data.auth_url;
}

export async function getMicrosoftStatus(
    userId: string
): Promise<{ connected: boolean; email?: string; account_type?: "personal" | "work" | null }> {
    const response = await apiClient.get(`/profile/${userId}/microsoft/status`);
    return response.data;
}

export async function disconnectMicrosoft(userId: string): Promise<void> {
    await apiClient.delete(`/profile/${userId}/microsoft/disconnect`);
}
