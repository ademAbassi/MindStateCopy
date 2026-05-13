import { apiClient } from "./client/apiClient";

export interface TranslatePayload {
    text: string;
    target_lang: string;
    source_lang?: string;
    workspace_id?: string | null;
    user_id?: string | null;
}

export async function translateText(payload: TranslatePayload) {
    try {
        const response = await apiClient.post("/translate", payload);
        return response.data as { translated: string; glossary_applied?: number };
    } catch (error: any) {
        const message =
            error.response?.data?.detail || error.message || "Translation failed";
        throw new Error(message);
    }
}

export interface TranslateFilePayload {
    target_lang: string;
    source_lang?: string;
    workspace_id?: string | null;
    user_id?: string | null;
}

export async function translateFiles(
    files: File[],
    payload: TranslateFilePayload,
) {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    formData.append("target_lang", payload.target_lang);
    if (payload.source_lang) formData.append("source_lang", payload.source_lang);
    if (payload.workspace_id) formData.append("workspace_id", payload.workspace_id);
    if (payload.user_id) formData.append("user_id", payload.user_id);

    try {
        const response = await apiClient.post("/translate/file", formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });
        return response.data as { translated: string; glossary_applied?: number };
    } catch (error: any) {
        const message =
            error.response?.data?.detail || error.message || "File translation failed";
        throw new Error(message);
    }
}

/** Translate a single .docx file and download the resulting .docx (same format). */
export async function translateDocxFile(
    file: File,
    payload: TranslateFilePayload,
): Promise<{ blob: Blob; filename: string; glossaryApplied: number }> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("target_lang", payload.target_lang);
    if (payload.source_lang) formData.append("source_lang", payload.source_lang);
    if (payload.workspace_id) formData.append("workspace_id", payload.workspace_id);
    if (payload.user_id) formData.append("user_id", payload.user_id);

    try {
        const response = await apiClient.post("/translate/file/docx", formData, {
            headers: { "Content-Type": "multipart/form-data" },
            responseType: "blob",
        });
        const cd: string = response.headers["content-disposition"] || "";
        // Best-effort filename parse, fallback to a safe default
        let filename = file.name.replace(/\.docx$/i, `.${payload.target_lang}.docx`);
        const match = /filename\*=UTF-8''([^;]+)/i.exec(cd) || /filename="([^"]+)"/i.exec(cd);
        if (match) {
            try { filename = decodeURIComponent(match[1]); } catch { filename = match[1]; }
        }
        const glossaryApplied = parseInt(response.headers["x-glossary-applied"] || "0", 10);
        return { blob: response.data as Blob, filename, glossaryApplied };
    } catch (error: any) {
        const message =
            error.response?.data?.detail || error.message || "DOCX translation failed";
        throw new Error(message);
    }
}

// ── Glossary ────────────────────────────────────────────────────────

export interface GlossaryEntry {
    id: number;
    workspace_id: string | null;
    user_id: string;
    source_term: string;
    target_term: string;
    target_lang: string;
    case_sensitive: boolean;
    notes: string | null;
    created_at: string | null;
    updated_at: string | null;
}

export async function listGlossary(params: {
    user_id: string;
    workspace_id?: string | null;
    target_lang?: string;
    search?: string;
}): Promise<GlossaryEntry[]> {
    const res = await apiClient.get("/translate/glossary", { params });
    return res.data;
}

export async function createGlossaryEntry(payload: {
    user_id: string;
    workspace_id?: string | null;
    source_term: string;
    target_term: string;
    target_lang?: string;
    case_sensitive?: boolean;
    notes?: string | null;
}): Promise<GlossaryEntry> {
    const res = await apiClient.post("/translate/glossary", payload);
    return res.data;
}

export async function updateGlossaryEntry(
    entryId: number,
    payload: {
        user_id: string;
        source_term?: string;
        target_term?: string;
        target_lang?: string;
        case_sensitive?: boolean;
        notes?: string | null;
    },
): Promise<GlossaryEntry> {
    const res = await apiClient.put(`/translate/glossary/${entryId}`, payload);
    return res.data;
}

export async function deleteGlossaryEntry(entryId: number, userId: string): Promise<void> {
    await apiClient.delete(`/translate/glossary/${entryId}`, {
        params: { user_id: userId },
    });
}

// ── Translation history ─────────────────────────────────────────────

export interface HistoryItem {
    id: number;
    user_id: string;
    workspace_id: string | null;
    source_lang: string | null;
    target_lang: string;
    source_chars: number;
    target_chars: number;
    chunk_count: number;
    glossary_applied: number;
    file_name: string | null;
    file_kind: string | null;
    source_preview: string | null;
    target_preview: string | null;
    created_at: string | null;
}

export async function listTranslationHistory(params: {
    user_id: string;
    workspace_id?: string | null;
    limit?: number;
    offset?: number;
}): Promise<HistoryItem[]> {
    const res = await apiClient.get("/translate/history", { params });
    return res.data;
}

export interface HistoryDetail extends HistoryItem {
    source_text: string | null;
    target_text: string | null;
}

export async function getTranslationHistoryDetail(
    itemId: number,
    userId: string,
): Promise<HistoryDetail> {
    const res = await apiClient.get(`/translate/history/${itemId}`, {
        params: { user_id: userId },
    });
    return res.data;
}

export async function deleteTranslationHistoryItem(
    itemId: number,
    userId: string,
): Promise<void> {
    await apiClient.delete(`/translate/history/${itemId}`, {
        params: { user_id: userId },
    });
}

export async function clearTranslationHistory(
    userId: string,
    workspaceId?: string | null,
): Promise<void> {
    await apiClient.delete("/translate/history", {
        params: { user_id: userId, workspace_id: workspaceId },
    });
}
