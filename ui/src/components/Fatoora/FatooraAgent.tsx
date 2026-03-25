import React, { useState, useRef, useEffect, useCallback } from "react";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./FatooraAgent.css";

// ── Types ───────────────────────────────────────────────

interface Message { role: "user" | "assistant"; content: string; }

interface CompanySettings {
    company_name: string; address: string; tax_id: string;
    phone: string; email: string; bank_name: string; bank_rib: string;
    default_payment_terms: string; default_vat_rate: number;
}

type TabKey = "dashboard" | "chat" | "documents" | "treasury" | "reporting" | "settings";
type DocType = "facture" | "bon_commande" | "bon_livraison" | "devis";

interface DocEntry {
    id: string; type: DocType; number: string; client: string;
    amount: number; status: "draft" | "sent" | "paid" | "overdue";
    date: string;
}

interface TreasuryEntry {
    id: string; label: string; amount: number; type: "in" | "out";
    date: string; invoice_ref?: string;
}

// ── Constants ───────────────────────────────────────────

const DEFAULT_SETTINGS: CompanySettings = {
    company_name: "", address: "", tax_id: "", phone: "", email: "",
    bank_name: "", bank_rib: "", default_payment_terms: "Paiement à 30 jours", default_vat_rate: 19,
};

const DOC_TYPE_LABELS: Record<DocType, { label: string; icon: string; color: string }> = {
    facture: { label: "Facture", icon: "🧾", color: "#059669" },
    bon_commande: { label: "Bon de commande", icon: "📦", color: "#7c3aed" },
    bon_livraison: { label: "Bon de livraison", icon: "🚚", color: "#2563eb" },
    devis: { label: "Devis", icon: "📋", color: "#d97706" },
};

const CHAT_SUGGESTIONS = [
    { icon: "🧾", text: "Crée une facture pour un client" },
    { icon: "📦", text: "Génère un bon de commande" },
    { icon: "🚚", text: "Prépare un bon de livraison" },
    { icon: "📋", text: "Rédige un devis professionnel" },
    { icon: "🇹🇳", text: "Explique la e-facturation en Tunisie" },
    { icon: "📄", text: "Génère le XML TEIF conforme" },
];

const CHATBOT_QUICK_QUESTIONS = [
    "Mon chiffre d'affaires",
    "Factures en retard",
    "Solde trésorerie",
    "Dernières commandes",
];

// ── Demo data (replaced by API in production) ───────────

const DEMO_DOCS: DocEntry[] = [
    { id: "1", type: "facture", number: "FA-2026-001", client: "TechVision SARL", amount: 5950, status: "paid", date: "2026-03-20" },
    { id: "2", type: "facture", number: "FA-2026-002", client: "DataFlow SA", amount: 12400, status: "sent", date: "2026-03-22" },
    { id: "3", type: "bon_commande", number: "BC-2026-001", client: "InnoSoft Tunisia", amount: 8200, status: "draft", date: "2026-03-24" },
    { id: "4", type: "devis", number: "DV-2026-003", client: "MedTech Plus", amount: 15000, status: "sent", date: "2026-03-23" },
    { id: "5", type: "bon_livraison", number: "BL-2026-001", client: "TechVision SARL", amount: 5950, status: "sent", date: "2026-03-21" },
    { id: "6", type: "facture", number: "FA-2026-003", client: "GreenEnergy TN", amount: 3200, status: "overdue", date: "2026-03-10" },
];

const DEMO_TREASURY: TreasuryEntry[] = [
    { id: "1", label: "Paiement TechVision SARL", amount: 5950, type: "in", date: "2026-03-22", invoice_ref: "FA-2026-001" },
    { id: "2", label: "Achat fournitures bureau", amount: 450, type: "out", date: "2026-03-21" },
    { id: "3", label: "Paiement hébergement cloud", amount: 1200, type: "out", date: "2026-03-20" },
    { id: "4", label: "Acompte InnoSoft", amount: 4100, type: "in", date: "2026-03-19", invoice_ref: "BC-2026-001" },
    { id: "5", label: "Salaires Mars", amount: 8500, type: "out", date: "2026-03-18" },
    { id: "6", label: "Paiement freelance design", amount: 800, type: "out", date: "2026-03-17" },
];

// ── Component ───────────────────────────────────────────

