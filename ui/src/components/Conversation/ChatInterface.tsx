import { useEffect, useRef, useState } from "react";
import { FaMicrophone, FaUpload, FaUserPlus } from "react-icons/fa";
import { getAgents, sendMessage } from "../../api/agents";
import "./ChatInterface.css";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { getConversationMessages } from "../../api/conversations";
import ReactMarkdown from 'react-markdown';
interface Message {
  from: "user" | "assistant";
  text: string;
}

interface Agent {
  id: string | number;
  name?: string;
}

export default function ChatInterface({
  agentId: initialAgentId,
  onAddAgentClick,
  onSendFromDashboard,
  initialPrompt,
  conversationId,
  onConversationCreated,
}: {
  agentId?: number | string | null;
  onAddAgentClick?: () => void;
  onSendFromDashboard?: (agentId: string | number, prompt: string) => void;
  initialPrompt?: string;
  conversationId?: string | null;
  onConversationCreated?: (id: string) => void;
}) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(
    initialAgentId ? String(initialAgentId) : null
  );
  const [isAssistantTyping, setIsAssistantTyping] = useState(false); // Add this line
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
  conversationId || null
);
    const { userId, isAuthenticated } = useKeycloakUser();

    const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // --- Normalize API data ---
  const normalizeAgents = (data: any): Agent[] => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.agents)) return data.agents;
    if (Array.isArray(data?.data)) return data.data;
    return [];
  };
  useEffect(() => {
  const loadConversationMessages = async () => {
    if (!conversationId || !userId) {
      // New conversation → clean slate
      setMessages([]);
      return;
    }

    try {
      const data = await getConversationMessages(conversationId,userId);

      const backendMessages = data.messages || [];
      const mapped: Message[] = backendMessages.flatMap((m: any) => {
        const result: Message[] = [];
        if (m.user_entry) {
          result.push({ from: "user", text: m.user_entry });
        }
        if (m.assistant_entry) {
          result.push({ from: "assistant", text: m.assistant_entry });
        }
        return result;
      });

      setMessages(mapped);

      // If backend tells us which agent was used, select it
      if (data.agent_id) {
        setSelectedAgent(String(data.agent_id));
      }
    } catch (err) {
      console.error(err);
      setError("Impossible de charger cette conversation.");
    }
  };

  loadConversationMessages();
}, [conversationId]);

  // --- Fetch Agents ---
  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const raw = await getAgents();
        const list = normalizeAgents(raw);
        setAgents(list);
        if (!initialAgentId && list.length > 0)
          setSelectedAgent(String(list[0].id));
      } catch (err) {
        setError("Erreur de chargement des agents.");
      }
    };
    fetchAgents();
  }, [initialAgentId]);

  useEffect(() => {
  setActiveConversationId(conversationId || null);
}, [conversationId]);

  useEffect(() => {
    if (initialAgentId) {
      setSelectedAgent(String(initialAgentId));
    }
  }, [initialAgentId]);

  // --- Auto-scroll on message change ---
  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  // --- Handle initial prompt (Dashboard → Conversations flow) ---
  useEffect(() => {
    if (initialPrompt && selectedAgent) {
      handleSend(initialPrompt);
    }
  }, [initialPrompt, selectedAgent]);

  // --- Send message ---
    const handleSend = async (promptOverride?: string) => {
  const textToSend = promptOverride ?? input;
  if (!textToSend.trim() || !selectedAgent) return;

  if (!userId) {
    setError("Utilisateur non authentifié.");
    return;
  }

  const userMsg = { from: "user" as const, text: textToSend };
  setMessages((prev) => [...prev, userMsg]);
  setInput("");
  setIsSending(true);
  setError(null);
  setIsAssistantTyping(true);

  try {
    const res = await sendMessage(
      selectedAgent.toString(),
      userId,
      textToSend,
      activeConversationId // 🔑 here
    );

    const aiResponse =
      res.reply || res.message || "L'agent n'a pas fourni de réponse.";

    // If this was a brand new conversation, backend returns its id
    if (!activeConversationId && res.conversation_id) {
    setActiveConversationId(res.conversation_id);

    if (onConversationCreated) {
        onConversationCreated(res.conversation_id);   // ⭐ notify parent
    }
}

    setMessages((prev) => [
      ...prev,
      { from: "assistant", text: aiResponse },
    ]);
  } catch (err: any) {
    setError(err.message || "Erreur lors de l'envoi du message.");
  } finally {
    setIsSending(false);
    setIsAssistantTyping(false);
  }
};



    return (
    <div className="chat-interface">
      <main className="chat-main">
        <div className="chat-container">
          {/* Chat Messages Area */}
          <div className="messages-wrapper">
            <div className="messages-container">
              {messages.length === 0 ? (
                <div className="empty-state">
                  <h3 className="empty-state-title">Commencez une conversation</h3>
                  <p className="empty-state-text">
                    Sélectionnez un agent et envoyez votre premier message pour démarrer la discussion.
                  </p>
                </div>
              ) : (
                <>
                  {messages.map((msg, idx) => (
  <div
    key={idx}
    className={`message-row ${
      msg.from === "user" ? "message-row-user" : "message-row-assistant"
    }`}
  >
    <div className={`message-bubble ${msg.from === "user" ? "message-user" : "message-assistant"}`}>
      <div className="message-text">
        {msg.from === "assistant" ? (
          <ReactMarkdown>{msg.text}</ReactMarkdown>
        ) : (
          msg.text
        )}
      </div>
    </div>
  </div>
))}
{isAssistantTyping && (
  <div className="message-row message-row-assistant">
    <div className="message-bubble message-assistant">
      <div className="typing-indicator">
        <span></span>
        <span></span>
        <span></span>
      </div>
    </div>
  </div>
)}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>
          </div>

          {/* Input Area */}
          <div className="input-section">
            {error && (
              <div className="error-banner">
                <span className="error-icon">⚠️</span>
                <span className="error-text">{error}</span>
              </div>
            )}

            <div className="input-wrapper">
              <div className="input-container">
                {/* Agent Selector */}
                <div className="agent-selector-wrapper">
                  <label className="agent-label">Agent</label>
                  <select
                    value={selectedAgent || ""}
                    onChange={(e) => setSelectedAgent(e.target.value)}
                    className="agent-select"
                  >
                    {Array.isArray(agents) && agents.length > 0 ? (
                      agents.map((agent) => (
                        <option key={String(agent.id)} value={String(agent.id)}>
                          {agent.name ?? `Agent ${agent.id}`}
                        </option>
                      ))
                    ) : (
                      <option value="" disabled>
                        Aucun agent disponible
                      </option>
                    )}
                  </select>
                </div>

                {/* Message Input */}
                <div className="message-input-wrapper">
                  <input
                    type="text"
                    placeholder={
                      selectedAgent
                        ? "Tapez votre message..."
                        : "Sélectionnez un agent pour commencer"
                    }
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && !isSending && handleSend()
                    }
                    className="message-input"
                    disabled={!selectedAgent || isSending}
                  />
                </div>

                {/* Action Buttons */}
                <div className="action-buttons">
                  <button
                    title="Ajouter un agent"
                    className="icon-button"
                    onClick={onAddAgentClick}
                  >
                    <FaUserPlus />
                  </button>

                  <button
                    onClick={() => handleSend()}
                    disabled={!selectedAgent || !input.trim() || isSending}
                    className="send-button"
                  >
                    {isSending ? (
                      <>
                        <span className="spinner"></span>
                        Envoi...
                      </>
                    ) : (
                      <>
                        <svg
                          className="send-icon"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                          />
                        </svg>
                        Envoyer
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
