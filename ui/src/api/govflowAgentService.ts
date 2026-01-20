// src/client/govflowApi.ts
import { apiClient, getAuthToken, buildApiUrl } from "./client/apiClient";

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
export interface FiscalAchatItem {
  document_id: number;
  original_url: string;
  normalized_url?: string | null;
  company_name?: string | null;
  iu?: string | null;
  created_at: string; // ISO datetime string (e.g. "2025-12-29T11:10:29.339985+00:00")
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
const BASE = "govflow";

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
export const uploadMultipleAchats = async (
  files: File[],
  companyIu?: string
) => {
  const form = new FormData();

  // append files
  files.forEach((file) => {
    form.append("files", file); // MUST be "files"
  });

  // append optional company_iu
  if (companyIu) {
    form.append("company_iu", companyIu);
  }

  const res = await apiClient.post(`${BASE}/upload-achats/`, form);
  return res.data;
};

/** Get all fiscal achats (returns List[FiscalAchatResponse]) */
export const getAllFiscalAchats = async (): Promise<FiscalAchatItem[]> => {
  const res = await apiClient.get<FiscalAchatItem[]>(`${BASE}/fiscal/achats`);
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

/* ---------- Fiscal / Ventes endpoints ---------- */

/** Get all fiscal ventes (returns List[FiscalVenteResponse]) */
export const getAllFiscalVentes = async (): Promise<FiscalAchatItem[]> => {
  const res = await apiClient.get<FiscalAchatItem[]>(`${BASE}/fiscal_ventes`);
  return res.data;
};

/** Delete a fiscal vente document by document_id */
export const deleteFiscalVente = async (documentId: number) => {
  const res = await apiClient.delete(`${BASE}/fiscal_ventes/${documentId}`);
  return res.data;
};


/** Upload multiple ventes files (files: List[UploadFile]) */
export const uploadMultipleVentes = async (
  files: File[],
  companyIu?: string
) => {
  const form = new FormData();

  // append files
  files.forEach((file) => {
    form.append("files", file); // MUST be "files"
  });

  // append optional company_iu
  if (companyIu) {
    form.append("company_iu", companyIu);
  }

  const res = await apiClient.post(`${BASE}/upload-ventes/`, form);
  return res.data;
};

/**
 * Download a fiscal file with authentication.
 * This function fetches the file through the backend endpoint which generates fresh presigned URLs,
 * avoiding the 1-hour expiration issue of stored presigned URLs.
 * 
 * The apiClient automatically includes the Bearer token for authentication.
 * 
 * @param fileType - Type of file (achats, achats_normalized, ventes, ventes_normalized, etc.)
 * @param minioUrl - The original MinIO URL stored in the database (used to extract filename)
 * @param customFilename - Optional custom filename for the download
 */
export const downloadFiscalFile = async (
  fileType: string,
  minioUrl: string,
  customFilename?: string
): Promise<void> => {
  try {
    // Extract filename from the MinIO URL
    const urlObj = new URL(minioUrl);
    const pathname = urlObj.pathname;
    const filename = decodeURIComponent(pathname.split('/').pop() || 'document.xlsx');

    if (!filename) {
      throw new Error('Could not extract filename from URL');
    }

    // Fetch the file using apiClient (includes Bearer token)
    const response = await apiClient.get(
      `${BASE}/download/${fileType}/${encodeURIComponent(filename)}`,
      { responseType: 'blob' }
    );

    // Create blob URL and trigger download
    const blob = new Blob([response.data]);
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = customFilename || filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up blob URL
    URL.revokeObjectURL(blobUrl);
  } catch (e) {
    console.error('[downloadFiscalFile] Error downloading file:', e);
    throw e;
  }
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

// SSE Streaming version of analyzeWithTask

export interface StreamCallbacks {
  onToken?: (token: string) => void;
  onDone?: (response: TaskResponse) => void;
  onError?: (error: string) => void;
}

export const analyzeWithTaskStream = async (
  sessionId: string,
  userQuery: string,
  callbacks: StreamCallbacks,
  userId?: string | null,
  file?: File | null
): Promise<void> => {
  const form = new FormData();
  form.append("user_query", userQuery);
  if (userId) form.append("user_id", userId);
  if (file) form.append("file", file);
  // Build URL same way as apiClient.post(`${BASE}/task/${sessionId}`, ...)
  const url = buildApiUrl(`${BASE}/task/${encodeURIComponent(sessionId)}`);

  // Get auth token from apiClient (same as Keycloak interceptor uses)
  const authToken = getAuthToken();


  try {
    const response = await fetch(url, {
      method: "POST",
      body: form,
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("No response body");
    }

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {

        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            console.log('[SSE] Parsed data:', data);
            if (data.type === "token" && callbacks.onToken) {
              callbacks.onToken(data.content);
            } else if (data.type === "done" && callbacks.onDone) {
              console.log('[SSE] Done received, calling onDone');
              callbacks.onDone({
                result: data.result,
                task: data.task,
                raw: data.raw,
              });
            } else if (data.type === "error" && callbacks.onError) {
              callbacks.onError(data.message);
            }
          } catch (e) {
            console.log('[SSE] JSON parse error:', e);
            // Skip invalid JSON lines
          }
        }
      }
    }
  } catch (error) {
    if (callbacks.onError) {
      callbacks.onError(error instanceof Error ? error.message : "Unknown error");
    }
  }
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
