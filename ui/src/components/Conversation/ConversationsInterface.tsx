import React, { useEffect, useState } from "react";
import "./conversations.css";
import { listConversations } from "../../api/conversations";

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  last_message?: string;
}

interface Message {
  sender: "ai" | "user";
  text: string;
}

const ConversationsInterface: React.FC = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientId = "client_001"; // temporary static client id

  // Load conversations on mount
  useEffect(() => {
    fetchConversations();
  }, []);

  const fetchConversations = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listConversations(clientId);
      // Expected shape: { conversations: [{ id, title, created_at, ...}] }
      setConversations(data.conversations || []);
      if (data.conversations?.length) {
        setSelected(data.conversations[0]);
      }
    } catch (err: any) {
      setError(err.message || "Impossible de charger les conversations.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectConversation = (conv: Conversation) => {
    setSelected(conv);
    // Example messages (can be replaced later with API call)
    setMessages([
      { sender: "ai", text: "Bonjour ! Comment puis-je vous aider aujourd’hui ?" },
      { sender: "user", text: "J’ai besoin d’aide sur un rapport marketing." },
    ]);
  };

  const handleSend = () => {
    if (!newMessage.trim()) return;
    const newMsg: Message = { sender: "user", text: newMessage };
    setMessages((prev) => [...prev, newMsg]);
    setNewMessage("");
    // (Later: call your backend to send message)
  };

  const handleNewConversation = () => {
    alert("Feature à venir : Création de nouvelle conversation.");
  };

  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <h1>Conversations</h1>
        <p>Communiquez avec vos agents IA et collaborez efficacement</p>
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
              <div
                key={conv.id}
                className={`conversation-item ${
                  selected?.id === conv.id ? "active" : ""
                }`}
                onClick={() => handleSelectConversation(conv)}
              >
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

        {/* Chat Area */}
        <main className="chat-area">
          {selected ? (
            <>
              <div className="messages-container">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`message ${msg.sender === "user" ? "user" : ""}`}
                  >
                    <div className="message-avatar">
                      {msg.sender === "user" ? "HG" : "AI"}
                    </div>
                    <div className="message-content">
                      <p>{msg.text}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="chat-input-area">
                <input
                  type="text"
                  className="chat-input"
                  placeholder="Tapez votre message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                />
                <button className="send-btn" onClick={handleSend}>
                  Envoyer
                </button>
              </div>
            </>
          ) : (
            <p style={{ textAlign: "center", color: "var(--text-secondary)" }}>
              Sélectionnez une conversation à gauche pour commencer.
            </p>
          )}
        </main>
      </div>
    </div>
  );
};

export default ConversationsInterface;
