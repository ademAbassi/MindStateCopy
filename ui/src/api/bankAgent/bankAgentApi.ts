// src/api/bankAgentApi.ts
import { apiClient } from "../client/apiClient";

/* ============================================
   BANK AGENT – SESSION
   ============================================ */

// Initialize a new session
export const initializeBankSession = async () => {
    const res = await apiClient.post("/api/bank-agent/initialize");
    return res.data;
};

// Send message (and optional file) to the agent
export const talkToBankAgent = async (
    sessionId: string,
    userInput: string,
    file?: File | null
) => {
    const form = new FormData();
    form.append("user_input", userInput);

    if (file) form.append("file", file);

    try {
        const response = await apiClient.post(
            `/api/bank-agent/talk/${sessionId}`,
            form,
            {
                responseType: "blob",   // 🔥 IMPORTANT
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }
        );

        const contentType = response.headers["content-type"];

        // 🔥 Case 1: RESPONSE IS A FILE
        if (
            contentType &&
            contentType.includes(
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            )
        ) {
            const assistantMessage = response.headers["x-agent-response"] || "";

            return {
                file: response.data,          // Blob
                filename: "edited_document.docx",
                response: assistantMessage,   // header from backend
                file_received: true,
            };
        }

        // 🔥 Case 2: RESPONSE IS JSON  
        // We convert the blob → text → json manually
        const text = await response.data.text();
        const json = JSON.parse(text);

        return json;

    } catch (err: any) {
        console.error("❌ Error talking to bank agent:", err);
        throw new Error(
            err?.response?.data?.detail || "Failed to send message to bank agent"
        );
    }
};

// Get chat history
export const getBankAgentHistory = async (sessionId: string) => {
    const res = await apiClient.get(`/api/bank-agent/history/${sessionId}`);
    return res.data;
};

// Delete chat history
export const deleteBankAgentHistory = async (sessionId: string) => {
    const res = await apiClient.delete(`/api/bank-agent/history/${sessionId}`);
    return res.data;
};
