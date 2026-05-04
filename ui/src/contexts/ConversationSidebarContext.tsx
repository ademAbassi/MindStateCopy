import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { deleteConversation, listConversations } from "../api/conversations";
import { getDefaultWorkspace, getWorkspace } from "../api/workspaces";
import { useKeycloakUser } from "../auth/KeycloakProvider";

/* ── Types ── */
export interface Conversation {
    id: string;
    title: string;
    created_at: string;
    agent_id?: string;
    last_message?: string;
    updated_at?: string;
    enable_workspace_files?: boolean;
    enable_github_mcp?: boolean;
    enable_outlook_mcp?: boolean;
    enable_teams_mcp?: boolean;
    enable_sharepoint_mcp?: boolean;
    github_repo_url?: string | null;
}

export interface Workspace {
    id: string;
    name: string;
    description?: string;
}

/* ── Translations ── */
export const conversationTranslations = {
    Français: {
        historyTitle: "Historique",
        collapseTitle: "Réduire",
        expandTitle: "Développer",
        searchPlaceholder: "Rechercher une conversation...",
        newConversation: "Nouvelle conversation",
        loading: "Chargement...",
        loadingConversations: "Chargement des conversations...",
        noConversationsSearch: "Aucune conversation trouvée.",
        noConversationsWorkspace: "Aucune conversation pour cet espace.",
        untitledConversation: "Conversation sans titre",
        deleteError: "Erreur lors de la suppression.",
        workspaceSelectedError: "Impossible de charger l'espace de travail sélectionné.",
        workspaceDefaultError: "Impossible de charger l'espace de travail par défaut.",
        conversationsLoadError: "Impossible de charger les conversations.",
        groups: {
            today: "Aujourd'hui",
            yesterday: "Hier",
            thisWeek: "Cette semaine",
            lastWeek: "Semaine dernière",
            thisMonth: "Ce mois-ci",
            lastMonth: "Mois dernier",
            older: "Plus ancien",
        },
    },
    English: {
        historyTitle: "History",
        collapseTitle: "Collapse",
        expandTitle: "Expand",
        searchPlaceholder: "Search a conversation...",
        newConversation: "New conversation",
        loading: "Loading...",
        loadingConversations: "Loading conversations...",
        noConversationsSearch: "No conversations found.",
        noConversationsWorkspace: "No conversations for this workspace.",
        untitledConversation: "Untitled conversation",
        deleteError: "Error while deleting.",
        workspaceSelectedError: "Unable to load the selected workspace.",
        workspaceDefaultError: "Unable to load the default workspace.",
        conversationsLoadError: "Unable to load conversations.",
        groups: {
            today: "Today",
            yesterday: "Yesterday",
            thisWeek: "This week",
            lastWeek: "Last week",
            thisMonth: "This month",
            lastMonth: "Last month",
            older: "Older",
        },
    },
    Espagnol: {
        historyTitle: "Historial",
        collapseTitle: "Colapsar",
        expandTitle: "Expandir",
        searchPlaceholder: "Buscar una conversación...",
        newConversation: "Nueva conversación",
        loading: "Cargando...",
        loadingConversations: "Cargando conversaciones...",
        noConversationsSearch: "No se encontraron conversaciones.",
        noConversationsWorkspace: "No hay conversaciones para este espacio.",
        untitledConversation: "Conversación sin título",
        deleteError: "Error al eliminar.",
        workspaceSelectedError: "No se pudo cargar el espacio seleccionado.",
        workspaceDefaultError: "No se pudo cargar el espacio predeterminado.",
        conversationsLoadError: "No se pudieron cargar las conversaciones.",
        groups: {
            today: "Hoy",
            yesterday: "Ayer",
            thisWeek: "Esta semana",
            lastWeek: "La semana pasada",
            thisMonth: "Este mes",
            lastMonth: "El mes pasado",
            older: "Más antiguo",
        },
    },
    Deutsch: {
        historyTitle: "Verlauf",
        collapseTitle: "Einklappen",
        expandTitle: "Ausklappen",
        searchPlaceholder: "Gespräch suchen...",
        newConversation: "Neue Unterhaltung",
        loading: "Wird geladen...",
        loadingConversations: "Unterhaltungen werden geladen...",
        noConversationsSearch: "Keine Unterhaltungen gefunden.",
        noConversationsWorkspace: "Keine Unterhaltungen für diesen Arbeitsbereich.",
        untitledConversation: "Unbenannte Unterhaltung",
        deleteError: "Fehler beim Löschen.",
        workspaceSelectedError: "Der ausgewählte Arbeitsbereich konnte nicht geladen werden.",
        workspaceDefaultError: "Der Standardarbeitsbereich konnte nicht geladen werden.",
        conversationsLoadError: "Unterhaltungen konnten nicht geladen werden.",
        groups: {
            today: "Heute",
            yesterday: "Gestern",
            thisWeek: "Diese Woche",
            lastWeek: "Letzte Woche",
            thisMonth: "Diesen Monat",
            lastMonth: "Letzten Monat",
            older: "Älter",
        },
    },
};

