import { apiClient } from "./client/apiClient";

export interface Registration {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  company: string;
  plan: string;
  plan_label: string;
  amount: string;
  payment_method: string;
  status: "pending" | "activated" | "rejected";
  keycloak_user_id: string;
  notes: string;
  created_at: string | null;
  activated_at: string | null;
}

export interface RegistrationStats {
  total: number;
  pending: number;
  activated: number;
  rejected: number;
}

export async function listRegistrations(status?: string): Promise<Registration[]> {
  const params = status ? { status } : {};
  const res = await apiClient.get("/admin/registrations/", { params });
  return res.data;
}

export async function getRegistrationStats(): Promise<RegistrationStats> {
  const res = await apiClient.get("/admin/registrations/stats");
  return res.data;
}

export async function activateRegistration(id: number, notes?: string) {
  const res = await apiClient.post(`/admin/registrations/${id}/activate`, { notes });
  return res.data;
}

export async function rejectRegistration(id: number, notes?: string) {
  const res = await apiClient.post(`/admin/registrations/${id}/reject`, { notes });
  return res.data;
}

export async function changePlan(id: number, plan: string) {
  const res = await apiClient.put(`/admin/registrations/${id}/change-plan`, { plan });
  return res.data;
}

export async function deleteRegistration(id: number) {
  const res = await apiClient.delete(`/admin/registrations/${id}`);
  return res.data;
}
