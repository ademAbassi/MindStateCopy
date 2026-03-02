import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import "./conversations.css";
import { deleteConversation, listConversations } from "../../api/conversations";
import { getDefaultWorkspace, getWorkspace } from "../../api/workspaces";
import ChatInterface from "../Conversation/ChatInterface";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { ChevronDown, ChevronRight, ChevronsLeft, Plus, Search, Menu } from "lucide-react";
import DeleteConversationModal from "./DeleteConversationModal";
import AgentInlineForm from "./AgentInlineForm";

interface Conversation {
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

interface Workspace {
    id: string;
    name: string;
    description?: string;
}

const translations = {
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

// Conversation Item Component
const ConversationItem: React.FC<{
    conv: Conversation;
    isActive: boolean;
    onSelect: () => void;
    onDelete: () => void;
    locale: string;
    untitledLabel: string;
}> = ({ conv, isActive, onSelect, onDelete, locale, untitledLabel }) => {
    const time = new Date(conv.updated_at || conv.created_at).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit'
    });

    return (
        <div
            style={{
                alignSelf: 'stretch',
                display: 'flex',
                justifyContent: 'flex-start',
                alignItems: 'center',
                gap: 12,
                paddingTop: 12,
                paddingBottom: 12,
                cursor: 'pointer',
                background: isActive ? '#F5EDFF' : 'transparent',
                borderRadius: 12,
            }}
            onClick={onSelect}
        >
            <div className="conversation-history__item-content">
                {isActive && <div className="conversation-history__item-indicator" />}
                <div className="conversation-history__item-title">{conv.title || untitledLabel}</div>
            </div>

            <button
                type="button"
                className="conversation-history__item-menu-btn"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                }}
            >
                <div className="conversation-history__item-menu-dot" />
                <div className="conversation-history__item-menu-dot" />
                <div className="conversation-history__item-menu-dot" />
            </button>
        </div>

    );
};