const localeMap: Record<string, string> = {
    Français: "fr-FR",
    English: "en-US",
    Espagnol: "es-ES",
    Deutsch: "de-DE",
};

/* ── Utilities ── */
export const groupConversationsByDate = (conversations: Conversation[]) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const thisWeekStart = new Date(today);
    thisWeekStart.setDate(today.getDate() - today.getDay());
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(thisWeekStart.getDate() - 7);
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const groups: { [key: string]: Conversation[] } = {
        today: [], yesterday: [], thisWeek: [], lastWeek: [],
        thisMonth: [], lastMonth: [], older: []
    };

    conversations.forEach(conv => {
        const convDate = new Date(conv.updated_at || conv.created_at);
        const convDateOnly = new Date(convDate.getFullYear(), convDate.getMonth(), convDate.getDate());
        if (convDateOnly.getTime() === today.getTime()) groups.today.push(conv);
        else if (convDateOnly.getTime() === yesterday.getTime()) groups.yesterday.push(conv);
        else if (convDate >= thisWeekStart && convDate < today) groups.thisWeek.push(conv);
        else if (convDate >= lastWeekStart && convDate < thisWeekStart) groups.lastWeek.push(conv);
        else if (convDate >= thisMonthStart && convDate < thisWeekStart) groups.thisMonth.push(conv);
        else if (convDate >= lastMonthStart && convDate < thisMonthStart) groups.lastMonth.push(conv);
        else groups.older.push(conv);
    });

    return Object.entries(groups).filter(([_, convs]) => convs.length > 0);
};

/* ── Context type ── */
interface ConversationSidebarContextType {
    conversations: Conversation[];
    setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
    selectedConversationId: string | null;
    setSelectedConversationId: (id: string | null) => void;
    selectedAgentId: string | null;
    setSelectedAgentId: (id: string | null) => void;
    chatKey: number;
    setChatKey: React.Dispatch<React.SetStateAction<number>>;
    searchQuery: string;
    setSearchQuery: (q: string) => void;
    loadingConversations: boolean;
    conversationError: string | null;
    defaultWorkspace: Workspace | null;
    loadingWorkspace: boolean;
    workspaceError: string | null;
    expandedGroups: Set<string>;
    toggleGroup: (name: string) => void;
    showDeleteModal: boolean;
    setShowDeleteModal: (v: boolean) => void;
    conversationToDelete: string | null;
    openDeleteModal: (id: string) => void;
    confirmDelete: () => Promise<void>;
    handleNewConversation: () => void;
    fetchConversations: () => Promise<void>;
    filteredConversations: Conversation[];
    groupedConversations: [string, Conversation[]][];
    t: typeof conversationTranslations.Français;
    locale: string;
    isConversationRoute: boolean;
    isSidebarCollapsed: boolean;
    setIsSidebarCollapsed: (v: boolean) => void;
}

const ConversationSidebarContext = createContext<ConversationSidebarContextType | null>(null);

export function useConversationSidebar() {
    const ctx = useContext(ConversationSidebarContext);
    if (!ctx) throw new Error("useConversationSidebar must be used within ConversationSidebarProvider");
    return ctx;
}

