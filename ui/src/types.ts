import "keycloak-js";

declare module "keycloak-js" {
    interface KeycloakTokenParsed {
        locale?: string;
        display_name?: string;
        notifications_enabled?: boolean;
        default_workspace_id?: string;
        default_agent_id?: string;
        default_model?: string;
    }
}

export interface AgentConfig {
    id?: string;
    userId?: string | null;
    name: string;
    description: string;
    basePrompt: string;
    temperature: number;
    workspaceId?: string;
    isShared?: boolean;
    is_shared?: boolean;
    canEdit?: boolean;
    can_edit?: boolean;
    ownerName?: string | null;
    owner_name?: string | null;
    agentKey?:
    | "recruiter"
    | "qaTester"
    | "bankChat"
    | "amennetBeta"
    | "insuranceChat"
    | "smartDocs"
    | "legal"
    | "finance"
    | "govFlow"
    | "travel"
    | "scrapper"
    | "salleMarches"
    | "slides"
    | "codeBuilder"
    | "fatoora"
    | "playbook";
}

export interface AgentTeam {
    id: number;
    name: string;
    description?: string;
    user_id: string;
    userId?: string;
    workspace_id?: string;
    workspaceId?: string;
    created_at?: string;
    updated_at?: string;
    member_count?: number;
    isShared?: boolean;
    is_shared?: boolean;
    canEdit?: boolean;
    can_edit?: boolean;
    ownerName?: string | null;
    owner_name?: string | null;
}

export interface AgentTeamMember {
    id: number;
    agent_id: number;
    agent_name?: string;
    agent_description?: string;
    position_x: number;
    position_y: number;
    role?: string;
    execution_order: number;
}

export interface AgentTeamConnection {
    id: number;
    from_member_id: number;
    to_member_id: number;
}

export interface AgentTeamFull extends AgentTeam {
    members: AgentTeamMember[];
    connections: AgentTeamConnection[];
}

export interface User {
    id?: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    job_title?: string;
    prompt?: string;
    selected_agent?: string;
    status?: string;
    last_connection?: string;
    role?: string;
    password?: string;
    locale?: string;
    default_workspace_id?: string;
    profile_image_url?: string;
    created_at?: string;
    costs_limit?: number;
    costs?: number;
    plan?: string;
    client_id?: string | null;
    client_name?: string | null;
}

export interface Client {
    id: string;
    name: string;
}

export interface Workspace {
    id: string;
    name: string;
    description?: string;
    client_id?: string;
    icon?: string;
    members?: number;
    documents?: number;
    tasks?: number;
    agents?: number;
}

export interface Profile {
    user_id: string;
    display_name?: string;
    locale?: string;
    notifications_enabled?: boolean;
    default_workspace_id?: string;
    default_agent_id?: string;
    default_model?: string;
    prefer_original_language?: boolean;
}

export type AvailableModel = string;

export interface LLM {
    id: string;
    name: string;
    provider?: string;
    description?: string;
}

export type Scope = "user" | "workspace" | "global";

export interface DefaultModelPayload {
    scope: Scope;
    scope_id: string;
    model: AvailableModel;
}

export interface DefaultModelResponse {
    model: AvailableModel;
    scope: Scope;
    scope_id: string;
}

export interface Client {
    id: string;
    name: string;
    prompt: string; // HEX color
    selected_workspace_id?: string | null;

    // Optional extra fields if you want stats like workspace
    projects?: number;
    users?: number;
    agents?: number;
    admins?: number;

    // Branding (white-label)
    display_name?: string | null;
    logo_url?: string | null;       // sidebar open
    icon_url?: string | null;       // sidebar collapsed
    logo_scale?: number | null;
    logo_offset_x?: number | null;
    logo_offset_y?: number | null;
    icon_scale?: number | null;
    icon_offset_x?: number | null;
    icon_offset_y?: number | null;
    primary_color?: string | null;
    accent_color?: string | null;
    gradient_from?: string | null;
    gradient_to?: string | null;
}

export interface Branding {
    client_id?: string | null;
    display_name?: string | null;
    logo_url?: string | null;
    icon_url?: string | null;
    logo_scale?: number | null;
    logo_offset_x?: number | null;
    logo_offset_y?: number | null;
    icon_scale?: number | null;
    icon_offset_x?: number | null;
    icon_offset_y?: number | null;
    primary_color?: string | null;
    accent_color?: string | null;
    gradient_from?: string | null;
    gradient_to?: string | null;
}
