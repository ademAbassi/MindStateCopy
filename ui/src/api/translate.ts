import {apiClient} from "./client/apiClient"; // adjust path to your axios instance

export interface TranslatePayload {
  text: string;
  target_lang: string;
  source_lang?: string;
}

export async function translateText(payload: TranslatePayload) {
  try {
    const response = await apiClient.post("/translate", payload);
    return response.data; // { translated: "..." }
  } catch (error: any) {
    const message =
      error.response?.data?.detail || error.message || "Translation failed";
    throw new Error(message);
  }
}

export interface TranslateFilePayload {
  target_lang: string;
  source_lang?: string;
}

export async function translateFiles(
  files: File[],
  payload: TranslateFilePayload
) {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  formData.append("target_lang", payload.target_lang);
  if (payload.source_lang) {
    formData.append("source_lang", payload.source_lang);
  }

  try {
    const response = await apiClient.post("/translate/file", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data; // { translated: "..." }
  } catch (error: any) {
    const message =
      error.response?.data?.detail || error.message || "File translation failed";
    throw new Error(message);
  }
}
