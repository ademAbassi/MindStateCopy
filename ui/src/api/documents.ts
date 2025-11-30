import axios from "axios";

import { apiClient } from "./client/apiClient";

export async function uploadToMinio(clientId: string, file: File) {
    const formData = new FormData();
    formData.append("client_id", clientId);
    formData.append("file", file);

    try {
        const response = await apiClient.post("/documents/upload", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });

        return response.data;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Upload failed";
        throw new Error(message);
    }
}

export async function uploadToMinioWithEmbeddings(clientId: string, file: File) {
    const formData = new FormData();
    formData.append("client_id", clientId);
    formData.append("file", file);

    try {
        const response = await apiClient.post("/documents/upload-embed", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });

        return response.data;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Upload and Embed failed";
        throw new Error(message);
    }
}
