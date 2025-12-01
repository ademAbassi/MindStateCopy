import React, {
    useEffect,
    useRef,
    useState,
    KeyboardEvent,
    ChangeEvent,
} from "react";
import { FaUserPlus, FaPaperclip, FaTimes } from "react-icons/fa";
import { getAgents, sendMessage, getAgentsByUser } from "../../api/agents";
import { getConversationMessages } from "../../api/conversations";
import { getLLMs, getDefaultLLM, setDefaultLLM } from "../../api/llms";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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
    workspaceId?: string | null;
}

export default function ChatInterface({
    agentId: initialAgentId,
    onAddAgentClick,
    onSendFromDashboard,
    initialPrompt,
    conversationId,
    onConversationCreated,
    workspaceId,
}: ChatInterfaceProps) {
    const { userId, isAuthenticated } = useKeycloakUser();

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

    // @mention functionality
    const [showAgentDropdown, setShowAgentDropdown] = useState(false);
    const [mentionSearch, setMentionSearch] = useState("");
    const [mentionStartIndex, setMentionStartIndex] = useState(-1);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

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
        if (!isAuthenticated || !userId || !workspaceId) {
            setAgents([]);
            setSelectedAgent(null);
            return;
        }

        const fetchAgents = async () => {
            try {
                const raw = await getAgentsByUser(userId, workspaceId);
                const list = normalizeAgents(raw);
                setAgents(list);

                if (!initialAgentId && list.length > 0) {
                    setSelectedAgent(String(list[0].id));
                } else if (list.length === 0) {
                    setSelectedAgent(null);
                }
            } catch {
                setError("Erreur de chargement des agents.");
                setAgents([]);
                setSelectedAgent(null);
            }
        };

        fetchAgents();
    }, [initialAgentId, userId, isAuthenticated, workspaceId]);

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

    /* ------------------------ Download PDF ------------------------ */
    const handleDownloadPDF = async () => {
        const original = document.querySelector(".chat-pdf-target");
        if (!original) return;

        const cloneContainer = document.getElementById("pdf-clone");
        if (!cloneContainer) return;

        cloneContainer.innerHTML = "";
        const clone = original.cloneNode(true) as HTMLElement;

        // Remove animations and reset styles for PDF
        clone.querySelectorAll("*").forEach((el) => {
            const element = el as HTMLElement;
            element.style.animation = "none";
            element.style.transform = "none";
            element.style.transition = "none";
        });

        // Style the container
        (clone as HTMLElement).style.maxHeight = "none";
        (clone as HTMLElement).style.overflow = "visible";
        (clone as HTMLElement).style.padding = "10px";
        (clone as HTMLElement).style.background = "white";

        // Fix message bubbles for PDF
        clone.querySelectorAll(".message-bubble-modern").forEach((bubble) => {
            const el = bubble as HTMLElement;
            el.style.maxWidth = "100%";
            el.style.width = "auto";
            el.style.display = "block";
            el.style.boxShadow = "0 1px 3px rgba(0,0,0,0.1)";
            el.style.overflow = "visible";
            el.style.wordWrap = "break-word";
            el.style.whiteSpace = "normal";
        });

        // Fix message rows - allow natural flow
        clone.querySelectorAll(".message-row-modern").forEach((row) => {
            const el = row as HTMLElement;
            el.style.marginBottom = "12px";
            el.style.pageBreakInside = "auto"; // Allow breaking if needed
            el.style.display = "block";
        });

        // Fix text content
        clone.querySelectorAll(".message-text-modern").forEach((text) => {
            const el = text as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.overflow = "visible";
        });

        // Fix code blocks
        clone.querySelectorAll("pre").forEach((pre) => {
            const el = pre as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.overflow = "visible";
            el.style.maxWidth = "100%";
            el.style.fontSize = "10px";
            el.style.padding = "8px";
            el.style.pageBreakInside = "auto";
        });

        clone.querySelectorAll("code").forEach((code) => {
            const el = code as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.fontSize = "10px";
        });

        // Fix tables
        clone.querySelectorAll("table").forEach((table) => {
            const el = table as HTMLElement;
            el.style.width = "100%";
            el.style.fontSize = "9px";
            el.style.pageBreakInside = "auto";
        });

        clone.querySelectorAll("th, td").forEach((cell) => {
            const el = cell as HTMLElement;
            el.style.padding = "6px 8px";
            el.style.fontSize = "9px";
        });

        cloneContainer.appendChild(clone);

        const opt = {
            margin: 10,
            filename: `conversation-${activeConversationId || 'chat'}.pdf`,
            image: { 
                type: 'jpeg' as "jpeg" | "png" | "webp" | undefined,
                quality: 0.95 
            },
            html2canvas: { 
                scale: 1.5,
                useCORS: true,
                logging: false,
                letterRendering: true,
                allowTaint: false,
                backgroundColor: '#ffffff',
                windowWidth: 800,
            },
            jsPDF: { 
                unit: "mm", 
                format: "a4", 
                orientation: "portrait" as "portrait" | "landscape" | undefined,
            },
            pagebreak: { 
                mode: 'css',
                avoid: ['.message-row-modern']
            }
        };

        try {
            await html2pdf().set(opt).from(clone).save();
        } catch (error) {
            console.error("Error generating PDF:", error);
            setError("Erreur lors de la génération du PDF");
        } finally {
            cloneContainer.innerHTML = "";
        }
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

    /* ------------------------ File Upload ------------------------ */
    const handleFileUploadClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        const file = files[0];
        setSelectedFile(file);
        console.log("Fichier sélectionné:", file.name);

        e.target.value = "";
    };

    const removeFile = () => {
        setSelectedFile(null);
    };

    /* ------------------------ @Mention Functionality ------------------------ */
    const handleInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        const cursorPos = e.target.selectionStart || 0;

        setInput(value);

        // Auto-resize textarea
        if (inputRef.current) {
            inputRef.current.style.height = 'auto';
            inputRef.current.style.height = inputRef.current.scrollHeight + 'px';
        }

        // Detect @ symbol
        const textBeforeCursor = value.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf("@");

        if (lastAtIndex !== -1) {
            const afterAt = textBeforeCursor.slice(lastAtIndex + 1);
            
            // Only show dropdown if there's no space after @
            if (!afterAt.includes(" ")) {
                setMentionSearch(afterAt.toLowerCase());
                setMentionStartIndex(lastAtIndex);
                setShowAgentDropdown(true);
            } else {
                setShowAgentDropdown(false);
            }
        } else {
            setShowAgentDropdown(false);
        }
    };

    const selectAgent = (agent: Agent) => {
        const before = input.slice(0, mentionStartIndex);
        const after = input.slice(mentionStartIndex + mentionSearch.length + 1);
        const agentName = agent.name || `Agent ${agent.id}`;
        
        setInput(`${before}@${agentName} ${after}`);
        setSelectedAgent(String(agent.id));
        setShowAgentDropdown(false);
        setMentionSearch("");
        
        inputRef.current?.focus();
    };

    const filteredAgents = agents.filter((agent) =>
        (agent.name || `Agent ${agent.id}`)
            .toLowerCase()
            .includes(mentionSearch)
    );

    /* ----------------------------- Send Message ----------------------------- */
    const handleSend = async (promptOverride?: string) => {
        if (!workspaceId) {
            setError("Veuillez d'abord sélectionner un espace de travail.");
            return;
        }
        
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
        setSelectedFile(null);
        setIsSending(true);
        setIsAssistantTyping(true);
        setError(null);

        try {
            const res = await sendMessage(
                selectedAgent,
                userId,
                textToSend,
                selectedLLM,
                activeConversationId,
                workspaceId || null,
                selectedFile   // <-- REQUIRED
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

    const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        // Allow Shift+Enter for new line
        if (e.key === "Enter" && !e.shiftKey && !isSending && !showAgentDropdown) {
            e.preventDefault(); // Prevent new line
            handleSend();
        }
        
        if (e.key === "Escape" && showAgentDropdown) {
            setShowAgentDropdown(false);
        }
    };

    /* ----------------------------------- UI ----------------------------------- */
    return (
        <div className="chat-interface-modern">
            <div className="chat-main-modern">
                <div className="chat-container-modern">
                    
                    {/* Header with Download Button */}
                    {activeConversationId && (
                        <div className="chat-header-modern">
                            <button className="download-btn" onClick={handleDownloadPDF}>
                                <span className="download-icon">📄</span>
                                Télécharger PDF
                            </button>
                        </div>
                    )}

                    {/* Messages Area */}
                    <div className="messages-wrapper-modern">
                        <div className="messages-container-modern chat-pdf-target">
                            {messages.length === 0 ? (
                                <div className="empty-state-modern">
                                    <div className="empty-icon">💬</div>
                                    <h3 className="empty-title">Commencez une conversation</h3>
                                    <p className="empty-text">
                                        Sélectionnez un agent et tapez @ pour voir vos agents disponibles
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {messages.map((msg, idx) => (
                                        <div
                                            key={idx}
                                            className={`message-row-modern ${
                                                msg.from === "user"
                                                    ? "message-row-user-modern"
                                                    : "message-row-assistant-modern"
                                            }`}
                                        >
                                            <div
                                                className={`message-bubble-modern ${
                                                    msg.from === "user"
                                                        ? "message-user-modern"
                                                        : "message-assistant-modern"
                                                }`}
                                            >
                                                <div className="message-text-modern">
                                                    {msg.from === "assistant" ? (
                                                        <ReactMarkdown 
                                                            remarkPlugins={[remarkGfm]}
                                                            components={{
                                                                table: ({node, ...props}) => (
                                                                    <div className="table-wrapper-modern">
                                                                        <table {...props} />
                                                                    </div>
                                                                ),
                                                            }}
                                                        >
                                                            {msg.text}
                                                        </ReactMarkdown>
                                                    ) : (
                                                        msg.text
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}

                                    {isAssistantTyping && (
                                        <div className="message-row-modern message-row-assistant-modern">
                                            <div className="message-bubble-modern message-assistant-modern">
                                                <div className="typing-indicator-modern">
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

                    {/* Input Section */}
                    <div className="input-section-modern">
                        {error && (
                            <div className="error-banner-modern">
                                <span className="error-icon-modern">⚠️</span>
                                <span className="error-text-modern">{error}</span>
                            </div>
                        )}

                        {/* Selectors Row */}
                        <div className="selectors-row-modern">
                            <div className="selector-group-modern">
                                <label className="selector-label-modern">Agent</label>
                                <select
                                    value={selectedAgent || ""}
                                    onChange={(e) => setSelectedAgent(e.target.value)}
                                    className="selector-modern"
                                >
                                    {agents.length > 0 ? (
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

                            <div className="selector-group-modern">
                                <label className="selector-label-modern">Modèle</label>
                                <select
                                    value={selectedLLM || ""}
                                    onChange={(e) => handleLLMChange(e.target.value)}
                                    className="selector-modern"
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
                        </div>

                        {/* Input Box */}
                        <div className="input-box-modern">
                            {selectedFile && (
                                <div className="file-preview-modern">
                                    <span className="file-name-modern">📎 {selectedFile.name}</span>
                                    <button
                                        onClick={removeFile}
                                        className="file-remove-modern"
                                        type="button"
                                    >
                                        <FaTimes />
                                    </button>
                                </div>
                            )}

                            <div className="input-wrapper-modern">
                                <textarea
                                    ref={inputRef}
                                    placeholder={
                                        selectedAgent
                                            ? "Tapez votre message... (utilisez @ pour mentionner un agent)"
                                            : "Sélectionnez un agent pour commencer"
                                    }
                                    value={input}
                                    onChange={handleInputChange}
                                    onKeyDown={handleInputKeyDown}
                                    className="message-input-modern"
                                    disabled={isSending || agents.length === 0}
                                    rows={1}
                                />

                                {/* @Mention Dropdown */}
                                {showAgentDropdown && filteredAgents.length > 0 && (
                                    <div className="agent-dropdown-modern">
                                        {filteredAgents.map((agent) => (
                                            <div
                                                key={String(agent.id)}
                                                className="agent-dropdown-item-modern"
                                                onClick={() => selectAgent(agent)}
                                            >
                                                <span className="agent-avatar-modern">
                                                    {(agent.name || `Agent ${agent.id}`)[0].toUpperCase()}
                                                </span>
                                                <span className="agent-name-modern">
                                                    {agent.name || `Agent ${agent.id}`}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="input-actions-modern">
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        style={{ display: "none" }}
                                        accept=".txt,.pdf,.doc,.docx,.jpg,.jpeg,.png,.csv"
                                    />

                                    <button
                                        title="Joindre un fichier"
                                        className="icon-button-modern"
                                        type="button"
                                        onClick={handleFileUploadClick}
                                        disabled={isSending}
                                    >
                                        <FaPaperclip />
                                    </button>

                                    <button
                                        title="Ajouter un agent"
                                        className="icon-button-modern"
                                        type="button"
                                        onClick={onAddAgentClick}
                                        disabled={isSending}
                                    >
                                        <FaUserPlus />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleSend()}
                                        disabled={!input.trim() || isSending || !selectedAgent}
                                        className="send-button-modern"
                                    >
                                        {isSending ? (
                                            <>
                                                <div className="spinner-modern"></div>
                                                <span>Envoi...</span>
                                            </>
                                        ) : (
                                            <>
                                                <svg
                                                    className="send-icon-modern"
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
                                                <span>Envoyer</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                            
                            <div className="input-hint-modern">
                                <span className="hint-text-modern">
                                    Appuyez sur <kbd>Entrée</kbd> pour envoyer, <kbd>Shift + Entrée</kbd> pour une nouvelle ligne
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Invisible cloned content for PDF */}
            <div
                id="pdf-clone"
                style={{
                    position: "absolute",
                    left: "-99999px",
                    top: 0,
                    width: "800px",
                }}
            ></div>
        </div>
    );
}