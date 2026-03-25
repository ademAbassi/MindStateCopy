import React, { useState, useRef, useEffect, useCallback } from "react";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./FatooraAgent.css";

interface Message {
    role: "user" | "assistant";
    content: string;
}

interface CompanySettings {
    company_name: string;
    address: string;
    tax_id: string;
    phone: string;
    email: string;
    bank_name: string;
    bank_rib: string;
    default_payment_terms: string;
    default_vat_rate: number;
}

const DEFAULT_SETTINGS: CompanySettings = {
    company_name: "",
    address: "",
    tax_id: "",
    phone: "",
    email: "",
    bank_name: "",
    bank_rib: "",
    default_payment_terms: "Paiement \u00e0 30 jours",
    default_vat_rate: 19,
};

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
    const [showSettings, setShowSettings] = useState(false);
    const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);
    const [hasLogo, setHasLogo] = useState(false);
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const [settingsSaving, setSettingsSaving] = useState(false);
    const [settingsSaved, setSettingsSaved] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const logoInputRef = useRef<HTMLInputElement>(null);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, []);

    useEffect(() => {
        scrollToBottom();
    }, [messages, scrollToBottom]);

    // Load settings on mount
    useEffect(() => {
        if (!userId || !token) return;
        fetch(`/ai/api/fatoora/settings/${userId}`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((r) => r.json())
            .then((data) => {
                if (data.settings && Object.keys(data.settings).length > 0) {
                    setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
                }
                setHasLogo(data.has_logo || false);
                if (data.has_logo) {
                    setLogoPreview(`/ai/api/fatoora/settings/${userId}/logo?t=${Date.now()}`);
                }
            })
            .catch(() => {});
    }, [userId, token]);

    const handleSend = async (text?: string) => {
        const msg = (text || input).trim();
        if (!msg || isStreaming) return;

        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";

        const userMsg: Message = { role: "user", content: msg };
        setMessages((prev) => [...prev, userMsg]);
        setIsStreaming(true);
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
                        // skip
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

    // ── Settings handlers ───────────────────────────────

    const handleSaveSettings = async () => {
        if (!userId || !token) return;
        setSettingsSaving(true);
        try {
            await fetch(`/ai/api/fatoora/settings/${userId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(settings),
            });
            setSettingsSaved(true);
            setTimeout(() => setSettingsSaved(false), 2000);
        } catch (err) {
            console.error("[FatooraAgent] Save settings error:", err);
        } finally {
            setSettingsSaving(false);
        }
    };

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userId || !token) return;

        // Preview
        const reader = new FileReader();
        reader.onload = () => setLogoPreview(reader.result as string);
        reader.readAsDataURL(file);

        // Upload
        const form = new FormData();
        form.append("file", file);
        try {
            await fetch(`/ai/api/fatoora/settings/${userId}/logo`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: form,
            });
            setHasLogo(true);
        } catch (err) {
            console.error("[FatooraAgent] Logo upload error:", err);
        }
    };

    const handleDeleteLogo = async () => {
        if (!userId || !token) return;
        try {
            await fetch(`/ai/api/fatoora/settings/${userId}/logo`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
            setHasLogo(false);
            setLogoPreview(null);
        } catch (err) {
            console.error("[FatooraAgent] Delete logo error:", err);
        }
    };

    const updateField = (field: keyof CompanySettings, value: string | number) => {
        setSettings((prev) => ({ ...prev, [field]: value }));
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
                            Agent de facturation \u00e9lectronique — Tunisie
                        </div>
                    </div>
                    <span className="fatoora-beta-badge">Beta</span>
                </div>
                <button
                    className="fatoora-settings-btn"
                    onClick={() => setShowSettings(!showSettings)}
                    title="Param\u00e8tres entreprise"
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
                    </svg>
                </button>
            </div>

            {/* Settings panel (slide-over) */}
            {showSettings && (
                <>
                    <div className="fatoora-settings-backdrop" onClick={() => setShowSettings(false)} />
                    <div className="fatoora-settings-panel">
                        <div className="fatoora-settings-header">
                            <h3>Param\u00e8tres entreprise</h3>
                            <button className="fatoora-settings-close" onClick={() => setShowSettings(false)}>
                                &times;
                            </button>
                        </div>

                        <div className="fatoora-settings-body">
                            {/* Logo */}
                            <div className="fatoora-settings-section">
                                <label className="fatoora-settings-label">Logo de l'entreprise</label>
                                <div className="fatoora-logo-upload">
                                    {logoPreview ? (
                                        <div className="fatoora-logo-preview">
                                            <img src={logoPreview} alt="Logo" />
                                            <button className="fatoora-logo-delete" onClick={handleDeleteLogo}>
                                                &times;
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            className="fatoora-logo-upload-btn"
                                            onClick={() => logoInputRef.current?.click()}
                                        >
                                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                                <circle cx="8.5" cy="8.5" r="1.5" />
                                                <polyline points="21 15 16 10 5 21" />
                                            </svg>
                                            <span>Uploader votre logo</span>
                                        </button>
                                    )}
                                    <input
                                        ref={logoInputRef}
                                        type="file"
                                        accept="image/*"
                                        hidden
                                        onChange={handleLogoUpload}
                                    />
                                </div>
                            </div>

                            {/* Company info fields */}
                            <div className="fatoora-settings-section">
                                <label className="fatoora-settings-label">Raison sociale *</label>
                                <input
                                    className="fatoora-settings-input"
                                    value={settings.company_name}
                                    onChange={(e) => updateField("company_name", e.target.value)}
                                    placeholder="Ex: MindState AI SARL"
                                />
                            </div>

                            <div className="fatoora-settings-section">
                                <label className="fatoora-settings-label">Adresse *</label>
                                <input
                                    className="fatoora-settings-input"
                                    value={settings.address}
                                    onChange={(e) => updateField("address", e.target.value)}
                                    placeholder="Ex: Rue du Lac Windermere, Les Berges du Lac, Tunis"
                                />
                            </div>

                            <div className="fatoora-settings-section">
                                <label className="fatoora-settings-label">Matricule fiscal *</label>
                                <input
                                    className="fatoora-settings-input"
                                    value={settings.tax_id}
                                    onChange={(e) => updateField("tax_id", e.target.value)}
                                    placeholder="Ex: 1234567/A/M/000"
                                />
                            </div>

                            <div className="fatoora-settings-row">
                                <div className="fatoora-settings-section" style={{ flex: 1 }}>
                                    <label className="fatoora-settings-label">T\u00e9l\u00e9phone</label>
                                    <input
                                        className="fatoora-settings-input"
                                        value={settings.phone}
                                        onChange={(e) => updateField("phone", e.target.value)}
                                        placeholder="+216 XX XXX XXX"
                                    />
                                </div>
                                <div className="fatoora-settings-section" style={{ flex: 1 }}>
                                    <label className="fatoora-settings-label">Email</label>
                                    <input
                                        className="fatoora-settings-input"
                                        value={settings.email}
                                        onChange={(e) => updateField("email", e.target.value)}
                                        placeholder="facturation@societe.tn"
                                    />
                                </div>
                            </div>

                            <div className="fatoora-settings-row">
                                <div className="fatoora-settings-section" style={{ flex: 1 }}>
                                    <label className="fatoora-settings-label">Banque</label>
                                    <input
                                        className="fatoora-settings-input"
                                        value={settings.bank_name}
                                        onChange={(e) => updateField("bank_name", e.target.value)}
                                        placeholder="Ex: BIAT"
                                    />
                                </div>
                                <div className="fatoora-settings-section" style={{ flex: 1 }}>
                                    <label className="fatoora-settings-label">RIB</label>
                                    <input
                                        className="fatoora-settings-input"
                                        value={settings.bank_rib}
                                        onChange={(e) => updateField("bank_rib", e.target.value)}
                                        placeholder="XX XXX XXXXX XXXXXXXXXX XX"
                                    />
                                </div>
                            </div>

                            <div className="fatoora-settings-row">
                                <div className="fatoora-settings-section" style={{ flex: 1 }}>
                                    <label className="fatoora-settings-label">Conditions de paiement</label>
                                    <input
                                        className="fatoora-settings-input"
                                        value={settings.default_payment_terms}
                                        onChange={(e) => updateField("default_payment_terms", e.target.value)}
                                    />
                                </div>
                                <div className="fatoora-settings-section" style={{ flex: 0.5 }}>
                                    <label className="fatoora-settings-label">TVA par d\u00e9faut (%)</label>
                                    <input
                                        className="fatoora-settings-input"
                                        type="number"
                                        value={settings.default_vat_rate}
                                        onChange={(e) => updateField("default_vat_rate", parseFloat(e.target.value) || 19)}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="fatoora-settings-footer">
                            <button
                                className="fatoora-settings-save"
                                onClick={handleSaveSettings}
                                disabled={settingsSaving}
                            >
                                {settingsSaved ? "\u2705 Enregistr\u00e9 !" : settingsSaving ? "Enregistrement..." : "Enregistrer"}
                            </button>
                        </div>
                    </div>
                </>
            )}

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
