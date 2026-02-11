// src/api/jobDescription.ts
import axios from "axios";
import { apiClient } from "../client/apiClient";
// Base URL must match FastAPI router prefix: /api/job-descriptions


// -------- GET: List all Job Descriptions --------
export const getJobDescriptions = async () => {
    const res = await apiClient.get("/api/job-descriptions");
    return res.data;
};

// -------- GET: Job Description by ID --------
export const getJobDescriptionById = async (jdId: number) => {
    const res = await apiClient.get(`/api/job-descriptions/${jdId}`);
    return res.data;
};

// -------- POST: Matching — Find profiles for an existing JD --------
export const findProfilesForJD = async (jdId: number) => {
    const res = await apiClient.post(`/api/job-descriptions/${jdId}/find-profiles`);
    return res.data;
};

// -------- POST: Upload JD + Match --------
export const uploadJDAndMatch = async (file: File, topN: number = 10) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("top_n", String(topN));

    const res = await apiClient.post("/api/job-descriptions/upload-and-match", formData, {
        headers: {
            "Content-Type": "multipart/form-data"
        }
    });

    return res.data;
};

// -------- POST: Create JD from text + Match --------
export const createJDFromTextAndMatch = async (rawText: string, topN: number = 10) => {
    const res = await apiClient.post(
        `/api/job-descriptions/create-and-match?top_n=${topN}`,
        { raw_text: rawText },
        {
            headers: {
                'Content-Type': 'application/json',
            },
        });
    return res.data;
};

// ========== Phase 4: CRUD Operations ==========

// -------- POST: Upload JD (Without Matching) --------
export const uploadJobDescription = async (file: File, normalize: boolean = true) => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await apiClient.post(`/api/job-descriptions?normalize=${normalize}`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });

    return res.data;
};

// -------- POST: Create JD from Text (Without Matching) --------
export const createJobDescription = async (rawText: string, normalize: boolean = true) => {
    const res = await apiClient.post(
        `/api/job-descriptions/create?normalize=${normalize}`,
        { raw_text: rawText },
        {
            headers: {
                'Content-Type': 'application/json',
            },
        }
    );

    return res.data;
};

// -------- DELETE: Delete Job Description --------
export const deleteJobDescription = async (jdId: number) => {
    const res = await apiClient.delete(`/api/job-descriptions/${jdId}`);
    return res.data;
};

export const bulkDeleteJobDescriptions = async (jdIds: number[]) => {
    const res = await apiClient.request({
        url: "/api/job-descriptions/bulk",
        method: "DELETE",
        data: { jd_ids: jdIds },
    });

    return res.data;
};

export const downloadJobDescription = async (jdId: number, displayName?: string) => {
    const qs = displayName ? `?filename=${encodeURIComponent(displayName)}` : "";

    const res = await apiClient.get(`/api/job-descriptions/${jdId}/download${qs}`, {
        responseType: "blob",
    });

    const contentDisposition = res.headers?.["content-disposition"] || res.headers?.["Content-Disposition"];
    let filename = displayName || `job_description_${jdId}`;

    if (contentDisposition) {
        const match = /filename\*=UTF-8''([^;]+)|filename="([^"]+)"/i.exec(contentDisposition);
        const extracted = match?.[1] || match?.[2];
        if (extracted) filename = decodeURIComponent(extracted);
    }

    const blob = new Blob([res.data], { type: res.data?.type || "application/octet-stream" });
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();

    link.remove();
    window.URL.revokeObjectURL(url);

    return { ok: true, filename };
};



