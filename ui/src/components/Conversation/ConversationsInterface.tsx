import React, { useEffect, useState } from "react";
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

  // 📦 If coming from Dashboard
  const location = useLocation();
  const { agentId, prompt, userId } = location.state || {};

  const clientId = userId || "client_001"; // fallback static client id

  // 🧠 Load conversation history (sidebar)
  const fetchConversations = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listConversations(clientId);
      setConversations(data.conversations || []);
    } catch (err: any) {
      setError(err.message || "Impossible de charger les conversations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations();
    window.scrollTo({ top: 0, behavior: "auto" }); // ensure header visible on load
  }, [clientId]);

  // ✨ When user clicks "Nouvelle conversation"
  const handleNewConversation = () => {
    setChatKey((prev) => prev + 1); // reset chat interface
  };

  return (
    <div>
      <Header />
      {/* Page Header */}
      <div className="page-header">
        <h1>Conversations</h1>
        <p>Communiquez avec vos agents IA</p>
      </div>

      <div className="conversations-container">
        {/* Sidebar */}
        <aside className="conversations-sidebar">
          <button
            className="new-conversation-btn"
            onClick={handleNewConversation}
          >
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
            key={chatKey} // 👈 Forces a fresh chat when starting new conversation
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
