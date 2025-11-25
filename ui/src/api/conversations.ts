import axios from "axios";

const conversations = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/conversations`,
});

export async function listConversations(
    clientId: string,
    workspaceId?: string,
    limit: number = 20
) {
    const params = { client_id: clientId, workspace_id: workspaceId, limit };

    const response = await conversations.get("", { params });
    return response.data;
}

export async function getConversationMessages(conversationId: string) {
    const response = await conversations.get(`/${conversationId}/messages`);
    return response.data;
}
