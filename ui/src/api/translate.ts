import axios from "axios";

const translator = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/translate`,
});

export interface TranslatePayload {
    text: string;
    target_lang: string;
    source_lang?: string;
}

export async function translateText(payload: TranslatePayload) {
    try {
        const response = await translator.post("", payload);
        return response.data; // expected shape: { translated: "..." }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Translation failed";
        throw new Error(message);
    }
}

