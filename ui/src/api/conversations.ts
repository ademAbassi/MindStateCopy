export async function listConversations(
    clientId: string,
    workspaceId?: string,
    limit: number = 20
) {
    const baseUrl = import.meta.env.VITE_AI_URL;
    const params = new URLSearchParams({
        client_id: clientId,
        limit: limit.toString(),
    });

    if (workspaceId) {
        params.append("workspace_id", workspaceId);
    }

    const response = await fetch(`${baseUrl}/conversations?${params.toString()}`, {
        method: "GET",
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch conversations: ${response.statusText}`);
    }

    return await response.json();
}
