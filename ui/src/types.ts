export interface AgentConfig {
    id?: string;
    name: string;
    description: string;
    basePrompt: string;
    temperature: number;
    clientId: string;
    workspaceId: string;
}

export interface User {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
}

export interface Client {
    id: string;
    name: string;
}

export interface Workspace {
    id: string;
    name: string;
    description?: string;
    icon?: string;
    members?: number;
    documents?: number;
    tasks?: number;
    agents?: number;
}
