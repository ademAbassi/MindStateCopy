import { apiClient } from "./client/apiClient";

export const getTeamsByUser = async (userId: string, workspaceId?: string) => {
    const params: any = {};
    if (workspaceId) params.workspace_id = workspaceId;
    const res = await apiClient.get(`/agent-teams/user/${userId}`, { params });
    return res.data;
};

export const getTeam = async (teamId: number) => {
    const res = await apiClient.get(`/agent-teams/${teamId}`);
    return res.data;
};

export const createTeam = async (data: { name: string; description?: string; userId: string; workspaceId?: string }) => {
    const res = await apiClient.post("/agent-teams/", data);
    return res.data;
};

export const updateTeam = async (teamId: number, data: { name?: string; description?: string }) => {
    const res = await apiClient.put(`/agent-teams/${teamId}`, data);
    return res.data;
};

export const deleteTeam = async (teamId: number) => {
    const res = await apiClient.delete(`/agent-teams/${teamId}`);
    return res.data;
};

export interface TeamShare {
    id: number;
    team_id: number;
    targetUserId: string;
    targetName?: string | null;
    targetEmail?: string | null;
}

export const getTeamShares = async (teamId: number) => {
    const res = await apiClient.get(`/agent-teams/${teamId}/shares`);
    return res.data.shares as TeamShare[];
};

export const replaceTeamShares = async (teamId: number, targetUserIds: string[]) => {
    const res = await apiClient.put(`/agent-teams/${teamId}/shares`, { targetUserIds });
    return res.data;
};

export const addTeamMember = async (teamId: number, data: { agentId: number; positionX: number; positionY: number; role?: string }) => {
    const res = await apiClient.post(`/agent-teams/${teamId}/members`, data);
    return res.data;
};

export const removeTeamMember = async (teamId: number, memberId: number) => {
    const res = await apiClient.delete(`/agent-teams/${teamId}/members/${memberId}`);
    return res.data;
};

export const saveTeamLayout = async (teamId: number, data: { members: any[]; connections: any[] }) => {
    const res = await apiClient.put(`/agent-teams/${teamId}/layout`, data);
    return res.data;
};

export interface SuggestedMember {
    agent_id: number;
    agent_name: string;
    role: string;
    execution_order: number;
}

export interface TeamSuggestion {
    name: string;
    description: string;
    members: SuggestedMember[];
    rationale?: string | null;
}

export const suggestTeam = async (data: {
    userId: string;
    instructions: string;
    workspaceId?: string;
}): Promise<TeamSuggestion> => {
    const res = await apiClient.post("/agent-teams/suggest", {
        user_id: data.userId,
        instructions: data.instructions,
        workspace_id: data.workspaceId,
    });
    return res.data;
};
