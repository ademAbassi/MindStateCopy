import axios from "axios";

const conversations = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/conversations`,
});

export async function listConversations(
    clientId: string,
    userId: string,
    limit: number = 20,
    workspaceId?: string,
    
) {
    const params = { client_id: clientId, user_id: userId,workspace_id: workspaceId, limit };

    const response = await conversations.get("", { params });
    return response.data;
}

export async function getConversationMessages(conversationId: string) {
    const response = await conversations.get(`/${conversationId}/messages`);
    return response.data;
}

export async function deleteConversation(conversationId: string) {
    const response = await conversations.delete(`/${conversationId}`);
    return response.data;
}