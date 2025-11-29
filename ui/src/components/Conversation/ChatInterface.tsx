import React, {
    useEffect,
    useRef,
    useState,
    KeyboardEvent,
    ChangeEvent,
} from "react";
import { FaUserPlus, FaPaperclip } from "react-icons/fa";
import { getAgents, sendMessage,getAgentsByUser } from "../../api/agents";
import { getConversationMessages } from "../../api/conversations";
import { getLLMs, getDefaultLLM, setDefaultLLM } from "../../api/llms";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import html2pdf from "html2pdf.js";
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
}

interface LLMListResponse {
    llms: LLM[];
}

interface DefaultLLMResponse {
    id: string;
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
    const { userId,isAuthenticated } = useKeycloakUser();

    const [agents, setAgents] = useState<Agent[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<string | null>(
        initialAgentId ? String(initialAgentId) : null
    );

    const [llms, setLlms] = useState<LLM[]>([]);
    const [selectedLLM, setSelectedLLM] = useState<string | null>(null);

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isAssistantTyping, setIsAssistantTyping] = useState(false);

    const [activeConversationId, setActiveConversationId] = useState<string | null>(
        conversationId || null
    );

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    /** Normalize agent API formats */
    const normalizeAgents = (data: any): Agent[] => {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.agents)) return data.agents;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    };

    /* ----------------------- Load conversation messages ----------------------- */
    useEffect(() => {
        const load = async () => {
            if (!conversationId || !userId) {
                setMessages([]);
                return;
            }

            try {
                const data = await getConversationMessages(conversationId, userId);

                const mapped = (data.messages || []).flatMap((m: any) => {
                    const out: Message[] = [];
                    if (m.user_entry) out.push({ from: "user", text: m.user_entry });
                    if (m.assistant_entry)
                        out.push({ from: "assistant", text: m.assistant_entry });
                    return out;
                });

                setMessages(mapped);

                if (data.agent_id) setSelectedAgent(String(data.agent_id));
            } catch {
                setError("Impossible de charger cette conversation.");
            }
        };

        load();
    }, [conversationId, userId]);

    /* ---------------------------- Load Agents ---------------------------- */
    useEffect(() => {
        if (!isAuthenticated || !userId) return;
        const fetchAgents = async () => {
            try {
                const raw = await getAgentsByUser(userId);
                const list = normalizeAgents(raw);
                setAgents(list);

                if (!initialAgentId && list.length > 0)
                    setSelectedAgent(String(list[0].id));
            } catch {
                setError("Erreur de chargement des agents.");
            }
        };

        fetchAgents();
    }, [initialAgentId, userId, isAuthenticated]);

    /* ----------------------------- Load LLMs ----------------------------- */
    useEffect(() => {
        const loadLLMs = async () => {
            try {
                const data: LLMListResponse = await getLLMs();
                setLlms(data.llms || []);
            } catch {}
        };

        loadLLMs();
    }, []);

    /* ---------------------- Load default LLM ---------------------- */
    useEffect(() => {
        const load = async () => {
            try {
                const def: DefaultLLMResponse = await getDefaultLLM();
                setSelectedLLM(def.id);
            } catch {}
        };

        load();
    }, []);

    const handleLLMChange = async (newLLM: string) => {
        setSelectedLLM(newLLM);

        try {
            await setDefaultLLM({
                scope: "global",
                scope_id: "global",
                model: newLLM,
            });
        } catch {}
    };
    //download PDF function
   const handleDownloadPDF = async () => {
    const original = document.querySelector(".chat-pdf-target");
    if (!original) return;

    // 1. Clone the chat container
    const cloneContainer = document.getElementById("pdf-clone");
    if (!cloneContainer) return;

    cloneContainer.innerHTML = ""; // reset
    const clone = original.cloneNode(true) as HTMLElement;

    // Remove animations that break html2canvas
    clone.querySelectorAll("*").forEach(el => {
        (el as HTMLElement).style.animation = "none";
        (el as HTMLElement).style.transform = "none";
        (el as HTMLElement).style.transition = "none";
    });

    // Remove scrolling
    (clone as HTMLElement).style.maxHeight = "none";
    (clone as HTMLElement).style.overflow = "visible";

    cloneContainer.appendChild(clone);

    // 2. Generate PDF from the clone
    const opt: any = {
        margin: 10,
        filename: `conversation-${activeConversationId}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"] }
    };

    await html2pdf().set(opt).from(clone).save();

    // 3. Cleanup
    cloneContainer.innerHTML = "";
};



    /* ------------------------ Auto scroll to bottom ------------------------ */
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    /* ------------------------ Auto send initial prompt ------------------------ */
    useEffect(() => {
        if (initialPrompt && selectedAgent) {
            handleSend(initialPrompt);
        }
    }, [initialPrompt, selectedAgent]);

    /* ------------------------ Gestion de l'upload ------------------------ */
    const handleFileUploadClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        const file = files[0];
        console.log("Fichier sélectionné:", file.name);
        // Ici vous pouvez gérer l'upload du fichier
        // Par exemple : uploadFile(file, selectedAgent, userId);

        // Réinitialiser l'input pour permettre la sélection du même fichier
        e.target.value = "";
    };

    /* ----------------------------- Send Message ----------------------------- */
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

        setMessages((prev) => [...prev, { from: "user", text: textToSend }]);
        setInput("");
        setIsSending(true);
        setIsAssistantTyping(true);
        setError(null);

        try {
            const res = await sendMessage(
                selectedAgent,
                userId,
                textToSend,
                selectedLLM, // <-- MUST SEND MODEL
                activeConversationId
            );

            if (!activeConversationId && res.conversation_id) {
                setActiveConversationId(res.conversation_id);
                onConversationCreated?.(res.conversation_id);
            }

            const aiResponse =
                res.reply || res.message || "L'agent n'a pas fourni de réponse.";

            setMessages((prev) => [
                ...prev,
                { from: "assistant", text: aiResponse },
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
        if (e.key === "Enter" && !isSending) handleSend();
    };

    /* ----------------------------------- UI ----------------------------------- */
    return (
        <div className="chat-interface ">
            <main className="chat-main">
                <div className="chat-container">
                    <div className="chat-header-actions">
    {activeConversationId && (
        <button className="download-btn" onClick={handleDownloadPDF}>
            📄 Télécharger PDF
        </button>
    )}
</div>
                    {/* ------------------------- MESSAGE LIST ------------------------- */}
                    <div className="messages-wrapper">
                        <div className="messages-container chat-pdf-target">
                            {messages.length === 0 ? (
                                <div className="empty-state">
                                    <h3 className="empty-state-title">Commencez une conversation</h3>
                                    <p className="empty-state-text">
                                        Sélectionnez un agent et un modèle LLM, puis envoyez un message.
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
                                                    <span />
                                                    <span />
                                                    <span />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div ref={messagesEndRef} />
                                </>
                            )}
                        </div>
                    </div>

                    {/* ------------------------- INPUT AREA ------------------------- */}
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
                                        {agents.length > 0 ? (
                                            agents.map((agent) => (
                                                <option key={String(agent.id)} value={String(agent.id)}>
                                                    {agent.name ?? `Agent ${agent.id}`}
                                                </option>
                                            ))
                                        ) : (
                                            <option value="" disabled>Aucun agent disponible</option>
                                        )}
                                    </select>
                                </div>

                                {/* LLM Selector */}
                                <div className="agent-selector-wrapper">
                                    <label className="agent-label">Modele</label>
                                    <select
                                        value={selectedLLM || ""}
                                        onChange={(e) => handleLLMChange(e.target.value)}
                                        className="agent-select"
                                    >
                                        {llms.length > 0 ? (
                                            llms.map((llm) => (
                                                <option key={llm.id} value={llm.id}>
                                                    {llm.name ?? llm.id}
                                                </option>
                                            ))
                                        ) : (
                                            <option disabled>Aucun modèle disponible</option>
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
                                        disabled={isSending || agents.length === 0}
                                    />
                                </div>

                                {/* Input file caché */}
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileChange}
                                    style={{ display: 'none' }}
                                    accept=".txt,.pdf,.doc,.docx,.jpg,.jpeg,.png,.csv"
                                />

                                {/* Buttons */}
                                <div className="action-buttons">
                                    <button
                                        title="Ajouter un agent"
                                        className="icon-button"
                                        type="button"
                                        onClick={onAddAgentClick}
                                    >
                                        <FaUserPlus />
                                    </button>

                                    {/* Bouton Upload Fichier */}
                                    <button
                                        title="Joindre un fichier"
                                        className="icon-button"
                                        type="button"
                                        onClick={handleFileUploadClick}
                                    >
                                        <FaPaperclip />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleSend()}
                                        disabled={!input.trim() || isSending}
                                        className="send-button"
                                    >
                                        {isSending ? (
                                            <>
                                                <span className="spinner" /> Envoi...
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
            {/* Invisible cloned content for PDF */}
<div id="pdf-clone" style={{ 
    position: "absolute",
    left: "-99999px",
    top: 0,
    width: "800px"
}}></div>
        </div>
    );
}