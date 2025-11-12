import { useEffect, useRef, useState } from "react";
import { FaMicrophone, FaUpload, FaUserPlus } from "react-icons/fa";
import Header from "../Header";
import { getAgents, sendMessage } from "../../api/agents";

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
  userId,
  onAddAgentClick,
  onSendFromDashboard, // used only when in dashboard context
  initialPrompt, // used when redirected from dashboard with a prompt
}: {
  agentId?: number | string | null;
  userId: string;
  onAddAgentClick?: () => void;
  onSendFromDashboard?: (agentId: string | number, prompt: string) => void;
  initialPrompt?: string; // new optional prop
}) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(
    initialAgentId ? String(initialAgentId) : null
  );
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // --- Normalize API data ---
  const normalizeAgents = (data: any): Agent[] => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.agents)) return data.agents;
    if (Array.isArray(data?.data)) return data.data;
    return [];
  };

  // --- Fetch Agents ---
  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const raw = await getAgents();
        const list = normalizeAgents(raw);
        setAgents(list);
        // auto-select only if no agent passed initially
        if (!initialAgentId && list.length > 0)
          setSelectedAgent(String(list[0].id));
      } catch (err) {
        setError("Erreur de chargement des agents.");
      }
    };
    fetchAgents();
  }, [initialAgentId]);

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
      // Automatically send the first message if redirected
      handleSend(initialPrompt);
    }
  }, [initialPrompt, selectedAgent]);

  // --- Send message ---
  const handleSend = async (promptOverride?: string) => {
    const textToSend = promptOverride ?? input;
    if (!textToSend.trim() || !selectedAgent) return;

    // Dashboard mode: delegate to navigation handler
    if (onSendFromDashboard) {
      onSendFromDashboard(selectedAgent, textToSend);
      return;
    }

    // Conversation mode: actually send message
    const userMsg = { from: "user" as const, text: textToSend };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsSending(true);
    setError(null);

    try {
      const res = await sendMessage(selectedAgent.toString(), textToSend);
      const aiResponse =
        res.reply || res.message || "L’agent n’a pas fourni de réponse.";
      setMessages((prev) => [
        ...prev,
        { from: "assistant", text: aiResponse },
      ]);
    } catch (err: any) {
      setError(err.message || "Erreur lors de l’envoi du message.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full">

      <main className="flex-1 flex flex-col items-center px-4 py-6">
        <div className="w-full max-w-4xl flex flex-col gap-6">
          {/* Chat Messages */}
          <div className="bg-white border border-[color:var(--orange)] rounded-2xl shadow-inner max-h-[420px] overflow-y-auto p-6">
            {messages.length === 0 ? (
              <p className="text-center text-gray-500">
                Commencez une conversation avec votre agent IA.
              </p>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`mb-4 flex ${
                    msg.from === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[70%] px-4 py-2 rounded-2xl ${
                      msg.from === "user"
                        ? "bg-[color:var(--orange)] text-white"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input + Agent Selector */}
          <div className="relative">
            <div className="border-2 border-[color:var(--orange)] rounded-2xl shadow-md flex items-center py-3 px-4 bg-white">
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
                className="flex-1 outline-none text-gray-800 text-lg placeholder-gray-400"
                disabled={!selectedAgent || isSending}
              />

              {/* Agent selector beside input */}
              <select
                value={selectedAgent || ""}
                onChange={(e) => setSelectedAgent(e.target.value)}
                className="border border-gray-300 rounded-xl px-2 py-1 text-sm text-gray-600 mx-2"
              >
                {Array.isArray(agents) && agents.length > 0 ? (
                  agents.map((agent) => (
                    <option key={String(agent.id)} value={String(agent.id)}>
                      {agent.name ?? `Agent ${agent.id}`}
                    </option>
                  ))
                ) : (
                  <option value="" disabled>
                    — Aucun agent disponible —
                  </option>
                )}
              </select>

              <button
                onClick={() => handleSend()}
                disabled={!selectedAgent || !input.trim() || isSending}
                className="bg-[color:var(--orange)] text-white px-4 py-1 rounded-xl text-sm font-semibold hover:scale-105 shadow-md transition disabled:opacity-50"
              >
                {isSending ? "Thinking..." : "Send"}
              </button>

              <button
                title="Add Agent"
                className="ml-3 text-[color:var(--orange)] hover:scale-110"
                onClick={onAddAgentClick}
              >
                <FaUserPlus />
              </button>
            </div>
          </div>

          {error && <p className="text-red-500 text-sm">❌ {error}</p>}
        </div>
      </main>
    </div>
  );
}
