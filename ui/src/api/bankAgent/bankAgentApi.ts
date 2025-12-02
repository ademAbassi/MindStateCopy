// src/api/bankAgentApi.ts
import { apiClient } from "../client/apiClient";

/* ============================================
   BANK AGENT – SESSION
   ============================================ */

// Initialize a new session
export const initializeBankSession = async () => {
    const res = await apiClient.post("/bank-agent/initialize");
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

    if (file) {
        form.append("file", file);
    }

    try {
        const response = await apiClient.post(
            `/bank-agent/talk/${sessionId}`,
            form,
            {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }
        );
        return response.data;
    } catch (err: any) {
        console.error("❌ Error talking to bank agent:", err);
        throw new Error(
            err?.response?.data?.detail || "Failed to send message to bank agent"
        );
    }
};

// Get chat history
export const getBankAgentHistory = async (sessionId: string) => {
    const res = await apiClient.get(`/bank-agent/history/${sessionId}`);
    return res.data;
};

// Delete chat history
export const deleteBankAgentHistory = async (sessionId: string) => {
    const res = await apiClient.delete(`/bank-agent/history/${sessionId}`);
    return res.data;
};
