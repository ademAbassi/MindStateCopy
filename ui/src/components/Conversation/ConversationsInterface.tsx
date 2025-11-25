import React, { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import "./conversations.css";

import { listConversations } from "../../api/conversations";
import ChatInterface from "../Conversation/ChatInterface";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import Header from "../Header";

interface Conversation {
    id: string;
    title: string;
    created_at: string;
    agent_id?: string;
    last_message?: string;
}

const ConversationsInterface: React.FC = () => {
    const location = useLocation();
    const { agentId, prompt} = (location.state as any) || {};

    const clientId = "mindstate";
    const { userId, isAuthenticated } = useKeycloakUser();
    const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
    agentId ? String(agentId) : null
);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [chatKey, setChatKey] = useState<number>(0);

    // 📦 Safe destructure from router
    

    // 🧠 Load conversations (stable function)
    const fetchConversations = useCallback(async () => {
        setLoading(true);
        setError(null);
        const limit = 20;
        try {
            const data = await listConversations(clientId, userId ||  "", limit);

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
    }, [clientId]);

    // Load sidebar data once or when clientId changes
    useEffect(() => {
        fetchConversations();
        window.scrollTo({ top: 0, behavior: "auto" });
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
                    {error && <p style={{ color: "red" }}>❌ {error}</p>}

                    <div className="conversation-list">
                        {conversations.map((conv) => (
                            <div key={conv.id} className="conversation-item" onClick={() => {
        setSelectedConversationId(conv.id);
        setSelectedAgentId(conv.agent_id ? String(conv.agent_id) : null);
        setChatKey((prev) => prev + 1); // force ChatInterface to reset and load
    }}>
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
    onConversationCreated={(newId) => {
        // 1. Set the new selected conversation
        setSelectedConversationId(newId);

        // 2. Reload the conversation list in sidebar
        fetchConversations();
    }}
/>
                </main>
            </div>
        </div>
    );
};

export default ConversationsInterface;
