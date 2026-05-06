import { apiClient } from "./client/apiClient";

export type ActionType = "conversation" | "email" | "slack" | "teams" | "webhook" | "noop";

export interface ScheduledAgentJob {
    id: number;
    name: string;
    user_id: string;
    client_id: string | null;
    agent_id: number;
    agent_name: string | null;
    cron_expression: string;
    timezone: string | null;
    prompt_template: string;
    action_type: ActionType;
    action_target: Record<string, any> | null;
    enabled: boolean;
    last_run_at: string | null;
    next_run_at: string | null;
    last_status: "success" | "error" | null;
    last_error: string | null;
    run_count: number;
    created_at: string | null;
}

export interface ScheduleCreatePayload {
    name: string;
    agent_id: number;
    cron_expression: string;
    timezone?: string | null;
    prompt_template: string;
    action_type: ActionType;
    action_target?: Record<string, any> | null;
    enabled?: boolean;
}

export type ScheduleUpdatePayload = Partial<ScheduleCreatePayload>;

export const listSchedules = async (): Promise<ScheduledAgentJob[]> => {
    const res = await apiClient.get("/automations/schedules");
    return res.data.items || [];
};

export const createSchedule = async (data: ScheduleCreatePayload): Promise<ScheduledAgentJob> => {
    const res = await apiClient.post("/automations/schedules", data);
    return res.data;
};

export const updateSchedule = async (
    jobId: number,
    data: ScheduleUpdatePayload,
): Promise<ScheduledAgentJob> => {
    const res = await apiClient.patch(`/automations/schedules/${jobId}`, data);
    return res.data;
};

export const deleteSchedule = async (jobId: number): Promise<void> => {
    await apiClient.delete(`/automations/schedules/${jobId}`);
};

export const runScheduleNow = async (jobId: number): Promise<void> => {
    await apiClient.post(`/automations/schedules/${jobId}/run`);
};

/* ────────── Webhooks ────────── */
export interface AgentWebhook {
    id: number;
    name: string;
    user_id: string;
    client_id: string | null;
    agent_id: number;
    agent_name: string | null;
    token: string;
    trigger_url: string;
    has_secret: boolean;
    prompt_template: string;
    action_type: ActionType;
    action_target: Record<string, any> | null;
    enabled: boolean;
    last_called_at: string | null;
    last_status: "success" | "error" | null;
    last_error: string | null;
    call_count: number;
    created_at: string | null;
}

export interface WebhookCreatePayload {
    name: string;
    agent_id: number;
    prompt_template: string;
    action_type: ActionType;
    action_target?: Record<string, any> | null;
    secret?: string | null;
    enabled?: boolean;
}

export type WebhookUpdatePayload = Partial<WebhookCreatePayload>;

export const listWebhooks = async (): Promise<AgentWebhook[]> => {
    const res = await apiClient.get("/automations/webhooks");
    return res.data.items || [];
};

export const createWebhook = async (data: WebhookCreatePayload): Promise<AgentWebhook> => {
    const res = await apiClient.post("/automations/webhooks", data);
    return res.data;
};

export const updateWebhook = async (id: number, data: WebhookUpdatePayload): Promise<AgentWebhook> => {
    const res = await apiClient.patch(`/automations/webhooks/${id}`, data);
    return res.data;
};

export const deleteWebhook = async (id: number): Promise<void> => {
    await apiClient.delete(`/automations/webhooks/${id}`);
};

export const rotateWebhookToken = async (id: number): Promise<AgentWebhook> => {
    const res = await apiClient.post(`/automations/webhooks/${id}/rotate-token`);
    return res.data;
};
