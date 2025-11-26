import React, {
    useEffect,
    useRef,
    useState,
    KeyboardEvent,
} from "react";
import {FaUserPlus} from "react-icons/fa";
import {getAgents, sendMessage} from "../../api/agents";
import {getConversationMessages} from "../../api/conversations";
import {getLLMs, getDefaultLLM, setDefaultLLM} from "../../api/llms";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";

import "./ChatInterface.css";

interface Message {
    from: "user" | "assistant";
    text: string;
}

interface Agent {
    id: string | number;
    name?: string;
}

interface LLM {
    id: string;
    name?: string;
    provider?: string;
    description?: string;
}

interface LLMListResponse {
    llms: LLM[];
}

interface DefaultLLMResponse {
    id: string;
    name?: string;
}

interface ChatInterfaceProps {
    agentId?: number | string | null;
    onAddAgentClick?: () => void;
    onSendFromDashboard?: (agentId: string | number, prompt: string) => void;
    initialPrompt?: string;
    conversationId?: string | null;
    onConversationCreated?: (id: string) => void;
}

export default function ChatInterface({
                                          agentId: initialAgentId,
                                          onAddAgentClick,
                                          onSendFromDashboard,
                                          initialPrompt,
                                          conversationId,
                                          onConversationCreated,
                                      }: ChatInterfaceProps) {
    const [agents, setAgents] = useState<Agent[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<string | null>(
        initialAgentId ? String(initialAgentId) : null
    );

    const [llms, setLlms] = useState<LLM[]>([]);
    const [selectedLLM, setSelectedLLM] = useState<string | null>(null);

    const [messages, setMessages] = useState<Message[]>([]);
    const [isAssistantTyping, setIsAssistantTyping] = useState(false);
    const [input, setInput] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeConversationId, setActiveConversationId] = useState<string | null>(
        conversationId || null
    );

    const {userId} = useKeycloakUser();
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    // Normalize agents from different API shapes
    const normalizeAgents = (data: any): Agent[] => {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.agents)) return data.agents;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    };

    /* --------------------------- Load conversation messages --------------------------- */
    useEffect(() => {
        let isMounted = true;

        const loadConversationMessages = async () => {
            if (!conversationId) {
                if (isMounted) setMessages([]);
                return;
            }

            try {
                const data = await getConversationMessages(conversationId);
                if (!isMounted) return;

                const backendMessages = data.messages || [];
                const mapped: Message[] = backendMessages.flatMap((m: any) => {
                    const result: Message[] = [];
                    if (m.user_entry) {
                        result.push({from: "user", text: m.user_entry});
                    }
                    if (m.assistant_entry) {
                        result.push({from: "assistant", text: m.assistant_entry});
                    }
                    return result;
                });

                setMessages(mapped);

                if (data.agent_id) {
                    setSelectedAgent(String(data.agent_id));
                }
            } catch {
                if (isMounted) {
                    setError("Impossible de charger cette conversation.");
                }
            }
        };

        loadConversationMessages();

        return () => {
            isMounted = false;
        };
    }, [conversationId]);

    /* ------------------------------- Load agents ------------------------------- */
    useEffect(() => {
        let isMounted = true;

        const fetchAgents = async () => {
            try {
                const raw = await getAgents();
                if (!isMounted) return;

                const list = normalizeAgents(raw);
                setAgents(list);

                if (!initialAgentId && list.length > 0) {
                    setSelectedAgent(String(list[0].id));
                }
            } catch {
                if (isMounted) {
                    setError("Erreur de chargement des agents.");
                }
            }
        };

        fetchAgents();

        return () => {
            isMounted = false;
        };
    }, [initialAgentId]);

    /* -------------------------------- Load LLMs -------------------------------- */
    useEffect(() => {
        let isMounted = true;

        const loadLLMs = async () => {
            try {
                const data: LLMListResponse = await getLLMs();
                if (!isMounted) return;

                setLlms(data.llms || []);
            } catch {
                // Silent fail – avoid leaking backend details
            }
        };

        loadLLMs();

        return () => {
            isMounted = false;
        };
    }, []);

    /* ------------------------- Load default selected LLM ------------------------ */
    useEffect(() => {
        let isMounted = true;

        const loadDefaultLLM = async () => {
            try {
                const def: DefaultLLMResponse = await getDefaultLLM();
                if (!isMounted) return;

                setSelectedLLM(def.id);
            } catch {
                // Silent fail – we just leave selectedLLM null
            }
        };

        loadDefaultLLM();

        return () => {
            isMounted = false;
        };
    }, []);

    /* --------------------------- Save LLM when changed -------------------------- */
    const handleLLMChange = async (newLLM: string) => {
        setSelectedLLM(newLLM);

        try {
            await setDefaultLLM({
                scope: "global",
                scope_id: "global",
                model: newLLM,
            });
        } catch (e) {
            console.error("Cannot update default LLM");
        }
    };

    /* ---------------------- Keep active conversation in sync --------------------- */
    useEffect(() => {
        setActiveConversationId(conversationId || null);
    }, [conversationId]);

    /* ---------------------------- Auto-scroll on new msg ------------------------- */
    useEffect(() => {
        if (messages.length > 0) {
            messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
        }
    }, [messages]);

    /* ---------------------- Handle initial prompt (dashboard) -------------------- */
    const [initialPromptSent, setInitialPromptSent] = useState(false);
    useEffect(() => {
        if (!initialPrompt || !selectedAgent || initialPromptSent) return;
        setInitialPromptSent(true);
        void handleSend(initialPrompt);
    }, [initialPrompt, selectedAgent, initialPromptSent]);

    /* ------------------------------- Send message -------------------------------- */
    const handleSend = async (promptOverride?: string) => {
        const textToSend = promptOverride ?? input;
        if (!textToSend.trim() || !selectedAgent) return;

        if (!userId) {
            setError("Utilisateur non authentifié.");
            return;
        }
        if (!selectedLLM) {
            setError("Modèle LLM non chargé.");
            return;
        }

        const userMsg: Message = {from: "user", text: textToSend};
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
                selectedLLM, // <-- MUST SEND MODEL
                activeConversationId
            );

            const aiResponse: string =
                res.reply || res.message || "L'agent n'a pas fourni de réponse.";

            if (!activeConversationId && res.conversation_id) {
                setActiveConversationId(res.conversation_id);
                if (onConversationCreated) {
                    onConversationCreated(res.conversation_id);
                }
            }

            setMessages((prev) => [
                ...prev,
                {from: "assistant", text: aiResponse},
            ]);

            if (onSendFromDashboard && promptOverride) {
                onSendFromDashboard(selectedAgent, textToSend);
            }
        } catch (err: any) {
            setError(err?.message || "Erreur lors de l'envoi du message.");
        } finally {
            setIsSending(false);
            setIsAssistantTyping(false);
        }
    };

    const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" && !isSending) {
            void handleSend();
        }
    };

    /* ----------------------------------- UI ------------------------------------ */
    return (
        <div className="chat-interface">
            <main className="chat-main">
                <div className="chat-container">
                    {/* Messages Area */}
                    <div className="messages-wrapper">
                        <div className="messages-container">
                            {messages.length === 0 ? (
                                <div className="empty-state">
                                    <h3 className="empty-state-title">
                                        Commencez une conversation
                                    </h3>
                                    <p className="empty-state-text">
                                        Sélectionnez un agent, éventuellement un modèle LLM,
                                        puis envoyez votre premier message pour démarrer la discussion.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {messages.map((msg, idx) => (
                                        <div
                                            key={idx}
                                            className={`message-row ${
                                                msg.from === "user"
                                                    ? "message-row-user"
                                                    : "message-row-assistant"
                                            }`}
                                        >
                                            <div
                                                className={`message-bubble ${
                                                    msg.from === "user"
                                                        ? "message-user"
                                                        : "message-assistant"
                                                }`}
                                            >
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
                                                    <span/>
                                                    <span/>
                                                    <span/>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    <div ref={messagesEndRef}/>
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
                                                <option
                                                    key={String(agent.id)}
                                                    value={String(agent.id)}
                                                >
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

                                {/* LLM Selector */}
                                <div className="agent-selector-wrapper">
                                    <label className="agent-label">Model</label>
                                    <select
                                        value={selectedLLM || ""}
                                        onChange={(e) => handleLLMChange(e.target.value)}
                                        className="agent-select"
                                    >
                                        {Array.isArray(llms) && llms.length > 0 ? (
                                            llms.map((llm) => (
                                                <option key={llm.id} value={llm.id}>
                                                    {llm.name ?? llm.id}
                                                </option>
                                            ))
                                        ) : (
                                            <option value="" disabled>
                                                Aucun modèle disponible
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
                                        onKeyDown={handleInputKeyDown}
                                        className="message-input"
                                        disabled={agents.length === 0 || isSending}
                                    />
                                </div>

                                {/* Action Buttons */}
                                <div className="action-buttons">
                                    <button
                                        title="Ajouter un agent"
                                        className="icon-button"
                                        type="button"
                                        onClick={onAddAgentClick}
                                    >
                                        <FaUserPlus/>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => void handleSend()}
                                        disabled={agents.length === 0 || !input.trim() || isSending}
                                        className="send-button"
                                    >
                                        {isSending ? (
                                            <>
                                                <span className="spinner"/>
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
