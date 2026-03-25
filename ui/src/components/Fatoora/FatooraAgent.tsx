import React, { useState, useRef, useEffect, useCallback } from "react";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./FatooraAgent.css";

interface Message {
    role: "user" | "assistant";
    content: string;
}

const SUGGESTIONS = [
    { icon: "\uD83E\uDDFE", text: "Cr\u00e9e une facture pour un client tunisien" },
    { icon: "\u2705", text: "V\u00e9rifie la conformit\u00e9 d'une facture" },
    { icon: "\uD83D\uDCC4", text: "G\u00e9n\u00e8re le XML TEIF d'une facture" },
    { icon: "\uD83C\uDDF9\uD83C\uDDF3", text: "Explique les obligations e-facturation en Tunisie" },
];

const FatooraAgent: React.FC = () => {
    const { userId, token } = useKeycloakUser();
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [isStreaming, setIsStreaming] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, []);

    useEffect(() => {
        scrollToBottom();
    }, [messages, scrollToBottom]);

    const handleSend = async (text?: string) => {
        const msg = (text || input).trim();
        if (!msg || isStreaming) return;

        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";

        const userMsg: Message = { role: "user", content: msg };
        setMessages((prev) => [...prev, userMsg]);
        setIsStreaming(true);

        // Add empty assistant message for streaming
        setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

        try {
            const res = await fetch("/ai/api/fatoora/chat", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    message: msg,
                    user_id: userId || "",
                    model: "Qwen/Qwen3-30B-A3B-Instruct-2507",
                }),
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const reader = res.body?.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (reader) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() || "";

                for (const line of lines) {
                    if (!line.trim()) continue;
                    try {
                        const data = JSON.parse(line);
                        if (data.type === "stream" && data.content) {
                            setMessages((prev) => {
                                const updated = [...prev];
                                const last = updated[updated.length - 1];
                                if (last?.role === "assistant") {
                                    last.content += data.content;
                                }
                                return [...updated];
                            });
                        }
                    } catch {
                        // skip malformed lines
                    }
                }
            }
        } catch (err) {
            console.error("[FatooraAgent] Error:", err);
            setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last?.role === "assistant" && !last.content) {
                    last.content = "Erreur de connexion. Veuillez r\u00e9essayer.";
                }
                return [...updated];
            });
        } finally {
            setIsStreaming(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value);
        const ta = e.target;
        ta.style.height = "auto";
        ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
    };

    return (
        <div className="fatoora-container">
            {/* Header */}
            <div className="fatoora-header">
                <div className="fatoora-header-left">
                    <div className="fatoora-logo">{"\uD83E\uDDFE"}</div>
                    <div>
                        <div className="fatoora-header-title">Fatoora AI</div>
                        <div className="fatoora-header-subtitle">
                            Agent de facturation \u00e9lectronique \u2014 Tunisie
                        </div>
                    </div>
                    <span className="fatoora-beta-badge">Beta</span>
                </div>
            </div>

            {/* Messages */}
            <div className="fatoora-messages">
                {messages.length === 0 ? (
                    <div className="fatoora-empty">
                        <div className="fatoora-empty-icon">{"\uD83E\uDDFE"}</div>
                        <h2>Fatoora AI</h2>
                        <p>
                            Votre assistant intelligent de facturation \u00e9lectronique
                            conforme aux normes tunisiennes (TEIF / El Fatoora / TTN).
                        </p>
                        <div className="fatoora-suggestions">
                            {SUGGESTIONS.map((s, i) => (
                                <button
                                    key={i}
                                    className="fatoora-suggestion-chip"
                                    onClick={() => handleSend(s.text)}
                                >
                                    <span className="fatoora-suggestion-icon">{s.icon}</span>
                                    <span className="fatoora-suggestion-text">{s.text}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    messages.map((msg, idx) => (
                        <div key={idx} className={`fatoora-msg-row ${msg.role}`}>
                            {msg.role === "assistant" && (
                                <div className="fatoora-msg-avatar">{"\uD83E\uDDFE"}</div>
                            )}
                            <div className={`fatoora-msg-bubble ${msg.role}`}>
                                {msg.role === "assistant" ? (
                                    <>
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {msg.content}
                                        </ReactMarkdown>
                                        {isStreaming && idx === messages.length - 1 && (
                                            <span className="fatoora-cursor" />
                                        )}
                                    </>
                                ) : (
                                    msg.content
                                )}
                            </div>
                        </div>
                    ))
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="fatoora-input-area">
                <div className="fatoora-input-box">
                    <textarea
                        ref={textareaRef}
                        className="fatoora-textarea"
                        value={input}
                        onChange={handleTextareaInput}
                        onKeyDown={handleKeyDown}
                        placeholder="D\u00e9crivez votre facture ou posez une question fiscale..."
                        rows={1}
                        disabled={isStreaming}
                    />
                    <button
                        className="fatoora-send-btn"
                        onClick={() => handleSend()}
                        disabled={!input.trim() || isStreaming}
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="22" y1="2" x2="11" y2="13" />
                            <polygon points="22 2 15 22 11 13 2 9 22 2" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FatooraAgent;
