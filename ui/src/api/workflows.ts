import { apiClient } from "./client/apiClient";

/**
 * Types pour les Workflows (Frontend D, v0.1)
 * Moteur d'exécution séquentiel : Trigger → Agents → Conditions → End
 * Contexte partagé entre nodes : {{$last}}, {{node_id.path}}
 */

export type NodeType = "Trigger" | "Agent" | "Condition" | "End";

export interface WorkflowNode {
  id: string;
  type: NodeType;
  position: { x: number; y: number };
  data: Record<string, any>;
  label?: string;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  data?: Record<string, any>;
}

export interface WorkflowDefinition {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface AutomationWorkflow {
  id: number;
  name: string;
  description?: string;
  user_id: string;
  client_id?: string;
  definition: WorkflowDefinition;
  enabled: boolean;
  last_run_at?: string;
  last_status?: "success" | "error" | null;
  last_error?: string | null;
  run_count: number;
  created_at: string;
  updated_at: string;
}

export interface WorkflowRun {
  id: number;
  workflow_id: number;
  started_at: string;
  finished_at?: string;
  status: "running" | "success" | "error";
  trace?: Array<{
    node_id: string;
    label: string;
    status: "running" | "success" | "error";
    output?: any;
    ms?: number;
  }>;
  error?: string;
}

export interface WorkflowCreatePayload {
  name: string;
  description?: string;
  definition?: WorkflowDefinition;
}

export interface WorkflowUpdatePayload {
  name?: string;
  description?: string;
  definition?: WorkflowDefinition;
  enabled?: boolean;
}

/**
 * CRUD Workflows
 */

export const listWorkflows = async (): Promise<AutomationWorkflow[]> => {
  const res = await apiClient.get("/automations/workflows");
  return res.data.items || [];
};

export const getWorkflow = async (id: number): Promise<AutomationWorkflow> => {
  const res = await apiClient.get(`/automations/workflows/${id}`);
  return res.data;
};

export const createWorkflow = async (
  payload: WorkflowCreatePayload
): Promise<AutomationWorkflow> => {
  const res = await apiClient.post("/automations/workflows", payload);
  return res.data;
};

export const updateWorkflow = async (
  id: number,
  payload: WorkflowUpdatePayload
): Promise<AutomationWorkflow> => {
  const res = await apiClient.patch(`/automations/workflows/${id}`, payload);
  return res.data;
};

export const deleteWorkflow = async (id: number): Promise<void> => {
  await apiClient.delete(`/automations/workflows/${id}`);
};

/**
 * Run & Traces
 */

export const runWorkflow = async (id: number): Promise<WorkflowRun> => {
  const res = await apiClient.post(`/automations/workflows/${id}/run`);
  return res.data;
};

export const listWorkflowRuns = async (
  workflowId: number,
  limit: number = 25
): Promise<WorkflowRun[]> => {
  const res = await apiClient.get(`/automations/workflows/${workflowId}/runs`, {
    params: { limit },
  });
  return res.data.items || [];
};
