import React, { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import "./conversations.css";
import { listConversations, deleteConversation } from "../../api/conversations";
import { listWorkspaces } from "../../api/workspaces";
import ChatInterface from "../Conversation/ChatInterface";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { ChevronDown, ChevronRight, MoreVertical, Search, ChevronsLeft } from "lucide-react";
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

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const { agentId, prompt, workspaceId: initialWorkspaceId } =
    (location.state as any) || {};

    const { userId, isAuthenticated } = useKeycloakUser();

    const [showAgentModal, setShowAgentModal] = useState(false);
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
        agentId ? String(agentId) : null
    );

    // 🔥 Workspaces
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
    const [workspaceError, setWorkspaceError] = useState<string | null>(null);
    const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);

    // Conversations for the currently selected workspace
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loadingConversations, setLoadingConversations] = useState(false);
    const [conversationError, setConversationError] = useState<string | null>(null);

    const [chatKey, setChatKey] = useState<number>(0);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [conversationToDelete, setConversationToDelete] = useState<string | null>(null);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    // ─────────────────────────────
    // Delete conversation logic
    // ─────────────────────────────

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

    // ─────────────────────────────
    // Load workspaces
    // ─────────────────────────────

    const fetchWorkspaces = useCallback(async () => {
    if (!userId) return;
    setLoadingWorkspaces(true);
    setWorkspaceError(null);

    try {
        const data = await listWorkspaces(userId);
        const wsList: Workspace[] = data.workspaces || [];
        setWorkspaces(wsList);
    } catch (err: any) {
        const message =
            err?.message || "Impossible de charger les espaces de travail.";
        setWorkspaceError(message);
    } finally {
        setLoadingWorkspaces(false);
    }
}, [userId]);

    // ─────────────────────────────
    // Load conversations for a workspace
    // ─────────────────────────────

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
                const message =
                    err instanceof Error
                        ? err.message
                        : "Impossible de charger les conversations.";
                setConversationError(message);
            } finally {
                setLoadingConversations(false);
            }
        },
        [userId]
    );

    // Initial load: workspaces only
    useEffect(() => {
        fetchWorkspaces();
        window.scrollTo({ top: 0, behavior: "auto" });
    }, [fetchWorkspaces]);

    // ─────────────────────────────
    // New conversation
    // ─────────────────────────────

    const handleNewConversation = () => {
        setSelectedConversationId(null); // new blank conversation
        setSelectedAgentId(agentId ? String(agentId) : null);
        setChatKey(prev => prev + 1); // reset ChatInterface
    };

    useEffect(() => {
  if (!workspaces.length) return;

  // If user already selected a workspace, don't override it
  if (selectedWorkspaceId) return;

  // Only auto-open when a specific workspace was passed in navigation
  if (
    initialWorkspaceId &&
    workspaces.some(ws => ws.id === initialWorkspaceId)
  ) {
    setSelectedWorkspaceId(initialWorkspaceId);
    fetchConversations(initialWorkspaceId);
  }
}, [workspaces, selectedWorkspaceId, initialWorkspaceId, fetchConversations]);



    // ─────────────────────────────
    // Render
    // ─────────────────────────────

    return (
        <div>
            {/* Page Header */}
          

            <div className="conversations-container">
  {/* Sidebar */}
  <aside className={`conversations-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
    {isSidebarCollapsed ? (
      <div className="collapsed-sidebar-icon">
        <Search size={24} />
      </div>
    ) : (
      <>
        <div className="history-header">
          <h2 className="history-title">Historique</h2>
          <button type="button" className="history-search-btn">
            <Search size={18} />
          </button>
        </div>

        <button className="new-conversation-btn" onClick={handleNewConversation}>
          + Nouvelle conversation
        </button>

    {loadingWorkspaces && <p>Chargement des workspaces...</p>}
    {workspaceError && <p style={{ color: "red" }}>❌ {workspaceError}</p>}

    <div className="workspace-list">
      {workspaces.map(ws => {
        const isOpen = selectedWorkspaceId === ws.id;

        return (
          <div
            key={ws.id}
            className={`workspace-item ${isOpen ? "workspace-open" : ""}`}
          >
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
      {ws.description && (
        <span className="workspace-description">{ws.description}</span>
      )}
    </div>
  </div>
</div>


            {isOpen && (
              <div className="conversation-list">
                {loadingConversations && <p>Chargement...</p>}
                {conversationError && (
                  <p style={{ color: "red" }}>❌ {conversationError}</p>
                )}

                {!loadingConversations &&
                  !conversationError &&
                  conversations.length === 0 && (
                    <p className="no-conversations">
                      Aucune conversation pour cet espace.
                    </p>
                  )}

                {conversations.map(conv => {
                  const isActive = selectedConversationId === conv.id;

                  return (
                    <div
                      key={conv.id}
                      className={`conversation-item ${
                        isActive ? "conversation-item-active" : ""
                      }`}
                      onClick={() => {
                        setSelectedConversationId(conv.id);
                        setSelectedAgentId(
                          conv.agent_id ? String(conv.agent_id) : null
                        );
                        setChatKey(prev => prev + 1);
                      }}
                    >
                      <div className="conversation-meta">
                        <div className="conversation-date">
                          {new Date(conv.created_at).toLocaleDateString(
                            "fr-FR",
                            {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            }
                          )}
                        </div>
                        <div className="conversation-title">
                          {conv.title || "Sans titre"}
                        </div>
                        {conv.last_message && (
                          <div className="conversation-snippet">
                            {conv.last_message}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className="conversation-menu-btn"
                        onClick={e => {
                          e.stopPropagation();
                          openDeleteModal(conv.id); // delete via 3 dots
                        }}
                      >
                        <MoreVertical size={18} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
      </>
    )}

    {/* Collapse Toggle Button */}
    <button
      type="button"
      className="conversations-collapse-toggle"
      onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
      title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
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
                        onConversationCreated={newId => {
                            // Set the new selected conversation
                            setSelectedConversationId(newId);

                            // Reload conversations for the currently selected workspace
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