// Group conversations by time periods
const groupConversationsByDate = (conversations: Conversation[]) => {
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
        today: [],
        yesterday: [],
        thisWeek: [],
        lastWeek: [],
        thisMonth: [],
        lastMonth: [],
        older: []
    };

    conversations.forEach(conv => {
        const convDate = new Date(conv.updated_at || conv.created_at);
        const convDateOnly = new Date(convDate.getFullYear(), convDate.getMonth(), convDate.getDate());

        if (convDateOnly.getTime() === today.getTime()) {
            groups.today.push(conv);
        } else if (convDateOnly.getTime() === yesterday.getTime()) {
            groups.yesterday.push(conv);
        } else if (convDate >= thisWeekStart && convDate < today) {
            groups.thisWeek.push(conv);
        } else if (convDate >= lastWeekStart && convDate < thisWeekStart) {
            groups.lastWeek.push(conv);
        } else if (convDate >= thisMonthStart && convDate < thisWeekStart) {
            groups.thisMonth.push(conv);
        } else if (convDate >= lastMonthStart && convDate < thisMonthStart) {
            groups.lastMonth.push(conv);
        } else {
            groups.older.push(conv);
        }
    });

    // Remove empty groups
    return Object.entries(groups).filter(([_, convs]) => convs.length > 0);
};

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const { conversationId: urlConversationId } = useParams<{ conversationId?: string }>();
    const { agentId, workspaceId, prompt, modelId, webSearch, codeIntegrator, workspaceFiles, conversationId: stateConversationId, uploadedFile, enableGithubMcp, enableOutlookMcp, enableTeamsMcp, enableSharePointMcp, gitHubRepoUrl } = (location.state as any) || {};
    // Prefer state-based conversationId (internal nav), fall back to URL param (shared link)
    const conversationId = stateConversationId || urlConversationId || null;
    const { userId, isAuthenticated } = useKeycloakUser();
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const [showAgentModal, setShowAgentModal] = useState(false);
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(conversationId || null);
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
        agentId ? String(agentId) : null
    );

    const [defaultWorkspace, setDefaultWorkspace] = useState<Workspace | null>(null);
    const [loadingWorkspace, setLoadingWorkspace] = useState(false);
    const [workspaceError, setWorkspaceError] = useState<string | null>(null);

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loadingConversations, setLoadingConversations] = useState(false);
    const [conversationError, setConversationError] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [chatKey, setChatKey] = useState<number>(0);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [conversationToDelete, setConversationToDelete] = useState<string | null>(null);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

    // Track which groups are expanded
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["today"]));
    const t = useMemo(
        () => translations[currentLanguage as keyof typeof translations] || translations.Français,
        [currentLanguage]
    );
    const locale = localeMap[currentLanguage] || "fr-FR";

    const toggleGroup = (groupName: string) => {
        setExpandedGroups(prev => {
            const newSet = new Set(prev);
            if (newSet.has(groupName)) {
                newSet.delete(groupName);
            } else {
                newSet.add(groupName);
            }
            return newSet;
        });
    };
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 1024px)');

        const handler = (e: MediaQueryListEvent | MediaQueryList) => {
            // If the screen is small, auto-collapse to avoid overlaying the chat
            setIsSidebarCollapsed(e.matches);
        };

        // initial
        handler(mq);

        // attach listener (cross-browser)
        if ('addEventListener' in mq) {
            mq.addEventListener('change', handler);
        } else {
            // fallback for older browsers
            (mq as any).addListener(handler);
        }

        return () => {
            if ('removeEventListener' in mq) {
                mq.removeEventListener('change', handler);
            } else {
                (mq as any).removeListener(handler);
            }
        };
    }, []);

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener("storage", handleStorageChange);

        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    const openDeleteModal = (id: string) => {
        setConversationToDelete(id);
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!conversationToDelete || !userId) return;

        try {
            await deleteConversation(conversationToDelete, userId);

            setConversations(prev =>
                prev.filter(c => c.id !== conversationToDelete)
            );

            if (selectedConversationId === conversationToDelete) {
                setSelectedConversationId(null);
                setChatKey(prev => prev + 1);
            }
        } catch (err) {
            alert(t.deleteError);
        } finally {
            setShowDeleteModal(false);
            setConversationToDelete(null);
        }
    };

    const fetchDefaultWorkspace = useCallback(async () => {
        if (workspaceId) {
            setLoadingWorkspace(true);

            try {
                const data = await getWorkspace(workspaceId);
                setDefaultWorkspace(data);
            } catch (err: any) {
                const message = err?.message || t.workspaceSelectedError;
                setWorkspaceError(message);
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
            const message = err?.message || t.workspaceDefaultError;
            setWorkspaceError(message);
        } finally {
            setLoadingWorkspace(false);
        }
    }, [userId, workspaceId, t]);

    const fetchConversations = useCallback(async () => {
        if (!userId || !defaultWorkspace) {
            // Only clear conversations on initial mount, not during stale-callback calls
            return;
        }

        setLoadingConversations(true);
        setConversationError(null);
        const limit = 100;

        try {
            const data = await listConversations(userId, limit, defaultWorkspace.id);

            if (data && Array.isArray(data.conversations)) {
                // Sort by updated_at descending
                const sorted = data.conversations.sort((a: { updated_at: any; created_at: any; }, b: {
                    updated_at: any;
                    created_at: any;
                }) => {
                    const dateA = new Date(a.updated_at || a.created_at).getTime();
                    const dateB = new Date(b.updated_at || b.created_at).getTime();
                    return dateB - dateA;
                });
                setConversations(sorted);
            } else {
                setConversations([]);
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : t.conversationsLoadError;
            setConversationError(message);
        } finally {
            setLoadingConversations(false);
        }
    }, [userId, defaultWorkspace, t]);

    useEffect(() => {
        fetchDefaultWorkspace();
        window.scrollTo({ top: 0, behavior: "auto" });
    }, [fetchDefaultWorkspace]);

    useEffect(() => {
        if (defaultWorkspace) {
            fetchConversations();
        }
    }, [defaultWorkspace, fetchConversations]);

    const handleNewConversation = () => {
        setSelectedConversationId(null);
        setSelectedAgentId(agentId ? String(agentId) : null);
        setChatKey(prev => prev + 1);
    };

    // Filter conversations by search query
    const filteredConversations = useMemo(() => {
        if (!searchQuery.trim()) return conversations;

        const query = searchQuery.toLowerCase();
        return conversations.filter(conv =>
            conv.title.toLowerCase().includes(query)
        );
    }, [conversations, searchQuery]);

    // Group filtered conversations
    const groupedConversations = useMemo(() => {
        return groupConversationsByDate(filteredConversations);
    }, [filteredConversations]);

    return (
        <div>
            <div className="conversation-history">
                {/* Sidebar */}
                <aside className={`conversation-history__sidebar ${isSidebarCollapsed ? 'conversation-history__sidebar--collapsed' : ''}`}>
                    {!isSidebarCollapsed ? (
                        <>
                            {/* Header */}
                            <div className="conversation-history__sidebar-header">
                                <h2 className="conversation-history__sidebar-title">{t.historyTitle}</h2>
                                <button
                                    type="button"
                                    className="conversation-history__sidebar-collapse-btn"
                                    onClick={() => setIsSidebarCollapsed(true)}
                                    title={t.collapseTitle}
                                >
                                    <ChevronsLeft size={20} />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="conversation-history__sidebar-content">
                                {/* Search */}
                                <div className="conversation-history__search-box">
                                    <Search className="conversation-history__search-icon" size={20} color="#595959" />
                                    <input
                                        type="text"
                                        placeholder={t.searchPlaceholder}
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="conversation-history__search-input"
                                    />
                                </div>

                                {/* New Conversation Button */}
                                <button
                                    type="button"
                                    className="conversation-history__new-conversation-btn"
                                    onClick={handleNewConversation}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "8px",
                                        width: "100%",
                                        padding: "12px 16px",
                                        backgroundColor: "#7A1ECB",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "12px",
                                        fontSize: "14px",
                                        fontWeight: "500",
                                        cursor: "pointer",
                                        transition: "background-color 0.2s ease",
                                        marginBottom: "16px"
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#6A1AB5"}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "#7A1ECB"}
                                >
                                    <Plus size={20} strokeWidth={2.5} color="white" />
                                    <span>{t.newConversation}</span>
                                </button>
                                {/* Loading/Error States */}
                                {loadingWorkspace && <p className="conversation-history__status-text">{t.loading}</p>}
                                {workspaceError && <p className="conversation-history__error-text">❌ {workspaceError}</p>}

                                {/* Conversations List */}
                                {defaultWorkspace && (
                                    <div className="conversation-history__scroll">
                                        {loadingConversations &&
                                            <p className="conversation-history__status-text">{t.loadingConversations}</p>}
                                        {conversationError && <p className="conversation-history__error-text">❌ {conversationError}</p>}

                                        {!loadingConversations && !conversationError && filteredConversations.length === 0 && (
                                            <p className="conversation-history__empty-text">
                                                {searchQuery ? t.noConversationsSearch : t.noConversationsWorkspace}
                                            </p>
                                        )}

                                        {/* Grouped Conversations */}
                                        <div className="conversation-history__groups">
                                            {groupedConversations.map(([groupName, groupConvs]) => {
                                                const groupTitle = t.groups[groupName as keyof typeof t.groups];
                                                const isExpanded = expandedGroups.has(groupName);

                                                return (
                                                    <div key={groupName} className="conversation-history__group">
                                                        <div
                                                            className="conversation-history__group-header"
                                                            onClick={() => toggleGroup(groupName)}
                                                        >
                                                            <span className="conversation-history__group-title">{groupTitle}</span>
                                                            <button type="button" className="conversation-history__group-toggle">
                                                                {isExpanded ? (
                                                                    <ChevronDown size={18} />
                                                                ) : (
                                                                    <ChevronRight size={18} />
                                                                )}
                                                            </button>
                                                        </div>
                                                        {isExpanded && (
                                                            <div className="conversation-history__group-items">
                                                                {groupConvs.map(conv => (
                                                                    <ConversationItem
                                                                        key={conv.id}
                                                                        conv={conv}
                                                                        isActive={selectedConversationId === conv.id}
                                                                        locale={locale}
                                                                        untitledLabel={t.untitledConversation}
                                                                        onSelect={() => {
                                                                            setSelectedConversationId(conv.id);
                                                                            setSelectedAgentId(conv.agent_id ? String(conv.agent_id) : null);
                                                                            setChatKey(prev => prev + 1);
                                                                            setIsSidebarCollapsed(true); // Add this line
                                                                        }}
                                                                        onDelete={() => openDeleteModal(conv.id)}
                                                                    />
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="conversation-history__sidebar-collapsed">
                            <button
                                type="button"
                                className="conversation-history__sidebar-expand-btn"
                                onClick={() => setIsSidebarCollapsed(false)}
                                title={t.expandTitle}
                            >
                                <ChevronsLeft size={20} style={{ transform: 'rotate(180deg)' }} />
                            </button>
                        </div>
                    )}
                </aside>

                {/* Chat Interface */}
                <main className="conversation-history__chat-area">
                    <ChatInterface
                        key={chatKey}
                        agentId={selectedAgentId || agentId || null}
                        conversationId={selectedConversationId}
                        initialPrompt={selectedConversationId ? "" : (prompt || "")}
                        initialModelId={modelId}
                        initialWebSearch={webSearch ?? false}
                        initialCodeIntegrator={codeIntegrator ?? false}
                        initialWorkspaceFiles={workspaceFiles ?? false}
                        initialFile={uploadedFile || null}
                        workspaceId={defaultWorkspace?.id || workspaceId}
                        onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        workspaceNameFromParent={defaultWorkspace?.name}
                        initialGithubMcp={enableGithubMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_github_mcp ?? false}
                        initialOutlookMcp={enableOutlookMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_outlook_mcp ?? false}
                        initialTeamsMcp={enableTeamsMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_teams_mcp ?? false}
                        initialSharePointMcp={enableSharePointMcp ?? conversations.find(c => c.id === selectedConversationId)?.enable_sharepoint_mcp ?? false}
                        initialGithubRepoUrl={gitHubRepoUrl ?? conversations.find(c => c.id === selectedConversationId)?.github_repo_url}
                        onConversationCreated={newId => {
                            setSelectedConversationId(newId);
                            // Optimistically add the new conversation to the sidebar
                            setConversations(prev => {
                                if (prev.some(c => c.id === newId)) return prev;
                                return [{
                                    id: newId,
                                    title: prompt || "New conversation",
                                    created_at: new Date().toISOString(),
                                    updated_at: new Date().toISOString(),
                                } as Conversation, ...prev];
                            });
                            // Refresh in background to get real data from server
                            fetchConversations();
                        }}
                        onConversationDeleted={() => {
                            fetchConversations();
                        }}
                    />
                </main>
            </div>

            {showAgentModal && (
                <div className="agent-modal-overlay">
                    <div className="agent-modal-box">
                        <button className="close-btn" onClick={() => setShowAgentModal(false)}>
                            ×
                        </button>
                        <AgentInlineForm
                            onCreated={id => {
                                setShowAgentModal(false);
                                setChatKey(Date.now());
                            }}
                        />
                    </div>
                </div>
            )}

            <DeleteConversationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={confirmDelete}
            />
        </div>
    );
};

export default ConversationsInterface;
