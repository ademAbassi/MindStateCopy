// src/api/bankAgentRagApi.ts
import { apiClient } from "../client/apiClient";

/* ============================================
   BANK AGENT – RAG ADMIN
   ============================================ */

// List all RAG documents
export const listRagDocuments = async () => {
    const res = await apiClient.get("/api/bank-agent/rag/docs");
    return res.data;
};

// Upload a PDF document to RAG
export const uploadRagDocument = async (file: File) => {
    if (!file || file.type !== "application/pdf") {
        throw new Error("Only PDF files are allowed.");
    }

    const form = new FormData();
    form.append("file", file);

    try {
        const response = await apiClient.post(
            "/api/bank-agent/rag/docs",
            form,
            {
                headers: {
                    "Content-Type": "multipart/form-data",
                }
            }
        );
        return response.data;
    } catch (err: any) {
        console.error("❌ Error uploading RAG document:", err);
        throw new Error(
            err?.response?.data?.detail || "Failed to upload RAG document"
        );
    }
};

// Delete a RAG document
export const deleteRagDocument = async (filename: string) => {
    const res = await apiClient.delete(`/api/bank-agent/rag/docs/${filename}`);
    return res.data;
};
