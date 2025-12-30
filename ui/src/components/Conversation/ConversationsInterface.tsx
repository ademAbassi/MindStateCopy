import React, { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import "./conversations.css";
import { listConversations, deleteConversation } from "../../api/conversations";
import { listWorkspaces } from "../../api/workspaces";
import ChatInterface from "../Conversation/ChatInterface";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { ChevronDown, ChevronRight, Search, ChevronsLeft } from "lucide-react";
import DeleteConversationModal from "./DeleteConversationModal";
import AgentInlineForm from "./AgentInlineForm";

interface Conversation {
    id: string;
    title: string;
    created_at: string;
    agent_id?: string;
    last_message?: string;
}

interface Workspace {
    id: string;
    name: string;
    description?: string;
    user_id: string;
}

// Composant ConversationItem (design fidèle à ta maquette)
const ConversationItem: React.FC<{
  conv: Conversation;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
}> = ({ conv, isActive, onSelect, onDelete }) => {
  const time = new Date(conv.created_at).toLocaleTimeString('fr-FR', {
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
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 12, height: 12, background: '#9C49E4', borderRadius: '50%' }} />
        <div style={{ color: '#595959', fontSize: 14, fontFamily: 'Inter', fontWeight: '500' }}>
          {conv.title || "Conversation sans titre"}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ color: '#BFBFBF', fontSize: 12, fontFamily: 'Inter', fontWeight: '500' }}>
          {time}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
            width: 20,
            height: 20,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div style={{ width: 1.67, height: 1.67, left: 9.17, top: 3.33, position: 'absolute', outline: '2px #BFBFBF solid', outlineOffset: '-1px', borderRadius: '50%' }} />
          <div style={{ width: 1.67, height: 1.67, left: 9.17, top: 9.17, position: 'absolute', outline: '2px #BFBFBF solid', outlineOffset: '-1px', borderRadius: '50%' }} />
          <div style={{ width: 1.67, height: 1.67, left: 9.17, top: 15, position: 'absolute', outline: '2px #BFBFBF solid', outlineOffset: '-1px', borderRadius: '50%' }} />
        </button>
      </div>
    </div>
  );
};

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const { agentId, prompt, workspaceId: initialWorkspaceId } = (location.state as any) || {};

    const { userId, isAuthenticated } = useKeycloakUser();

    const [showAgentModal, setShowAgentModal] = useState(false);
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
        agentId ? String(agentId) : null
    );

    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
    const [workspaceError, setWorkspaceError] = useState<string | null>(null);
    const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loadingConversations, setLoadingConversations] = useState(false);
    const [conversationError, setConversationError] = useState<string | null>(null);

    const [chatKey, setChatKey] = useState<number>(0);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [conversationToDelete, setConversationToDelete] = useState<string | null>(null);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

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

    const fetchWorkspaces = useCallback(async () => {
        if (!userId) return;
        setLoadingWorkspaces(true);
        setWorkspaceError(null);

        try {
            const data = await listWorkspaces(userId);
            const wsList: Workspace[] = data.workspaces || [];
            setWorkspaces(wsList);
        } catch (err: any) {
            const message = err?.message || "Impossible de charger les espaces de travail.";
            setWorkspaceError(message);
        } finally {
            setLoadingWorkspaces(false);
        }
    }, [userId]);

    const fetchConversations = useCallback(
        async (workspaceId?: string | null) => {
            if (!userId || !workspaceId) {
                setConversations([]);
                return;
            }

            setLoadingConversations(true);
            setConversationError(null);
            const limit = 20;

            try {
                const data = await listConversations(userId, limit, workspaceId);

                if (data && Array.isArray(data.conversations)) {
                    setConversations(data.conversations);
                } else {
                    setConversations([]);
                }
            } catch (err) {
                const message = err instanceof Error ? err.message : "Impossible de charger les conversations.";
                setConversationError(message);
            } finally {
                setLoadingConversations(false);
            }
        },
        [userId]
    );

    useEffect(() => {
        fetchWorkspaces();
        window.scrollTo({ top: 0, behavior: "auto" });
    }, [fetchWorkspaces]);

    const handleNewConversation = () => {
        setSelectedConversationId(null);
        setSelectedAgentId(agentId ? String(agentId) : null);
        setChatKey(prev => prev + 1);
    };

    useEffect(() => {
        if (!workspaces.length) return;
        if (selectedWorkspaceId) return;

        if (initialWorkspaceId && workspaces.some(ws => ws.id === initialWorkspaceId)) {
            setSelectedWorkspaceId(initialWorkspaceId);
            fetchConversations(initialWorkspaceId);
        }
    }, [workspaces, selectedWorkspaceId, initialWorkspaceId, fetchConversations]);

    return (
        <div>
            <div className="conversations-container">
                {/* Sidebar – container extérieur INTACT (taille, collapse, emplacement) */}
                <aside className={`conversations-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
                    {isSidebarCollapsed ? (
                        <div className="collapsed-sidebar-icon">
                            <Search size={24} />
                        </div>
                    ) : (
                        <>
                            {/* Header Historique */}
                            <div className="history-header">
                                <h2 className="history-title">Historique</h2>
                                <button type="button" className="history-search-btn">
                                    <Search size={18} />
                                </button>
                            </div>

                            {/* Bouton Nouvelle conversation */}
                            <div
                                style={{
                                    alignSelf: 'stretch',
                                    paddingLeft: 16,
                                    paddingRight: 16,
                                    paddingTop: 12,
                                    paddingBottom: 12,
                                    background: '#F5EDFF',
                                    overflow: 'hidden',
                                    borderRadius: 16,
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    gap: 10,
                                    display: 'flex',
                                    cursor: 'pointer',
                                    border: 'none',
                                }}
                                onClick={handleNewConversation}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                    <path d="M12 5V19M5 12H19" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                                <span style={{
                                    color: '#7A1ECB',
                                    fontSize: 16,
                                    fontFamily: 'Inter',
                                    fontWeight: '600',
                                }}>
                                    Nouvelle conversation
                                </span>
                            </div>

                            {loadingWorkspaces && <p>Chargement des espaces...</p>}
                            {workspaceError && <p style={{ color: "red" }}>❌ {workspaceError}</p>}

                            {/* Historique groupé par jour – ton design désiré */}
                            <div className="workspace-list">
                                {workspaces.map(ws => {
                                    const isOpen = selectedWorkspaceId === ws.id;

                                    return (
                                        <div key={ws.id} className={`workspace-item ${isOpen ? "workspace-open" : ""}`}>
                                            <div
                                                className="workspace-header"
                                                onClick={() => {
                                                    if (isOpen) {
                                                        setSelectedWorkspaceId(null);
                                                        setConversations([]);
                                                        setSelectedConversationId(null);
                                                        setSelectedAgentId(null);
                                                        setChatKey(prev => prev + 1);
                                                    } else {
                                                        setSelectedWorkspaceId(ws.id);
                                                        setSelectedConversationId(null);
                                                        setSelectedAgentId(null);
                                                        setChatKey(prev => prev + 1);
                                                        fetchConversations(ws.id);
                                                    }
                                                }}
                                            >
                                                <div className="workspace-header-left">
                                                    {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                    <div className="workspace-text">
                                                        <span className="workspace-name">{ws.name}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {isOpen && (
                                                <div className="conversation-list">
                                                    {loadingConversations && <p>Chargement...</p>}
                                                    {conversationError && <p style={{ color: "red" }}>❌ {conversationError}</p>}

                                                    {!loadingConversations && !conversationError && conversations.length === 0 && (
                                                        <p className="no-conversations">
                                                            Aucune conversation pour cet espace.
                                                        </p>
                                                    )}

                                                    {/* Groupes par jour */}
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
                                                        {/* Aujourd’hui */}
                                                        {conversations.some(c => new Date(c.created_at).toDateString() === new Date().toDateString()) && (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                                                <div style={{ color: '#8C8C8C', fontSize: 14, fontWeight: '500' }}>Aujourd’hui</div>
                                                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                                                    {conversations
                                                                        .filter(c => new Date(c.created_at).toDateString() === new Date().toDateString())
                                                                        .map(conv => (
                                                                            <ConversationItem
                                                                                key={conv.id}
                                                                                conv={conv}
                                                                                isActive={selectedConversationId === conv.id}
                                                                                onSelect={() => {
                                                                                    setSelectedConversationId(conv.id);
                                                                                    setSelectedAgentId(conv.agent_id ? String(conv.agent_id) : null);
                                                                                    setChatKey(prev => prev + 1);
                                                                                }}
                                                                                onDelete={() => openDeleteModal(conv.id)}
                                                                            />
                                                                        ))}
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Hier et autres */}
                                                        {conversations.some(c => new Date(c.created_at).toDateString() !== new Date().toDateString()) && (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                                                <div style={{ color: '#8C8C8C', fontSize: 14, fontWeight: '500' }}>Hier</div>
                                                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                                                    {conversations
                                                                        .filter(c => new Date(c.created_at).toDateString() !== new Date().toDateString())
                                                                        .map(conv => (
                                                                            <ConversationItem
                                                                                key={conv.id}
                                                                                conv={conv}
                                                                                isActive={selectedConversationId === conv.id}
                                                                                onSelect={() => {
                                                                                    setSelectedConversationId(conv.id);
                                                                                    setSelectedAgentId(conv.agent_id ? String(conv.agent_id) : null);
                                                                                    setChatKey(prev => prev + 1);
                                                                                }}
                                                                                onDelete={() => openDeleteModal(conv.id)}
                                                                            />
                                                                        ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {/* Bouton collapse – inchangé */}
                    <button
                        type="button"
                        className="conversations-collapse-toggle"
                        onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        title={isSidebarCollapsed ? "Développer" : "Réduire"}
                    >
                        <ChevronsLeft
                            size={20}
                            style={{ transform: isSidebarCollapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
                        />
                    </button>
                </aside>

                {/* Chat Interface */}
                <main className="chat-area">
                    <ChatInterface
                        key={chatKey}
                        agentId={selectedAgentId || agentId || null}
                        conversationId={selectedConversationId}
                        initialPrompt={prompt || ""}
                        workspaceId={selectedWorkspaceId}
                        workspaceNameFromParent={workspaces.find(ws => ws.id === selectedWorkspaceId)?.name}
                        onConversationCreated={newId => {
                            setSelectedConversationId(newId);
                            if (selectedWorkspaceId) {
                                fetchConversations(selectedWorkspaceId);
                            }
                        }}
                        onConversationDeleted={() => {
                            if (selectedWorkspaceId) {
                                fetchConversations(selectedWorkspaceId);
                            }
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