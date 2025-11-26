import React, {useEffect, useState, useCallback} from "react";
import {useLocation} from "react-router-dom";
import "./conversations.css";
import {listConversations, deleteConversation} from "../../api/conversations";
import ChatInterface from "../Conversation/ChatInterface";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import {Trash2} from "lucide-react";
import DeleteConversationModal from "./DeleteConversationModal";
import AgentInlineForm from "./AgentInlineForm";


interface Conversation {
    id: string;
    title: string;
    created_at: string;
    agent_id?: string;
    last_message?: string;
}

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const {agentId, prompt} = (location.state as any) || {};

    /*const clientId = "mindstate";*/
    const { userId, isAuthenticated } = useKeycloakUser();
    const [showAgentModal, setShowAgentModal] = useState(false);
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
        agentId ? String(agentId) : null
    );
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [chatKey, setChatKey] = useState<number>(0);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [conversationToDelete, setConversationToDelete] = useState<string | null>(null);


    // 📦 Safe destructure from router
//     const handleDeleteConversation = async (id: string) => {
//     const confirmed = window.confirm("Supprimer cette conversation ?");
//     if (!confirmed) return;

//     try {
//         await deleteConversation(id);

//         // Remove from UI instantly
//         setConversations(prev =>
//             prev.filter(c => c.id !== id)
//         );

//         // If the deleted conversation was open
//         if (selectedConversationId === id) {
//             setSelectedConversationId(null);
//             setChatKey(prev => prev + 1); // Reset chat interface
//         }

//     } catch (err) {
//         alert("Erreur lors de la suppression.");
//     }
// };


    const openDeleteModal = (id: string) => {
        setConversationToDelete(id);
        setShowDeleteModal(true);
    };

const confirmDelete = async () => {
    if (!conversationToDelete|| !userId) return;

    try {
        await deleteConversation(conversationToDelete,userId);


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


    // 🧠 Load conversations (stable function)
    const fetchConversations = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        setError(null);
        const limit = 20;
        try {
            const data = await listConversations(userId, limit);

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
            setError(message);
        } finally {
            setLoading(false);
        }
    }, [userId]);

    // Load sidebar data once or when clientId changes
    useEffect(() => {
        fetchConversations();
        window.scrollTo({top: 0, behavior: "auto"});
    }, [fetchConversations]);

    // ✨ Nouvelle conversation
    const handleNewConversation = () => {
        setSelectedConversationId(null);    // new blank conversation
        setSelectedAgentId(agentId ? String(agentId) : null);
        setChatKey((prev) => prev + 1);     // reset ChatInterface
    };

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

                    {loading && <p>Chargement...</p>}
                    {error && <p style={{color: "red"}}>❌ {error}</p>}

                    <div className="conversation-list">
                        {conversations.map((conv) => (
                            <div
                                key={conv.id}
                                className="conversation-item"
                                onClick={() => {
                                    setSelectedConversationId(conv.id);
                                    setSelectedAgentId(conv.agent_id ? String(conv.agent_id) : null);
                                    setChatKey(prev => prev + 1);
                                }}
                            >
                                <Trash2
                                    className="conversation-delete-icon"
                                    onClick={(e) => {
                                        e.stopPropagation(); // prevent opening conversation
                                        openDeleteModal(conv.id);
                                    }}
                                    size={18}
                                />

                                <div className="conversation-title">
                                    {conv.title || "Sans titre"}
                                </div>

                                <div className="conversation-date">
                                    {new Date(conv.created_at).toLocaleDateString("fr-FR", {
                                        day: "2-digit",
                                        month: "short",
                                    })}
                                </div>
                            </div>

                        ))}
                    </div>
                </aside>

                {/* Chat Interface */}
                <main className="chat-area">
                    <ChatInterface
                        key={chatKey}
                        agentId={selectedAgentId || agentId || null}
                        conversationId={selectedConversationId}
                        initialPrompt={prompt || ""}
                        onAddAgentClick={() => setShowAgentModal(true)}
                        onConversationCreated={(newId) => {
                            // 1. Set the new selected conversation
                            setSelectedConversationId(newId);

                            // 2. Reload the conversation list in sidebar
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
                            onCreated={(id) => {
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
