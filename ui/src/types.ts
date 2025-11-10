export interface AgentConfig {
    id?: string;
    name: string;
    description: string;
    basePrompt: string;
    temperature: number;
    clientId: string;
    workspaceId: string;
}
