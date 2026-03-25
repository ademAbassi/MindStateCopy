import { apiClient } from "./client/apiClient";

export interface QuotaModelBreakdown {
    calls: number;
    tokens: number;
    cost_usd: number;
    percentage: number;
}

export interface QuotaData {
    user_id: string;
    percentage_used: number;
    total_cost_usd: number;
    costs_limit_usd: number;
    total_tokens: number;
    total_requests: number;
    by_model: Record<string, QuotaModelBreakdown>;
    period: {
        start: string;
        end: string;
    };
}

export const getUserQuota = async (userId: string): Promise<QuotaData> => {
    const res = await apiClient.get(`/usage/${userId}/quota`);
    return res.data;
};