const FatooraAgent: React.FC = () => {
    const { userId, token } = useKeycloakUser();
    const [activeTab, setActiveTab] = useState<TabKey>("dashboard");
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [isStreaming, setIsStreaming] = useState(false);
    const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);
    const [hasLogo, setHasLogo] = useState(false);
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const [settingsSaving, setSettingsSaving] = useState(false);
    const [settingsSaved, setSettingsSaved] = useState(false);
    const [docFilter, setDocFilter] = useState<DocType | "all">("all");

    // Floating chatbot state
    const [chatbotOpen, setChatbotOpen] = useState(false);
    const [chatbotMessages, setChatbotMessages] = useState<Message[]>([]);
    const [chatbotInput, setChatbotInput] = useState("");
    const [chatbotStreaming, setChatbotStreaming] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const chatbotEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const chatbotTextareaRef = useRef<HTMLTextAreaElement>(null);
    const logoInputRef = useRef<HTMLInputElement>(null);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, []);

    useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);
    useEffect(() => { chatbotEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chatbotMessages]);

    // Load settings
    useEffect(() => {
        if (!userId || !token) return;
        fetch(`/ai/api/fatoora/settings/${userId}`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => r.json())
            .then((data) => {
                if (data.settings && Object.keys(data.settings).length > 0) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
                setHasLogo(data.has_logo || false);
                if (data.has_logo) setLogoPreview(`/ai/api/fatoora/settings/${userId}/logo?t=${Date.now()}`);
            }).catch(() => {});
    }, [userId, token]);

    // ── Chat (main) ──────────────────────────────────────

    const handleSend = async (text?: string) => {
        const msg = (text || input).trim();
        if (!msg || isStreaming) return;
        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        setMessages((prev) => [...prev, { role: "user", content: msg }]);
        setIsStreaming(true);
        setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

        try {
            const res = await fetch("/ai/api/fatoora/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ message: msg, user_id: userId || "", model: "Qwen/Qwen3-235B-A22B-Thinking-2507" }),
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
                            setMessages((prev) => { const u = [...prev]; const l = u[u.length - 1]; if (l?.role === "assistant") l.content += data.content; return [...u]; });
                        }
                    } catch { /* skip */ }
                }
            }
        } catch {
            setMessages((prev) => { const u = [...prev]; const l = u[u.length - 1]; if (l?.role === "assistant" && !l.content) l.content = "Erreur de connexion."; return [...u]; });
        } finally { setIsStreaming(false); }
    };

    // ── Chatbot (floating) ───────────────────────────────

    const handleChatbotSend = async (text?: string) => {
        const msg = (text || chatbotInput).trim();
        if (!msg || chatbotStreaming) return;
        setChatbotInput("");
        if (chatbotTextareaRef.current) chatbotTextareaRef.current.style.height = "auto";
        setChatbotMessages((prev) => [...prev, { role: "user", content: msg }]);
        setChatbotStreaming(true);
        setChatbotMessages((prev) => [...prev, { role: "assistant", content: "" }]);

        // Build context from current data
        const context = `Contexte actuel de l'utilisateur:\n- CA réalisé: ${totalRevenue.toLocaleString("fr-TN")} TND\n- En attente de paiement: ${totalPending.toLocaleString("fr-TN")} TND\n- Factures en retard: ${totalOverdue.toLocaleString("fr-TN")} TND\n- Solde trésorerie: ${treasuryBalance.toLocaleString("fr-TN")} TND\n- Nombre de documents: ${DEMO_DOCS.length}\n\nQuestion: ${msg}`;

        try {
            const res = await fetch("/ai/api/fatoora/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ message: context, user_id: userId || "", model: "Qwen/Qwen3-235B-A22B-Thinking-2507" }),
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
                            setChatbotMessages((prev) => { const u = [...prev]; const l = u[u.length - 1]; if (l?.role === "assistant") l.content += data.content; return [...u]; });
                        }
                    } catch { /* skip */ }
                }
            }
        } catch {
            setChatbotMessages((prev) => { const u = [...prev]; const l = u[u.length - 1]; if (l?.role === "assistant" && !l.content) l.content = "Erreur de connexion."; return [...u]; });
        } finally { setChatbotStreaming(false); }
    };

    // ── Settings ────────────────────────────────────────

    const handleSaveSettings = async () => {
        if (!userId || !token) return;
        setSettingsSaving(true);
        try {
            await fetch(`/ai/api/fatoora/settings/${userId}`, {
                method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(settings),
            });
            setSettingsSaved(true);
            setTimeout(() => setSettingsSaved(false), 2500);
        } catch { } finally { setSettingsSaving(false); }
    };

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userId || !token) return;
        const r = new FileReader(); r.onload = () => setLogoPreview(r.result as string); r.readAsDataURL(file);
        const form = new FormData(); form.append("file", file);
        try { await fetch(`/ai/api/fatoora/settings/${userId}/logo`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form }); setHasLogo(true); } catch { }
    };

    const handleDeleteLogo = async () => {
        if (!userId || !token) return;
        try { await fetch(`/ai/api/fatoora/settings/${userId}/logo`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }); setHasLogo(false); setLogoPreview(null); } catch { }
    };

    const updateField = (field: keyof CompanySettings, value: string | number) => setSettings((p) => ({ ...p, [field]: value }));

    // ── Computed stats ──────────────────────────────────

    const totalRevenue = DEMO_DOCS.filter(d => d.type === "facture" && d.status === "paid").reduce((s, d) => s + d.amount, 0);
    const totalPending = DEMO_DOCS.filter(d => d.status === "sent").reduce((s, d) => s + d.amount, 0);
    const totalOverdue = DEMO_DOCS.filter(d => d.status === "overdue").reduce((s, d) => s + d.amount, 0);
    const treasuryBalance = DEMO_TREASURY.reduce((s, t) => s + (t.type === "in" ? t.amount : -t.amount), 0);
    const filteredDocs = docFilter === "all" ? DEMO_DOCS : DEMO_DOCS.filter(d => d.type === docFilter);

    const statusBadge = (status: string) => {
        const cfg: Record<string, { label: string; cls: string }> = {
            draft: { label: "Brouillon", cls: "status-draft" },
            sent: { label: "Envoyé", cls: "status-sent" },
            paid: { label: "Payé", cls: "status-paid" },
            overdue: { label: "En retard", cls: "status-overdue" },
        };
        const c = cfg[status] || cfg.draft;
        return <span className={`fatoora-status-badge ${c.cls}`}>{c.label}</span>;
    };

    // ── Tabs config ─────────────────────────────────────

    const TABS: { key: TabKey; label: string; icon: string }[] = [
        { key: "dashboard", label: "Dashboard", icon: "📊" },
        { key: "chat", label: "Assistant IA", icon: "🤖" },
        { key: "documents", label: "Documents", icon: "📁" },
        { key: "treasury", label: "Trésorerie", icon: "💰" },
        { key: "reporting", label: "Reporting", icon: "📈" },
        { key: "settings", label: "Paramètres", icon: "⚙️" },
    ];

    return (
        <div className="fatoora-app">
            {/* ── Sidebar ── */}
            <aside className="fatoora-sidebar">
                <div className="fatoora-sidebar-brand">
                    <div className="fatoora-brand-icon">🧾</div>
                    <div className="fatoora-brand-text">
                        <span className="fatoora-brand-name">Fatoora AI</span>
                        <span className="fatoora-brand-sub">e-Facturation Tunisie</span>
                    </div>
                    <span className="fatoora-beta-pill">BETA</span>
                </div>

                <nav className="fatoora-sidebar-nav">
                    {TABS.map((tab) => (
                        <button
                            key={tab.key}
                            className={`fatoora-nav-item ${activeTab === tab.key ? "active" : ""}`}
                            onClick={() => setActiveTab(tab.key)}
                        >
                            <span className="fatoora-nav-icon">{tab.icon}</span>
                            <span className="fatoora-nav-label">{tab.label}</span>
                        </button>
                    ))}
                </nav>

                <div className="fatoora-sidebar-footer">
                    <div className="fatoora-sidebar-footer-text">Powered by MindState AI</div>
                </div>
            </aside>

            {/* ── Main content ── */}
            <main className="fatoora-main">

                {/* ════════ DASHBOARD ════════ */}
                {activeTab === "dashboard" && (
                    <div className="fatoora-page">
                        <div className="fatoora-page-header">
                            <div>
                                <h1 className="fatoora-page-title">Dashboard</h1>
                                <p className="fatoora-page-subtitle">Vue d'ensemble de votre activité fiscale</p>
                            </div>
                            <button className="fatoora-action-btn primary" onClick={() => { setActiveTab("chat"); }}>
                                + Nouveau document
                            </button>
                        </div>

                        {/* Stats cards */}
                        <div className="fatoora-stats-grid">
                            <div className="fatoora-stat-card green">
                                <div className="fatoora-stat-icon">💵</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{totalRevenue.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Chiffre d'affaires</span>
                                </div>
                                <div className="fatoora-stat-trend up">+12.5%</div>
                            </div>
                            <div className="fatoora-stat-card blue">
                                <div className="fatoora-stat-icon">⏳</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{totalPending.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">En attente</span>
                                </div>
                                <div className="fatoora-stat-trend neutral">{DEMO_DOCS.filter(d => d.status === "sent").length} docs</div>
                            </div>
                            <div className="fatoora-stat-card red">
                                <div className="fatoora-stat-icon">⚠️</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{totalOverdue.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">En retard</span>
                                </div>
                                <div className="fatoora-stat-trend down">{DEMO_DOCS.filter(d => d.status === "overdue").length} docs</div>
                            </div>
                            <div className="fatoora-stat-card purple">
                                <div className="fatoora-stat-icon">🏦</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{treasuryBalance.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Solde trésorerie</span>
                                </div>
                                <div className={`fatoora-stat-trend ${treasuryBalance >= 0 ? "up" : "down"}`}>{treasuryBalance >= 0 ? "+" : ""}{((treasuryBalance / 10000) * 100).toFixed(1)}%</div>
                            </div>
                        </div>

                        {/* Revenue chart placeholder + Quick actions */}
                        <div className="fatoora-dashboard-grid">
                            <div className="fatoora-card fatoora-chart-card">
                                <h3 className="fatoora-card-title">📈 Évolution mensuelle</h3>
                                <div className="fatoora-chart-bars">
                                    {[
                                        { month: "Oct", val: 45 }, { month: "Nov", val: 62 }, { month: "Déc", val: 38 },
                                        { month: "Jan", val: 72 }, { month: "Fév", val: 85 }, { month: "Mar", val: 68 },
                                    ].map((bar, i) => (
                                        <div key={i} className="fatoora-bar-col">
                                            <div className="fatoora-bar-track">
                                                <div className="fatoora-bar-fill" style={{ height: `${bar.val}%` }} />
                                            </div>
                                            <span className="fatoora-bar-label">{bar.month}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title">⚡ Actions rapides</h3>
                                <div className="fatoora-quick-actions">
                                    {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((dt) => {
                                        const cfg = DOC_TYPE_LABELS[dt];
                                        return (
                                            <button key={dt} className="fatoora-quick-action-btn" onClick={() => { setActiveTab("chat"); setTimeout(() => handleSend(`Crée un(e) ${cfg.label.toLowerCase()} professionnel(le)`), 300); }}>
                                                <span className="fatoora-qa-icon" style={{ background: cfg.color + "18", color: cfg.color }}>{cfg.icon}</span>
                                                <span>{cfg.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Recent documents */}
                        <div className="fatoora-card">
                            <div className="fatoora-card-header">
                                <h3 className="fatoora-card-title">📄 Documents récents</h3>
                                <button className="fatoora-link-btn" onClick={() => setActiveTab("documents")}>Voir tout &rarr;</button>
                            </div>
                            <div className="fatoora-docs-table">
                                <div className="fatoora-docs-thead">
                                    <span>Document</span><span>Client</span><span>Montant</span><span>Statut</span><span>Date</span>
                                </div>
                                {DEMO_DOCS.slice(0, 4).map((doc) => (
                                    <div key={doc.id} className="fatoora-docs-row">
                                        <span className="fatoora-doc-ref">
                                            <span className="fatoora-doc-type-dot" style={{ background: DOC_TYPE_LABELS[doc.type].color }} />
                                            {doc.number}
                                        </span>
                                        <span className="fatoora-doc-client">{doc.client}</span>
                                        <span className="fatoora-doc-amount">{doc.amount.toLocaleString("fr-TN")} TND</span>
                                        <span>{statusBadge(doc.status)}</span>
                                        <span className="fatoora-doc-date">{doc.date}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ════════ CHAT ════════ */}
                {activeTab === "chat" && (
                    <div className="fatoora-chat-page">
                        <div className="fatoora-chat-messages">
                            {messages.length === 0 ? (
                                <div className="fatoora-empty">
                                    <div className="fatoora-empty-icon">🧾</div>
                                    <h2>Fatoora AI</h2>
                                    <p>Votre assistant de facturation électronique conforme aux normes tunisiennes.</p>
                                    <div className="fatoora-suggestions">
                                        {CHAT_SUGGESTIONS.map((s, i) => (
                                            <button key={i} className="fatoora-suggestion-chip" onClick={() => handleSend(s.text)}>
                                                <span className="fatoora-suggestion-icon">{s.icon}</span>
                                                <span className="fatoora-suggestion-text">{s.text}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                messages.map((msg, idx) => (
                                    <div key={idx} className={`fatoora-msg-row ${msg.role}`}>
                                        {msg.role === "assistant" && <div className="fatoora-msg-avatar">🧾</div>}
                                        <div className={`fatoora-msg-bubble ${msg.role}`}>
                                            {msg.role === "assistant" ? (
                                                <><ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>{isStreaming && idx === messages.length - 1 && <span className="fatoora-cursor" />}</>
                                            ) : msg.content}
                                        </div>
                                    </div>
                                ))
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                        <div className="fatoora-chat-input-area">
                            <div className="fatoora-input-box">
                                <textarea ref={textareaRef} className="fatoora-textarea" value={input}
                                    onChange={(e) => { setInput(e.target.value); const ta = e.target; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; }}
                                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                                    placeholder="Décrivez votre document ou posez une question fiscale..." rows={1} disabled={isStreaming} />
                                <button className="fatoora-send-btn" onClick={() => handleSend()} disabled={!input.trim() || isStreaming}>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ════════ DOCUMENTS ════════ */}
                {activeTab === "documents" && (
                    <div className="fatoora-page">
                        <div className="fatoora-page-header">
                            <div>
                                <h1 className="fatoora-page-title">Documents</h1>
                                <p className="fatoora-page-subtitle">Factures, bons de commande, bons de livraison, devis</p>
                            </div>
                            <button className="fatoora-action-btn primary" onClick={() => setActiveTab("chat")}>+ Créer via IA</button>
                        </div>

                        {/* Filter tabs */}
                        <div className="fatoora-filter-tabs">
                            <button className={`fatoora-filter-tab ${docFilter === "all" ? "active" : ""}`} onClick={() => setDocFilter("all")}>
                                Tous <span className="fatoora-filter-count">{DEMO_DOCS.length}</span>
                            </button>
                            {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((dt) => (
                                <button key={dt} className={`fatoora-filter-tab ${docFilter === dt ? "active" : ""}`} onClick={() => setDocFilter(dt)}>
                                    {DOC_TYPE_LABELS[dt].icon} {DOC_TYPE_LABELS[dt].label}
                                    <span className="fatoora-filter-count">{DEMO_DOCS.filter(d => d.type === dt).length}</span>
                                </button>
                            ))}
                        </div>

                        {/* Docs list */}
                        <div className="fatoora-card">
                            <div className="fatoora-docs-table">
                                <div className="fatoora-docs-thead">
                                    <span>Type</span><span>Numéro</span><span>Client</span><span>Montant</span><span>Statut</span><span>Date</span><span>Actions</span>
                                </div>
                                {filteredDocs.map((doc) => (
                                    <div key={doc.id} className="fatoora-docs-row">
                                        <span className="fatoora-doc-type-badge" style={{ background: DOC_TYPE_LABELS[doc.type].color + "14", color: DOC_TYPE_LABELS[doc.type].color }}>
                                            {DOC_TYPE_LABELS[doc.type].icon} {DOC_TYPE_LABELS[doc.type].label}
                                        </span>
                                        <span className="fatoora-doc-ref-bold">{doc.number}</span>
                                        <span className="fatoora-doc-client">{doc.client}</span>
                                        <span className="fatoora-doc-amount">{doc.amount.toLocaleString("fr-TN")} TND</span>
                                        <span>{statusBadge(doc.status)}</span>
                                        <span className="fatoora-doc-date">{doc.date}</span>
                                        <span className="fatoora-doc-actions">
                                            <button className="fatoora-icon-btn" title="Télécharger PDF">📄</button>
                                            <button className="fatoora-icon-btn" title="XML TEIF">💾</button>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ════════ TREASURY ════════ */}
                {activeTab === "treasury" && (
                    <div className="fatoora-page">
                        <div className="fatoora-page-header">
                            <div>
                                <h1 className="fatoora-page-title">Trésorerie</h1>
                                <p className="fatoora-page-subtitle">Suivi des entrées et sorties de fonds</p>
                            </div>
                        </div>

                        {/* Treasury stats */}
                        <div className="fatoora-stats-grid three">
                            <div className="fatoora-stat-card green">
                                <div className="fatoora-stat-icon">⬆️</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{DEMO_TREASURY.filter(t => t.type === "in").reduce((s, t) => s + t.amount, 0).toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Entrées</span>
                                </div>
                            </div>
                            <div className="fatoora-stat-card red">
                                <div className="fatoora-stat-icon">⬇️</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{DEMO_TREASURY.filter(t => t.type === "out").reduce((s, t) => s + t.amount, 0).toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Sorties</span>
                                </div>
                            </div>
                            <div className="fatoora-stat-card purple">
                                <div className="fatoora-stat-icon">💰</div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{treasuryBalance.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Solde net</span>
                                </div>
                            </div>
                        </div>

                        {/* Treasury timeline */}
                        <div className="fatoora-card">
                            <h3 className="fatoora-card-title">📅 Mouvements récents</h3>
                            <div className="fatoora-treasury-list">
                                {DEMO_TREASURY.map((entry) => (
                                    <div key={entry.id} className={`fatoora-treasury-row ${entry.type}`}>
                                        <div className={`fatoora-treasury-indicator ${entry.type}`} />
                                        <div className="fatoora-treasury-info">
                                            <span className="fatoora-treasury-label">{entry.label}</span>
                                            {entry.invoice_ref && <span className="fatoora-treasury-ref">Réf: {entry.invoice_ref}</span>}
                                        </div>
                                        <span className={`fatoora-treasury-amount ${entry.type}`}>
                                            {entry.type === "in" ? "+" : "-"}{entry.amount.toLocaleString("fr-TN")} TND
                                        </span>
                                        <span className="fatoora-treasury-date">{entry.date}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ════════ REPORTING ════════ */}
                {activeTab === "reporting" && (
                    <div className="fatoora-page">
                        <div className="fatoora-page-header">
                            <div>
                                <h1 className="fatoora-page-title">Reporting</h1>
                                <p className="fatoora-page-subtitle">Rapports et analyses PDF exportables</p>
                            </div>
                            <button className="fatoora-action-btn secondary" onClick={() => { setActiveTab("chat"); setTimeout(() => handleSend("Génère un rapport PDF complet de mon activité ce mois-ci"), 300); }}>
                                🤖 Générer via IA
                            </button>
                        </div>

                        {/* Summary card */}
                        <div className="fatoora-report-summary">
                            <h3 className="fatoora-card-title">📊 Résumé du mois en cours</h3>
                            <div className="fatoora-report-summary-grid">
                                <div className="fatoora-report-summary-item">
                                    <span className="fatoora-report-summary-value">{totalRevenue.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-report-summary-label">CA réalisé</span>
                                </div>
                                <div className="fatoora-report-summary-item">
                                    <span className="fatoora-report-summary-value">{DEMO_DOCS.length}</span>
                                    <span className="fatoora-report-summary-label">Documents émis</span>
                                </div>
                                <div className="fatoora-report-summary-item">
                                    <span className="fatoora-report-summary-value">{DEMO_DOCS.filter(d => d.status === "paid").length}/{DEMO_DOCS.filter(d => d.type === "facture").length}</span>
                                    <span className="fatoora-report-summary-label">Factures payées</span>
                                </div>
                            </div>
                        </div>

                        {/* Report cards */}
                        <div className="fatoora-reporting-grid">
                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon green">📊</div>
                                <div className="fatoora-report-info">
                                    <h4>Rapport de chiffre d'affaires</h4>
                                    <p>Analyse complète de vos revenus, ventilation par client et par type de document.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => { setActiveTab("chat"); setTimeout(() => handleSend("Génère un rapport PDF de mon chiffre d'affaires avec ventilation par client"), 300); }}>📥 Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>

                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon blue">💳</div>
                                <div className="fatoora-report-info">
                                    <h4>Rapport de trésorerie</h4>
                                    <p>Suivi des flux entrants/sortants, solde de trésorerie et prévisions.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => { setActiveTab("chat"); setTimeout(() => handleSend("Génère un rapport PDF de trésorerie avec les flux du mois"), 300); }}>📥 Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>

                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon purple">📋</div>
                                <div className="fatoora-report-info">
                                    <h4>État des impayés</h4>
                                    <p>Liste des factures en retard avec relances recommandées et montants dus.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => { setActiveTab("chat"); setTimeout(() => handleSend("Génère un rapport des factures impayées avec recommandations de relance"), 300); }}>📥 Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>

                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon amber">🇹🇳</div>
                                <div className="fatoora-report-info">
                                    <h4>Rapport fiscal (TVA)</h4>
                                    <p>Déclaration TVA mensuelle avec détail par taux, base imposable et montant collecté.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => { setActiveTab("chat"); setTimeout(() => handleSend("Génère un rapport fiscal TVA mensuel avec détail par taux"), 300); }}>📥 Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ════════ SETTINGS ════════ */}
                {activeTab === "settings" && (
                    <div className="fatoora-page">
                        <div className="fatoora-page-header">
                            <div>
                                <h1 className="fatoora-page-title">Paramètres</h1>
                                <p className="fatoora-page-subtitle">Configurez les informations de votre entreprise</p>
                            </div>
                        </div>

                        <div className="fatoora-settings-grid">
                            {/* Logo card */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title">🎨 Logo de l'entreprise</h3>
                                <div className="fatoora-logo-upload">
                                    {logoPreview ? (
                                        <div className="fatoora-logo-preview">
                                            <img src={logoPreview} alt="Logo" />
                                            <button className="fatoora-logo-delete" onClick={handleDeleteLogo}>&times;</button>
                                        </div>
                                    ) : (
                                        <button className="fatoora-logo-upload-btn" onClick={() => logoInputRef.current?.click()}>
                                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
                                            <span>Uploader votre logo</span>
                                        </button>
                                    )}
                                    <input ref={logoInputRef} type="file" accept="image/*" hidden onChange={handleLogoUpload} />
                                </div>
                            </div>

                            {/* Company info card */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title">🏢 Informations entreprise</h3>
                                <div className="fatoora-form-grid">
                                    <div className="fatoora-field full"><label>Raison sociale *</label><input className="fatoora-settings-input" value={settings.company_name} onChange={(e) => updateField("company_name", e.target.value)} placeholder="Ex: MindState AI SARL" /></div>
                                    <div className="fatoora-field full"><label>Adresse *</label><input className="fatoora-settings-input" value={settings.address} onChange={(e) => updateField("address", e.target.value)} placeholder="Rue du Lac, Les Berges du Lac, Tunis" /></div>
                                    <div className="fatoora-field"><label>Matricule fiscal *</label><input className="fatoora-settings-input" value={settings.tax_id} onChange={(e) => updateField("tax_id", e.target.value)} placeholder="1234567/A/M/000" /></div>
                                    <div className="fatoora-field"><label>Téléphone</label><input className="fatoora-settings-input" value={settings.phone} onChange={(e) => updateField("phone", e.target.value)} placeholder="+216 XX XXX XXX" /></div>
                                    <div className="fatoora-field full"><label>Email</label><input className="fatoora-settings-input" value={settings.email} onChange={(e) => updateField("email", e.target.value)} placeholder="facturation@societe.tn" /></div>
                                </div>
                            </div>

                            {/* Bank card */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title">🏦 Coordonnées bancaires</h3>
                                <div className="fatoora-form-grid">
                                    <div className="fatoora-field"><label>Banque</label><input className="fatoora-settings-input" value={settings.bank_name} onChange={(e) => updateField("bank_name", e.target.value)} placeholder="Ex: BIAT" /></div>
                                    <div className="fatoora-field"><label>RIB</label><input className="fatoora-settings-input" value={settings.bank_rib} onChange={(e) => updateField("bank_rib", e.target.value)} placeholder="XX XXX XXXXX XXXXXXXXXX XX" /></div>
                                </div>
                            </div>

                            {/* Defaults card */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title">⚙️ Paramètres par défaut</h3>
                                <div className="fatoora-form-grid">
                                    <div className="fatoora-field"><label>Conditions de paiement</label><input className="fatoora-settings-input" value={settings.default_payment_terms} onChange={(e) => updateField("default_payment_terms", e.target.value)} /></div>
                                    <div className="fatoora-field"><label>TVA par défaut (%)</label><input className="fatoora-settings-input" type="number" value={settings.default_vat_rate} onChange={(e) => updateField("default_vat_rate", parseFloat(e.target.value) || 19)} /></div>
                                </div>
                            </div>
                        </div>

                        <div className="fatoora-settings-save-bar">
                            <button className="fatoora-action-btn primary save-btn" onClick={handleSaveSettings} disabled={settingsSaving}>
                                {settingsSaved ? "✅ Enregistré !" : settingsSaving ? "Enregistrement..." : "Enregistrer les paramètres"}
                            </button>
                        </div>
                    </div>
                )}

            </main>

            {/* ── Mobile Bottom Nav ── */}
            <div className="fatoora-mobile-nav">
                {TABS.filter(t => t.key !== "reporting").map((tab) => (
                    <button
                        key={tab.key}
                        className={`fatoora-mobile-nav-btn ${activeTab === tab.key ? "active" : ""}`}
                        onClick={() => setActiveTab(tab.key)}
                    >
                        <span className="mobile-nav-icon">{tab.icon}</span>
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>

            {/* ── Floating Chatbot FAB ── */}
            {activeTab !== "chat" && (
                <>
                    <button
                        className={`fatoora-chatbot-fab ${chatbotOpen ? "active" : ""}`}
                        onClick={() => setChatbotOpen(!chatbotOpen)}
                        title="Assistant contextuel"
                    >
                        {chatbotOpen ? "✕" : "💬"}
                        {!chatbotOpen && <span className="fab-pulse" />}
                    </button>

                    {chatbotOpen && (
                        <div className="fatoora-chatbot-window">
                            <div className="fatoora-chatbot-header">
                                <div className="fatoora-chatbot-header-icon">🧾</div>
                                <div className="fatoora-chatbot-header-text">
                                    <h4>Fatoora Assistant</h4>
                                    <p>Posez vos questions sur vos données</p>
                                </div>
                            </div>

                            <div className="fatoora-chatbot-messages">
                                {chatbotMessages.length === 0 && (
                                    <div style={{ textAlign: "center", color: "#94a3b8", padding: "40px 16px", fontSize: 14 }}>
                                        <div style={{ fontSize: 40, marginBottom: 12 }}>🤖</div>
                                        <p style={{ margin: 0, fontWeight: 600, color: "#475569" }}>Comment puis-je vous aider ?</p>
                                        <p style={{ margin: "4px 0 0", fontSize: 13 }}>Posez des questions sur vos ventes, commandes, livraisons ou rapports.</p>
                                    </div>
                                )}
                                {chatbotMessages.map((msg, idx) => (
                                    <div key={idx} className={`fatoora-msg-row ${msg.role}`}>
                                        {msg.role === "assistant" && <div className="fatoora-msg-avatar" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 12 }}>🧾</div>}
                                        <div className={`fatoora-msg-bubble ${msg.role}`} style={{ fontSize: 13, padding: "10px 14px", maxWidth: "80%" }}>
                                            {msg.role === "assistant" ? (
                                                <><ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>{chatbotStreaming && idx === chatbotMessages.length - 1 && <span className="fatoora-cursor" />}</>
                                            ) : msg.content}
                                        </div>
                                    </div>
                                ))}
                                <div ref={chatbotEndRef} />
                            </div>

                            {chatbotMessages.length === 0 && (
                                <div className="fatoora-chatbot-quick-btns">
                                    {CHATBOT_QUICK_QUESTIONS.map((q, i) => (
                                        <button key={i} className="fatoora-chatbot-quick-btn" onClick={() => handleChatbotSend(q)}>{q}</button>
                                    ))}
                                </div>
                            )}

                            <div className="fatoora-chatbot-input-area">
                                <div className="fatoora-chatbot-input-box">
                                    <textarea
                                        ref={chatbotTextareaRef}
                                        className="fatoora-chatbot-textarea"
                                        value={chatbotInput}
                                        onChange={(e) => { setChatbotInput(e.target.value); const ta = e.target; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 80) + "px"; }}
                                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleChatbotSend(); } }}
                                        placeholder="Votre question..."
                                        rows={1}
                                        disabled={chatbotStreaming}
                                    />
                                    <button className="fatoora-chatbot-send" onClick={() => handleChatbotSend()} disabled={!chatbotInput.trim() || chatbotStreaming}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default FatooraAgent;
