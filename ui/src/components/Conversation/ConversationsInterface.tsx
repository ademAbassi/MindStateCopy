import React, { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import "./conversations.css";

import { listConversations } from "../../api/conversations";
import ChatInterface from "../Conversation/ChatInterface";
import Header from "../Header";

interface Conversation {
    id: string;
    title: string;
    created_at: string;
    last_message?: string;
}

const ConversationsInterface: React.FC = () => {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [chatKey, setChatKey] = useState<number>(0);

    // 📦 Safe destructure from router
    const location = useLocation();
    const { agentId, prompt, userId } = (location.state as any) || {};

    const clientId = userId || "mindstate";

    // 🧠 Load conversations (stable function)
    const fetchConversations = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const data = await listConversations(clientId);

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
        setChatKey((prev) => prev + 1);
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
                            <div key={conv.id} className="conversation-item">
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
                        userId={clientId}
                        agentId={agentId || null}
                        initialPrompt={prompt || ""}
                    />
                </main>
            </div>
        </div>
    );
};

export default ConversationsInterface;
