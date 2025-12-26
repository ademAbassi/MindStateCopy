// src/client/govflowApi.ts
import { apiClient } from "./client/apiClient";

/* ---------- Types (match your FastAPI models) ---------- */

/* Company IU models */
export interface CompanyIUCreate {
  company_name: string;
  iu: string;
}

export interface CompanyIUUpdate {
  company_name?: string | null;
  iu?: string | null;
}

export interface CompanyIUResponse {
  id: number;
  company_name: string;
  iu: string;
  created_at: string; // ISO datetime string from backend
}

/* Fiscal / Achats models */
export interface FiscalAchatResponse {
  // id: number (commented out in backend); mapped as document_id
  document_id: number;
  minio_url?: string | null;
  facture?: string | null;
  date?: string | null; // use ISO date string
  fournisseur?: string | null;
  iu?: string | null;
  ht?: number | null;
  tva?: number | null;
  ttc?: number | null;
  mode?: string | null;
  year_month?: string | null;
  created_at?: string | null; // ISO datetime
}

/* Sessions / Task / History models */
export interface TaskResponse {
  result: string;
  task?: string | null;
  raw?: Record<string, any> | null;
}

export interface GovFlowMessage {
  role: string; // "user" | "assistant"
  content: string;
  task?: string | null;
  raw?: Record<string, any> | null;
}

export interface GovFlowHistoryResponse {
  session_id: string;
  messages: GovFlowMessage[];
}

/* Session initialize response */
export interface InitializeSessionResponse {
  session_id: string;
}

/* ---------- Base path for this router ---------- */
const BASE = "ai/govflow";

/* ---------- Company IU endpoints ---------- */

/** Upload a single file (UploadFile on FastAPI) */
export const uploadCompanyIU = async (file: File) => {
  const form = new FormData();
  form.append("file", file);
  const res = await apiClient.post(`${BASE}/upload-company-iu/`, form);
  return res.data;
};

/** Create a company IU entry */
export const createCompanyIU = async (payload: CompanyIUCreate) => {
  const res = await apiClient.post<CompanyIUResponse>(`${BASE}/company-iu/`, payload);
  return res.data;
};

/** Get list of all company IU entries */
export const getAllCompanyIU = async (): Promise<CompanyIUResponse[]> => {
  const res = await apiClient.get<CompanyIUResponse[]>(`${BASE}/company-iu/`);
  return res.data;
};

/** Get single company IU by id 
export const getCompanyIU = async (companyId: number): Promise<CompanyIUResponse> => {
  const res = await apiClient.get<CompanyIUResponse>(`${BASE}/company-iu/${companyId}`);
  return res.data;
};*/

/** Partial update (PATCH) */
export const updateCompanyIU = async (
  companyId: number,
  payload: CompanyIUUpdate
): Promise<CompanyIUResponse> => {
  const res = await apiClient.patch<CompanyIUResponse>(
    `${BASE}/company-iu/${companyId}`,
    payload
  );
  return res.data;
};

/** Delete company IU */
export const deleteCompanyIU = async (companyId: number) => {
  const res = await apiClient.delete(`${BASE}/company-iu/${companyId}`);
  return res.data;
};

/* ---------- Fiscal / Achats endpoints ---------- */

/** Upload multiple achats files (files: List[UploadFile]) */
export const uploadMultipleAchats = async (files: File[]) => {
  const form = new FormData();
  files.forEach((f) => form.append("files", f)); // backend expects "files"
  // FastAPI returns JSONResponse — inspect res.data for metadata
  const res = await apiClient.post(`${BASE}/upload-achats/`, form);
  return res.data;
};

/** Get all fiscal achats (returns List[FiscalAchatResponse]) */
export const getAllFiscalAchats = async (): Promise<FiscalAchatResponse[]> => {
  const res = await apiClient.get<FiscalAchatResponse[]>(`${BASE}/fiscal/achats`);
  return res.data;
};

/**
 * Download an achats document (stream/binary)
 * Returns a Blob; UI can createObjectURL(blob) or save it using file-saver.
 */
export const downloadAchats = async (documentId: number): Promise<Blob> => {
  const res = await apiClient.get(`${BASE}/download-achats/${documentId}`, {
    responseType: "blob",
  });
  return res.data;
};

/** Delete a fiscal achat document by document_id */
export const deleteFiscalAchat = async (documentId: number) => {
  const res = await apiClient.delete(`${BASE}/fiscal/achats/${documentId}`);
  return res.data;
};

/* ---------- Sessions, Tasks & History endpoints ---------- */

/** Initialize a session: returns { session_id: string } */
export const initializeSession = async (): Promise<InitializeSessionResponse> => {
  const res = await apiClient.post<InitializeSessionResponse>(`${BASE}/initialize`);
  return res.data;
};

/** Get sessions by user id — backend signature: /session/{user_id} */
export const getSessionsByUserId = async (userId: string): Promise<any[]> => {
  // The exact session shape wasn't provided; returning any[] — adapt to your backend shape.
  const res = await apiClient.get<any[]>(`${BASE}/session/${encodeURIComponent(userId)}`);
  return res.data;
};

/**
 * Analyze with task (multipart/form-data):
 * - session_id in path
 * - user_query: required form field
 * - user_id: optional form field
 * - file: optional file field
 *
 * Returns TaskResponse (and FastAPI may exclude None fields)
 */
export const analyzeWithTask = async (
  sessionId: string,
  userQuery: string,
  userId?: string | null,
  file?: File | null
): Promise<TaskResponse> => {
  const form = new FormData();
  form.append("user_query", userQuery);
  if (userId) form.append("user_id", userId);
  if (file) form.append("file", file);

  const res = await apiClient.post<TaskResponse>(`${BASE}/task/${encodeURIComponent(sessionId)}`, form);
  return res.data;
};

/** Get govflow history for a session_id */
export const getGovflowHistory = async (sessionId: string): Promise<GovFlowHistoryResponse> => {
  const res = await apiClient.get<GovFlowHistoryResponse>(`${BASE}/history/${encodeURIComponent(sessionId)}`);
  return res.data;
};

/** Delete govflow history for a session_id */
export const deleteGovflowHistory = async (sessionId: string) => {
  const res = await apiClient.delete(`${BASE}/history/${encodeURIComponent(sessionId)}`);
  return res.data;
};

/* ---------- Helpful small utilities (optional) ---------- */

/**
 * Convenience: download a blob and create an object URL (useful in UI)
 * Caller should revoke the URL after use: URL.revokeObjectURL(url)
 */
export const downloadAchatsAsUrl = async (documentId: number): Promise<string> => {
  const blob = await downloadAchats(documentId);
  return URL.createObjectURL(blob);
};
