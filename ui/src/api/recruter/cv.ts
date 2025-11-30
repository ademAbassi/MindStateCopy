// src/api/cv.ts
import axios from "axios";
import { apiClient } from "../client/apiClient";


// -------- GET: List all CVs --------
export const getCVs = async () => {
    const res = await apiClient.get("/api/cvs/");
    return res.data;
};

// -------- GET: Single CV by ID --------
export const getCVById = async (cvId: number) => {
    const res = await apiClient.get(`/api/cvs/${cvId}`);
    return res.data;
};

// -------- POST: Find opportunities for a CV --------
export const findOpportunities = async (cvId: number) => {
    const res = await apiClient.post(`/api/cvs/${cvId}/find-opportunities`);
    return res.data;
};

// -------- POST: Upload CV + Match --------
export const uploadAndMatch = async (file: File, topN: number = 10) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("top_n", String(topN)); // Query param but must be included in form

    const res = await apiClient.post("/api/cvs/upload-and-match", formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });

    return res.data;
};

// -------- POST: Upload Multiple CVs --------
export async function uploadMultipleCVs(files: File[]) {
    const form = new FormData();
    files.forEach(f => form.append("files", f));

    const res = await apiClient.post("/api/cvs/upload-multiple", form, {
        headers: { "Content-Type": "multipart/form-data" }
    });

    return res.data;
}