/* ── Provider ── */
export const ConversationSidebarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const location = useLocation();
    const { userId, isAuthenticated } = useKeycloakUser();
    const { agentId, workspaceId } = (location.state as any) || {};

    const isConversationRoute = location.pathname === "/convers" || location.pathname.startsWith("/chat/");

    const [currentLanguage, setCurrentLanguage] = useState(() =>
        localStorage.getItem("selectedLanguage") || "Français"
    );

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
        agentId ? String(agentId) : null
    );
    const [chatKey, setChatKey] = useState(0);
    const [searchQuery, setSearchQuery] = useState("");
    const [loadingConversations, setLoadingConversations] = useState(false);
    const [conversationError, setConversationError] = useState<string | null>(null);
    const [defaultWorkspace, setDefaultWorkspace] = useState<Workspace | null>(null);
    const [loadingWorkspace, setLoadingWorkspace] = useState(false);
    const [workspaceError, setWorkspaceError] = useState<string | null>(null);
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["today"]));
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [conversationToDelete, setConversationToDelete] = useState<string | null>(null);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);

    const t = useMemo(
        () => conversationTranslations[currentLanguage as keyof typeof conversationTranslations] || conversationTranslations.Français,
        [currentLanguage]
    );
    const locale = localeMap[currentLanguage] || "fr-FR";

    // Language sync
    useEffect(() => {
        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) setCurrentLanguage(lang);
        }, 500);
        return () => clearInterval(interval);
    }, [currentLanguage]);

    // Fetch workspace
    const fetchDefaultWorkspace = useCallback(async () => {
        if (workspaceId) {
            setLoadingWorkspace(true);
            try {
                const data = await getWorkspace(workspaceId);
                setDefaultWorkspace(data);
            } catch (err: any) {
                setWorkspaceError(err?.message || t.workspaceSelectedError);
            } finally {
                setLoadingWorkspace(false);
            }
            return;
        }
        if (!userId) return;
        setLoadingWorkspace(true);
        setWorkspaceError(null);
        try {
            const data = await getDefaultWorkspace(userId);
            setDefaultWorkspace(data);
        } catch (err: any) {
            setWorkspaceError(err?.message || t.workspaceDefaultError);
        } finally {
            setLoadingWorkspace(false);
        }
    }, [userId, workspaceId, t]);

    // Fetch conversations
    const fetchConversations = useCallback(async () => {
        if (!userId || !defaultWorkspace) return;
        setLoadingConversations(true);
        setConversationError(null);
        try {
            const data = await listConversations(userId, 100, defaultWorkspace.id);
            if (data && Array.isArray(data.conversations)) {
                const sorted = data.conversations.sort((a: any, b: any) => {
                    const dateA = new Date(a.updated_at || a.created_at).getTime();
                    const dateB = new Date(b.updated_at || b.created_at).getTime();
                    return dateB - dateA;
                });
                setConversations(sorted);
            } else {
                setConversations([]);
            }
        } catch (err) {
            setConversationError(err instanceof Error ? err.message : t.conversationsLoadError);
        } finally {
            setLoadingConversations(false);
        }
    }, [userId, defaultWorkspace, t]);

    useEffect(() => {
        if (isConversationRoute) fetchDefaultWorkspace();
    }, [isConversationRoute, fetchDefaultWorkspace]);

    useEffect(() => {
        if (defaultWorkspace && isConversationRoute) fetchConversations();
    }, [defaultWorkspace, isConversationRoute, fetchConversations]);

    // Initialize from route state
    useEffect(() => {
        const state = location.state as any;
        if (state?.conversationId) setSelectedConversationId(state.conversationId);
        if (state?.agentId) setSelectedAgentId(String(state.agentId));
    }, [location.state]);

    // URL param conversationId (shared links)
    useEffect(() => {
        const match = location.pathname.match(/^\/chat\/(.+)$/);
        if (match && !selectedConversationId) {
            setSelectedConversationId(match[1]);
        }
    }, [location.pathname]);

    const toggleGroup = (name: string) => {
        setExpandedGroups(prev => {
            const s = new Set(prev);
            s.has(name) ? s.delete(name) : s.add(name);
            return s;
        });
    };

    const openDeleteModal = (id: string) => {
        setConversationToDelete(id);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!conversationToDelete || !userId) return;
        try {
            await deleteConversation(conversationToDelete, userId);
            setConversations(prev => prev.filter(c => c.id !== conversationToDelete));
            if (selectedConversationId === conversationToDelete) {
                setSelectedConversationId(null);
                setChatKey(prev => prev + 1);
            }
        } catch {
            alert(t.deleteError);
        } finally {
            setShowDeleteModal(false);
            setConversationToDelete(null);
        }
    };

    const handleNewConversation = () => {
        setSelectedConversationId(null);
        setSelectedAgentId(agentId ? String(agentId) : null);
        setChatKey(prev => prev + 1);
    };

    const filteredConversations = useMemo(() => {
        if (!searchQuery.trim()) return conversations;
        const q = searchQuery.toLowerCase();
        return conversations.filter(c => c.title.toLowerCase().includes(q));
    }, [conversations, searchQuery]);

    const groupedConversations = useMemo(
        () => groupConversationsByDate(filteredConversations),
        [filteredConversations]
    );

    const value = useMemo<ConversationSidebarContextType>(() => ({
        conversations, setConversations,
        selectedConversationId, setSelectedConversationId,
        selectedAgentId, setSelectedAgentId,
        chatKey, setChatKey,
        searchQuery, setSearchQuery,
        loadingConversations, conversationError,
        defaultWorkspace, loadingWorkspace, workspaceError,
        expandedGroups, toggleGroup,
        showDeleteModal, setShowDeleteModal,
        conversationToDelete, openDeleteModal, confirmDelete,
        handleNewConversation, fetchConversations,
        filtered        isConversationRoute,
        isSidebarCollapsed,
        setIsSidebarCollapsed,
    }), [
        conversations,
        selectedConversationId,
        selectedAgentId,
        chatKey,
        searchQuery,
        loadingConversations,
        conversationError,
        defaultWorkspace,
        loadingWorkspace,
        workspaceError,
        expandedGroups,
        showDeleteModal,
        conversationToDelete,
        filteredConversations,
        groupedConversations,
        t,
        locale,
        isConversationRoute,
        isSidebarCollapsed,
    ]);ersationSidebarContext.Provider value={value}>
            {children}
        </ConversationSidebarContext.Provider>
    );
};
