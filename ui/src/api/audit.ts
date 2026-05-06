import { apiClient } from "./client/apiClient";

export interface AgentActionLogItem {
    id: number;
    created_at: string | null;
    conversation_id: string | null;
    user_id: string;
    client_id: string | null;
    tool_name: string;
    tool_args: Record<string, any> | null;
    result_summary: string | null;
    status: "success" | "error";
    error_message: string | null;
    duration_ms: number | null;
}

export interface AgentActionLogPage {
    total: number;
    limit: number;
    offset: number;
    items: AgentActionLogItem[];
}

export interface AuditFilters {
    user_id?: string;
    client_id?: string;
    conversation_id?: string;
    tool_name?: string;
    status?: "success" | "error";
    since?: string;
    until?: string;
    search?: string;
    limit?: number;
    offset?: number;
}

export async function listAgentActions(filters: AuditFilters = {}): Promise<AgentActionLogPage> {
    const res = await apiClient.get("/admin/audit/actions", { params: filters });
    return res.data;
}

export async function listAuditTools(): Promise<{ tools: { name: string; count: number }[] }> {
    const res = await apiClient.get("/admin/audit/tools");
    return res.data;
}

export async function getAuditStats(): Promise<{ total: number; errors: number; today: number }> {
    const res = await apiClient.get("/admin/audit/stats");
    return res.data;
}
