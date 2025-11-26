import axios from "axios";

const conversations = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/conversations`,
});

export async function listConversations(
    userId: string,
    limit: number = 20,
    workspaceId?: string,
    
) {
    const params = { user_id: userId,workspace_id: workspaceId, limit };

    const response = await conversations.get("", { params });
    return response.data;
}

export async function getConversationMessages(conversationId: string, userId: string) {
    const response = await conversations.get(`/${conversationId}/messages`, {
        params: { user_id: userId },
    });
    return response.data;
}

export async function deleteConversation(conversationId: string, userId: string) {
    const response = await conversations.delete(`/${conversationId}`, {
        params: { user_id: userId },
    });
    return response.data;
}