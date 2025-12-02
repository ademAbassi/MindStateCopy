import React, { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import "./conversations.css";
import { listConversations, deleteConversation } from "../../api/conversations";
import { listWorkspaces } from "../../api/workspaces";
import ChatInterface from "../Conversation/ChatInterface";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Trash2, ChevronDown, ChevronRight } from "lucide-react";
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

    // 🛑 If the user already selected a workspace, don't override it
    if (selectedWorkspaceId) return;

    // 1) Try workspace coming from /agents
    if (initialWorkspaceId && workspaces.some(ws => ws.id === initialWorkspaceId)) {
        setSelectedWorkspaceId(initialWorkspaceId);
        fetchConversations(initialWorkspaceId);
        return;
    }

    // 2) Otherwise, fall back to the first workspace
    const firstId = workspaces[0].id;
    setSelectedWorkspaceId(firstId);
    fetchConversations(firstId);
}, [workspaces, selectedWorkspaceId, initialWorkspaceId, fetchConversations]);


    // ─────────────────────────────
    // Render
    // ─────────────────────────────

    return (
        <div>
            {/* Page Header */}
            <div className="page-header">
                <h1>Conversations</h1>
                <p>Communiquez avec vos agents IA</p>
            </div>

            <div className="conversations-container">
                {/* Sidebar */}
                <aside className="conversations-sidebar">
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
            // close workspace
            setSelectedWorkspaceId(null);
            setConversations([]);
            setSelectedConversationId(null);
            setSelectedAgentId(null);
            setChatKey(prev => prev + 1);
        } else {
            // open a NEW workspace
            setSelectedWorkspaceId(ws.id);
            setSelectedConversationId(null); // 🆕 no conversation selected yet
            setSelectedAgentId(null);        // 🆕 no agent yet
            setChatKey(prev => prev + 1);    // 🆕 force ChatInterface to reset
            fetchConversations(ws.id);       // load convos for this workspace
        }
    }}
>
                                        <div className="workspace-header-left">
                                            {isOpen ? (
                                                <ChevronDown size={16} />
                                            ) : (
                                                <ChevronRight size={16} />
                                            )}
                                            <span className="workspace-name">{ws.name}</span>
                                        </div>
                                        {ws.description && (
                                            <span className="workspace-description">
                                                {ws.description}
                                            </span>
                                        )}
                                    </div>

                                    {/* 🔥 When this workspace is open, show its conversations under it */}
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

                                            {conversations.map(conv => (
                                                <div
                                                    key={conv.id}
                                                    className="conversation-item"
                                                    onClick={() => {
                                                        setSelectedConversationId(conv.id);
                                                        setSelectedAgentId(
                                                            conv.agent_id ? String(conv.agent_id) : null
                                                        );
                                                        setChatKey(prev => prev + 1);
                                                    }}
                                                >
                                                    <Trash2
                                                        className="conversation-delete-icon"
                                                        onClick={e => {
                                                            e.stopPropagation(); // prevent opening conversation
                                                            openDeleteModal(conv.id);
                                                        }}
                                                        size={18}
                                                    />

                                                    <div className="conversation-title">
                                                        {conv.title || "Sans titre"}
                                                    </div>

                                                    <div className="conversation-date">
                                                        {new Date(conv.created_at).toLocaleDateString(
                                                            "fr-FR",
                                                            {
                                                                day: "2-digit",
                                                                month: "short",
                                                            }
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </aside>

                {/* Chat Interface */}
                <main className="chat-area">
                    <ChatInterface
                        key={chatKey}
                        agentId={selectedAgentId || agentId || null}
                        conversationId={selectedConversationId}
                        initialPrompt={prompt || ""}
                        workspaceId={selectedWorkspaceId}
                        onAddAgentClick={() => setShowAgentModal(true)}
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
