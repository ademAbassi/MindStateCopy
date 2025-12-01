// src/api/matches.ts
import { apiClient } from "../client/apiClient";

// ========== Phase 5: Match History ==========

// -------- GET: List Matches with Filters --------
export interface MatchFilters {
    cv_id?: number;
    jd_id?: number;
    min_score?: number;
    recommendation?: string;
    limit?: number;
}

export const listMatches = async (filters: MatchFilters = {}) => {
    const params = new URLSearchParams();

    if (filters.cv_id) params.append('cv_id', filters.cv_id.toString());
    if (filters.jd_id) params.append('jd_id', filters.jd_id.toString());
    if (filters.min_score) params.append('min_score', filters.min_score.toString());
    if (filters.recommendation) params.append('recommendation', filters.recommendation);
    if (filters.limit) params.append('limit', filters.limit.toString());

    const queryString = params.toString();
    const url = queryString ? `/api/matches?${queryString}` : '/api/matches';

    const res = await apiClient.get(url);
    return res.data;
};

// -------- GET: Get Match Details by ID --------
export const getMatchById = async (matchId: number) => {
    const res = await apiClient.get(`/api/matches/${matchId}`);
    return res.data;
};
