import React, {useCallback, useEffect, useMemo, useState} from "react";
import {useLocation} from "react-router-dom";
import "./conversations.css";
import {deleteConversation, listConversations} from "../../api/conversations";
import {getDefaultWorkspace, getWorkspace} from "../../api/workspaces";
import ChatInterface from "../Conversation/ChatInterface";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import {ChevronDown, ChevronRight, ChevronsLeft, Plus, Search ,Menu } from "lucide-react";
import DeleteConversationModal from "./DeleteConversationModal";
import AgentInlineForm from "./AgentInlineForm";

interface Conversation {
    id: string;
    title: string;
    created_at: string;
    agent_id?: string;
    last_message?: string;
    updated_at?: string;
}

interface Workspace {
    id: string;
    name: string;
    description?: string;
}

// Conversation Item Component
const ConversationItem: React.FC<{
    conv: Conversation;
    isActive: boolean;
    onSelect: () => void;
    onDelete: () => void;
}> = ({conv, isActive, onSelect, onDelete}) => {
    const time = new Date(conv.updated_at || conv.created_at).toLocaleTimeString('fr-FR', {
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
            <div className="conversation-item-content">
                {isActive && <div className="conversation-indicator"/>}
                <div className="conversation-title-text">{conv.title || "Conversation sans titre"}</div>
            </div>

            <button
                type="button"
                className="conversation-menu-button"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                }}
            >
                <div className="menu-dot"/>
                <div className="menu-dot"/>
                <div className="menu-dot"/>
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
        "Aujourd'hui": [],
        "Hier": [],
        "Cette semaine": [],
        "Semaine dernière": [],
        "Ce mois-ci": [],
        "Mois dernier": [],
        "Plus ancien": []
    };

    conversations.forEach(conv => {
        const convDate = new Date(conv.updated_at || conv.created_at);
        const convDateOnly = new Date(convDate.getFullYear(), convDate.getMonth(), convDate.getDate());

        if (convDateOnly.getTime() === today.getTime()) {
            groups["Aujourd'hui"].push(conv);
        } else if (convDateOnly.getTime() === yesterday.getTime()) {
            groups["Hier"].push(conv);
        } else if (convDate >= thisWeekStart && convDate < today) {
            groups["Cette semaine"].push(conv);
        } else if (convDate >= lastWeekStart && convDate < thisWeekStart) {
            groups["Semaine dernière"].push(conv);
        } else if (convDate >= thisMonthStart && convDate < thisWeekStart) {
            groups["Ce mois-ci"].push(conv);
        } else if (convDate >= lastMonthStart && convDate < thisMonthStart) {
            groups["Mois dernier"].push(conv);
        } else {
            groups["Plus ancien"].push(conv);
        }
    });

    // Remove empty groups
    return Object.entries(groups).filter(([_, convs]) => convs.length > 0);
};

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const {agentId, workspaceId, prompt} = (location.state as any) || {};
    const {userId, isAuthenticated} = useKeycloakUser();

    const [showAgentModal, setShowAgentModal] = useState(false);
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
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
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["Aujourd'hui"]));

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
            alert("Erreur lors de la suppression.");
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
                const message = err?.message || "Impossible de charger l'espace de travail sélectionné.";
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
            const message = err?.message || "Impossible de charger l'espace de travail par défaut.";
            setWorkspaceError(message);
        } finally {
            setLoadingWorkspace(false);
        }
    }, [userId, workspaceId]);

    const fetchConversations = useCallback(async () => {
        if (!userId || !defaultWorkspace) {
            setConversations([]);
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
            const message = err instanceof Error ? err.message : "Impossible de charger les conversations.";
            setConversationError(message);
        } finally {
            setLoadingConversations(false);
        }
    }, [userId, defaultWorkspace]);

    useEffect(() => {
        fetchDefaultWorkspace();
        window.scrollTo({top: 0, behavior: "auto"});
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
            <div className="conversations-container">
                {/* Sidebar */}
                <aside className={`conversations-sidebar-new ${isSidebarCollapsed ? 'collapsed' : ''}`}>
                    {!isSidebarCollapsed ? (
                        <>
                            {/* Header */}
                            <div className="sidebar-header">
                                <h2 className="sidebar-title">Historique</h2>
                                <button
                                    type="button"
                                    className="sidebar-collapse-btn"
                                    onClick={() => setIsSidebarCollapsed(true)}
                                    title="Réduire"
                                >
                                    <ChevronsLeft size={20}/>
                                </button>
                            </div>

                            {/* Content */}
                            <div className="sidebar-content">
                                {/* Search */}
                                <div className="search-box">
                                    <Search className="search-icon2" size={20} color="#595959"/>
                                    <input
                                        type="text"
                                        placeholder="Rechercher une conversation..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="search-input2"
                                    />
                                </div>

                                {/* New Conversation Button */}
                          <button
    type="button"
    className="new-conversation-button"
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
    <Plus size={20} strokeWidth={2.5} color="white"/>
    <span>Nouvelle conversation</span>
</button>
                                {/* Loading/Error States */}
                                {loadingWorkspace && <p className="status-text">Chargement...</p>}
                                {workspaceError && <p className="error-text">❌ {workspaceError}</p>}

                                {/* Conversations List */}
                                {defaultWorkspace && (
                                    <div className="conversations-scroll">
                                        {loadingConversations &&
                                            <p className="status-text">Chargement des conversations...</p>}
                                        {conversationError && <p className="error-text">❌ {conversationError}</p>}

                                        {!loadingConversations && !conversationError && filteredConversations.length === 0 && (
                                            <p className="no-conversations-text">
                                                {searchQuery ? "Aucune conversation trouvée." : "Aucune conversation pour cet espace."}
                                            </p>
                                        )}

                                        {/* Grouped Conversations */}
                                        <div className="grouped-conversations">
                                            {groupedConversations.map(([groupName, groupConvs]) => {
                                                const isExpanded = expandedGroups.has(groupName);

                                                return (
                                                    <div key={groupName} className="conversation-group">
                                                        <div
                                                            className="group-header"
                                                            onClick={() => toggleGroup(groupName)}
                                                        >
                                                            <span className="group-title">{groupName}</span>
                                                            <button type="button" className="group-toggle-btn">
                                                                {isExpanded ? (
                                                                    <ChevronDown size={18}/>
                                                                ) : (
                                                                    <ChevronRight size={18}/>
                                                                )}
                                                            </button>
                                                        </div>
                                                        {isExpanded && (
                                                            <div className="group-items">
                                                                {groupConvs.map(conv => (
                                                                    <ConversationItem
    key={conv.id}
    conv={conv}
    isActive={selectedConversationId === conv.id}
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
                        <div className="collapsed-sidebar-content">
                            <button
                                type="button"
                                className="sidebar-expand-btn"
                                onClick={() => setIsSidebarCollapsed(false)}
                                title="Développer"
                            >
                                <ChevronsLeft size={20} style={{transform: 'rotate(180deg)'}}/>
                            </button>
                        </div>
                    )}
                </aside>

                {/* Chat Interface */}
                <main className="chat-area">
                    <ChatInterface
                        key={chatKey}
                        agentId={selectedAgentId || agentId || null}
                        conversationId={selectedConversationId}
                        initialPrompt={prompt || ""}
                        workspaceId={defaultWorkspace?.id}
                        onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        workspaceNameFromParent={defaultWorkspace?.name}
                        onConversationCreated={newId => {
                            setSelectedConversationId(newId);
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