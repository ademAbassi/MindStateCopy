import axios from "axios";
import { apiClient } from "./apiClient";

export interface TranslatePayload {
    text: string;
    target_lang: string;
    source_lang?: string;
}

export async function translateText(payload: TranslatePayload) {
    try {
        const response = await apiClient.post("/translate", payload);
        return response.data; // expected shape: { translated: "..." }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Translation failed";
        throw new Error(message);
    }
}
