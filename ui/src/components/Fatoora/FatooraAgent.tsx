import React, { useState, useRef, useEffect, useCallback } from "react";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import {
    BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Area, AreaChart,
} from "recharts";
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

// ── SVG Icon Components ─────────────────────────────────

const Icon = ({ d, size = 20, stroke = "currentColor", fill = "none" }: { d: string; size?: number; stroke?: string; fill?: string }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

const IconDashboard = () => <Icon d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z M9 22V12h6v10" />;
const IconChat = () => <Icon d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />;
const IconDocs = () => <Icon d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" />;
const IconTreasury = () => <Icon d="M12 1v22 M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />;
const IconReporting = () => <Icon d="M18 20V10 M12 20V4 M6 20v-6" />;
const IconSettings = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
);
const IconInvoice = () => <Icon d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8" />;
const IconPackage = () => <Icon d="M16.5 9.4l-9-5.19 M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12" />;
const IconTruck = () => <Icon d="M1 3h15v13H1z M16 8h4l3 3v5h-7V8z M5.5 18.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M18.5 18.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />;
const IconClipboard = () => <Icon d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2 M9 2h6a1 1 0 011 1v1a1 1 0 01-1 1H9a1 1 0 01-1-1V3a1 1 0 011-1z" />;
const IconTrendUp = () => <Icon d="M23 6l-9.5 9.5-5-5L1 18" />;
const IconClock = () => <Icon d="M12 2a10 10 0 100 20 10 10 0 000-20z M12 6v6l4 2" />;
const IconAlertTriangle = () => <Icon d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z M12 9v4 M12 17h.01" />;
const IconBuilding = () => <Icon d="M3 21h18 M5 21V7l8-4v18 M19 21V11l-6-4 M9 9v.01 M9 12v.01 M9 15v.01 M9 18v.01" />;
const IconDownload = () => <Icon d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4 M7 10l5 5 5-5 M12 15V3" />;
const IconXMark = () => <Icon d="M18 6L6 18 M6 6l12 12" />;
const IconSend = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
);
const IconArrowUp = () => <Icon d="M12 19V5 M5 12l7-7 7 7" />;
const IconArrowDown = () => <Icon d="M12 5v14 M19 12l-7 7-7-7" />;
const IconImage = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
);
const IconFileText = () => <Icon d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" />;
const IconZap = () => <Icon d="M13 2L3 14h9l-1 8 10-12h-9l1-8" />;
const IconCalendar = () => <Icon d="M19 4H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2z M16 2v4 M8 2v4 M3 10h18" />;
const IconBarChart = () => <Icon d="M18 20V10 M12 20V4 M6 20v-6" />;
const IconPieChart = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21.21 15.89A10 10 0 118 2.83" /><path d="M22 12A10 10 0 0012 2v10z" /></svg>
);
const IconCreditCard = () => <Icon d="M1 4h22v16H1z M1 10h22" />;
const IconFlag = () => <Icon d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7" />;
const IconMessageCircle = () => <Icon d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />;
const IconCheck = () => <Icon d="M20 6L9 17l-5-5" />;
const IconSave = () => <Icon d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z M17 21v-8H7v8 M7 3v5h8" />;

const FatooraLogo = ({ size = 28 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <rect width="32" height="32" rx="8" fill="url(#fl_g)" />
        <path d="M8 10h12M8 14h16M8 18h10M8 22h14" stroke="white" strokeWidth="2" strokeLinecap="round" />
        <path d="M22 8l2 4-2 4" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <defs><linearGradient id="fl_g" x1="0" y1="0" x2="32" y2="32"><stop stopColor="#059669" /><stop offset="1" stopColor="#10b981" /></linearGradient></defs>
    </svg>
);

// ── Constants ───────────────────────────────────────────

const DEFAULT_SETTINGS: CompanySettings = {
    company_name: "", address: "", tax_id: "", phone: "", email: "",
    bank_name: "", bank_rib: "", default_payment_terms: "Paiement à 30 jours", default_vat_rate: 19,
};

const DOC_TYPE_CONFIG: Record<DocType, { label: string; icon: React.ReactNode; color: string }> = {
    facture:        { label: "Facture",           icon: <IconInvoice />,   color: "#059669" },
    bon_commande:   { label: "Bon de commande",   icon: <IconPackage />,   color: "#7c3aed" },
    bon_livraison:  { label: "Bon de livraison",  icon: <IconTruck />,     color: "#2563eb" },
    devis:          { label: "Devis",             icon: <IconClipboard />, color: "#d97706" },
};

const CHAT_SUGGESTIONS = [
    { icon: <IconInvoice />,   text: "Crée une facture pour un client" },
    { icon: <IconPackage />,   text: "Génère un bon de commande" },
    { icon: <IconTruck />,     text: "Prépare un bon de livraison" },
    { icon: <IconClipboard />, text: "Rédige un devis professionnel" },
    { icon: <IconFlag />,      text: "Explique la e-facturation en Tunisie" },
    { icon: <IconFileText />,  text: "Génère le XML TEIF conforme" },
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

// ── Markdown renderers (same quality as main chat) ──────

const MarkdownRenderers: Record<string, React.FC<any>> = {
    table: ({ children, ...props }: any) => (
        <div className="fatoora-md-table-wrap"><table className="fatoora-md-table" {...props}>{children}</table></div>
    ),
    thead: ({ children, ...props }: any) => <thead className="fatoora-md-thead" {...props}>{children}</thead>,
    th: ({ children, ...props }: any) => <th className="fatoora-md-th" {...props}>{children}</th>,
    td: ({ children, ...props }: any) => <td className="fatoora-md-td" {...props}>{children}</td>,
    code: ({ inline, className, children, ...props }: any) => {
        const match = /language-(\w+)/.exec(className || "");
        if (!inline && match) {
            return (
                <div className="fatoora-md-code-block">
                    <div className="fatoora-md-code-header"><span>{match[1]}</span></div>
                    <SyntaxHighlighter language={match[1]} PreTag="div" customStyle={{ margin: 0, borderRadius: "0 0 8px 8px", fontSize: 13 }} {...props}>
                        {String(children).replace(/\n$/, "")}
                    </SyntaxHighlighter>
                </div>
            );
        }
        return <code className="fatoora-md-inline-code" {...props}>{children}</code>;
    },
    a: ({ children, href, ...props }: any) => <a href={href} target="_blank" rel="noopener noreferrer" className="fatoora-md-link" {...props}>{children}</a>,
    ul: ({ children, ...props }: any) => <ul className="fatoora-md-list" {...props}>{children}</ul>,
    ol: ({ children, ...props }: any) => <ol className="fatoora-md-list fatoora-md-ol" {...props}>{children}</ol>,
    blockquote: ({ children, ...props }: any) => <blockquote className="fatoora-md-blockquote" {...props}>{children}</blockquote>,
    h1: ({ children, ...props }: any) => <h1 className="fatoora-md-heading" {...props}>{children}</h1>,
    h2: ({ children, ...props }: any) => <h2 className="fatoora-md-heading" {...props}>{children}</h2>,
    h3: ({ children, ...props }: any) => <h3 className="fatoora-md-heading" {...props}>{children}</h3>,
};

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

    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const chatbotContainerRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const chatbotTextareaRef = useRef<HTMLTextAreaElement>(null);
    const logoInputRef = useRef<HTMLInputElement>(null);

    // ── Auto-scroll that works during streaming ────────
    const scrollToBottom = useCallback(() => {
        const el = messagesContainerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, []);

    const scrollChatbotToBottom = useCallback(() => {
        const el = chatbotContainerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, []);

    useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);
    useEffect(() => { scrollChatbotToBottom(); }, [chatbotMessages, scrollChatbotToBottom]);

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

    // ── Streaming chat helper ─────────────────────────

    const doStreamChat = async (
        msg: string,
        setMsgs: React.Dispatch<React.SetStateAction<Message[]>>,
        setStreaming: React.Dispatch<React.SetStateAction<boolean>>,
        extraContext?: string
    ) => {
        const fullMsg = extraContext ? `${extraContext}\n\nQuestion: ${msg}` : msg;
        setMsgs((prev) => [...prev, { role: "user", content: msg }]);
        setStreaming(true);
        setMsgs((prev) => [...prev, { role: "assistant", content: "" }]);

        try {
            const res = await fetch("/ai/api/fatoora/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ message: fullMsg, user_id: userId || "", model: "Qwen/Qwen3-235B-A22B-Thinking-2507" }),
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
                            setMsgs((prev) => {
                                const updated = [...prev];
                                const last = updated[updated.length - 1];
                                if (last?.role === "assistant") last.content += data.content;
                                return [...updated];
                            });
                        }
                    } catch { /* skip non-JSON lines */ }
                }
            }
        } catch {
            setMsgs((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last?.role === "assistant" && !last.content) last.content = "Erreur de connexion. Veuillez réessayer.";
                return [...updated];
            });
        } finally {
            setStreaming(false);
        }
    };

    // ── Chat (main) ──────────────────────────────────────

    const handleSend = async (text?: string) => {
        const msg = (text || input).trim();
        if (!msg || isStreaming) return;
        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        await doStreamChat(msg, setMessages, setIsStreaming);
    };

    // ── Chatbot (floating) ───────────────────────────────

    const handleChatbotSend = async (text?: string) => {
        const msg = (text || chatbotInput).trim();
        if (!msg || chatbotStreaming) return;
        setChatbotInput("");
        if (chatbotTextareaRef.current) chatbotTextareaRef.current.style.height = "auto";
        const context = `Contexte actuel de l'utilisateur:\n- CA réalisé: ${totalRevenue.toLocaleString("fr-TN")} TND\n- En attente de paiement: ${totalPending.toLocaleString("fr-TN")} TND\n- Factures en retard: ${totalOverdue.toLocaleString("fr-TN")} TND\n- Solde trésorerie: ${treasuryBalance.toLocaleString("fr-TN")} TND\n- Nombre de documents: ${DEMO_DOCS.length}`;
        await doStreamChat(msg, setChatbotMessages, setChatbotStreaming, context);
    };

    // ── PDF download helper ──────────────────────────────

    const downloadPdf = async (doc: DocEntry) => {
        if (!userId || !token) return;
        try {
            const invoicePayload = {
                invoice_number: doc.number,
                date: doc.date,
                emitter: { name: settings.company_name || "Mon Entreprise", address: settings.address || "", tax_id: settings.tax_id || "" },
                client: { name: doc.client, address: "", tax_id: "" },
                lines: [{ description: `${DOC_TYPE_CONFIG[doc.type].label} — ${doc.client}`, quantity: 1, unit_price: doc.amount, vat_rate: settings.default_vat_rate || 19 }],
                payment_terms: settings.default_payment_terms || "Paiement à 30 jours",
            };
            const res = await fetch("/ai/api/fatoora/generate-pdf", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ invoice: invoicePayload, user_id: userId }),
            });
            if (!res.ok) throw new Error("PDF generation failed");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = `${doc.number}.pdf`; a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error("PDF download error:", err);
            alert("Erreur lors de la génération du PDF. Vérifiez les paramètres de votre entreprise.");
        }
    };

    // ── XML download helper ──────────────────────────────

    const downloadXml = async (doc: DocEntry) => {
        if (!userId || !token) return;
        try {
            const invoicePayload = {
                invoice_number: doc.number,
                date: doc.date,
                emitter: { name: settings.company_name || "Mon Entreprise", address: settings.address || "", tax_id: settings.tax_id || "" },
                client: { name: doc.client, address: "", tax_id: "" },
                lines: [{ description: `${DOC_TYPE_CONFIG[doc.type].label} — ${doc.client}`, quantity: 1, unit_price: doc.amount, vat_rate: settings.default_vat_rate || 19 }],
                payment_terms: settings.default_payment_terms || "Paiement à 30 jours",
            };
            const res = await fetch("/ai/api/fatoora/generate-xml", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ invoice: invoicePayload }),
            });
            if (!res.ok) throw new Error("XML generation failed");
            const data = await res.json();
            const blob = new Blob([data.xml], { type: "application/xml" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = `${doc.number}.xml`; a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error("XML download error:", err);
            alert("Erreur lors de la génération du XML TEIF.");
        }
    };

    // ── Report PDF generation ────────────────────────────

    const generateReport = async (type: "ca" | "tresorerie" | "impayes" | "tva") => {
        const reportPrompts: Record<string, string> = {
            ca: `Génère un rapport professionnel et détaillé du chiffre d'affaires. Voici les données:\n${JSON.stringify(DEMO_DOCS.filter(d => d.type === "facture"), null, 2)}\nInclus: total CA, ventilation par client, comparaison mensuelle, et recommandations.`,
            tresorerie: `Génère un rapport de trésorerie professionnel. Voici les mouvements:\n${JSON.stringify(DEMO_TREASURY, null, 2)}\nInclus: entrées, sorties, solde net, tendances et prévisions.`,
            impayes: `Génère un rapport des impayés avec recommandations de relance. Voici les factures en retard:\n${JSON.stringify(DEMO_DOCS.filter(d => d.status === "overdue"), null, 2)}\nInclus: montant total dû, ancienneté, et plan de relance recommandé.`,
            tva: `Génère un rapport fiscal TVA mensuel. Voici les factures:\n${JSON.stringify(DEMO_DOCS.filter(d => d.type === "facture"), null, 2)}\nInclus: détail par taux TVA (7%, 13%, 19%), base imposable, montant collecté, et déclaration mensuelle.`,
        };
        setActiveTab("chat");
        await new Promise(r => setTimeout(r, 200));
        await handleSend(reportPrompts[type]);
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

    const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
        { key: "dashboard",  label: "Dashboard",     icon: <IconDashboard /> },
        { key: "chat",       label: "Assistant IA",   icon: <IconChat /> },
        { key: "documents",  label: "Documents",      icon: <IconDocs /> },
        { key: "treasury",   label: "Trésorerie",     icon: <IconTreasury /> },
        { key: "reporting",  label: "Reporting",       icon: <IconReporting /> },
        { key: "settings",   label: "Paramètres",     icon: <IconSettings /> },
    ];

    // ── Render message with full markdown ────────────────

    const renderMarkdown = (content: string) => (
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={MarkdownRenderers}>
            {content}
        </ReactMarkdown>
    );

    return (
        <div className="fatoora-app">
            {/* ── Sidebar ── */}
            <aside className="fatoora-sidebar">
                <div className="fatoora-sidebar-brand">
                    <div className="fatoora-brand-icon"><FatooraLogo size={32} /></div>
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
                                <IconDocs /> Nouveau document
                            </button>
                        </div>

                        {/* Stats cards */}
                        <div className="fatoora-stats-grid">
                            <div className="fatoora-stat-card green">
                                <div className="fatoora-stat-icon green"><IconTrendUp /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{totalRevenue.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Chiffre d'affaires</span>
                                </div>
                                <div className="fatoora-stat-trend up">+12.5%</div>
                            </div>
                            <div className="fatoora-stat-card blue">
                                <div className="fatoora-stat-icon blue"><IconClock /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{totalPending.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">En attente</span>
                                </div>
                                <div className="fatoora-stat-trend neutral">{DEMO_DOCS.filter(d => d.status === "sent").length} docs</div>
                            </div>
                            <div className="fatoora-stat-card red">
                                <div className="fatoora-stat-icon red"><IconAlertTriangle /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{totalOverdue.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">En retard</span>
                                </div>
                                <div className="fatoora-stat-trend down">{DEMO_DOCS.filter(d => d.status === "overdue").length} docs</div>
                            </div>
                            <div className="fatoora-stat-card purple">
                                <div className="fatoora-stat-icon purple"><IconBuilding /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{treasuryBalance.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Solde trésorerie</span>
                                </div>
                                <div className={`fatoora-stat-trend ${treasuryBalance >= 0 ? "up" : "down"}`}>{treasuryBalance >= 0 ? "+" : ""}{((treasuryBalance / 10000) * 100).toFixed(1)}%</div>
                            </div>
                        </div>

                        {/* Revenue chart + Document breakdown + Quick actions */}
                        <div className="fatoora-dashboard-grid three-col">
                            {/* Area chart — CA mensuel */}
                            <div className="fatoora-card fatoora-chart-card span-2">
                                <h3 className="fatoora-card-title"><IconBarChart /> Évolution du chiffre d'affaires</h3>
                                <ResponsiveContainer width="100%" height={240}>
                                    <AreaChart data={[
                                        { month: "Oct", ca: 4500, depenses: 2800 },
                                        { month: "Nov", ca: 6200, depenses: 3100 },
                                        { month: "Déc", ca: 3800, depenses: 2600 },
                                        { month: "Jan", ca: 7200, depenses: 3400 },
                                        { month: "Fév", ca: 8500, depenses: 3800 },
                                        { month: "Mar", ca: 5950, depenses: 2950 },
                                    ]} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="gradCA" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#059669" stopOpacity={0.3} />
                                                <stop offset="100%" stopColor="#059669" stopOpacity={0.02} />
                                            </linearGradient>
                                            <linearGradient id="gradDep" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.2} />
                                                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.02} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                        <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#94a3b8" }} />
                                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                                        <Tooltip formatter={(value: number) => `${value.toLocaleString("fr-TN")} TND`} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", fontSize: 13 }} />
                                        <Area type="monotone" dataKey="ca" stroke="#059669" strokeWidth={2.5} fill="url(#gradCA)" name="Chiffre d'affaires" />
                                        <Area type="monotone" dataKey="depenses" stroke="#f59e0b" strokeWidth={2} fill="url(#gradDep)" name="Dépenses" strokeDasharray="5 5" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Pie chart — Répartition documents */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title"><IconPieChart /> Répartition</h3>
                                <ResponsiveContainer width="100%" height={200}>
                                    <PieChart>
                                        <Pie
                                            data={[
                                                { name: "Factures", value: DEMO_DOCS.filter(d => d.type === "facture").length, color: "#059669" },
                                                { name: "Devis", value: DEMO_DOCS.filter(d => d.type === "devis").length, color: "#d97706" },
                                                { name: "BC", value: DEMO_DOCS.filter(d => d.type === "bon_commande").length, color: "#7c3aed" },
                                                { name: "BL", value: DEMO_DOCS.filter(d => d.type === "bon_livraison").length, color: "#2563eb" },
                                            ]}
                                            cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={4} dataKey="value"
                                        >
                                            {[
                                                { name: "Factures", value: DEMO_DOCS.filter(d => d.type === "facture").length, color: "#059669" },
                                                { name: "Devis", value: DEMO_DOCS.filter(d => d.type === "devis").length, color: "#d97706" },
                                                { name: "BC", value: DEMO_DOCS.filter(d => d.type === "bon_commande").length, color: "#7c3aed" },
                                                { name: "BL", value: DEMO_DOCS.filter(d => d.type === "bon_livraison").length, color: "#2563eb" },
                                            ].map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12, border: "1px solid #e2e8f0" }} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="fatoora-pie-legend">
                                    {[
                                        { label: "Factures", color: "#059669" },
                                        { label: "Devis", color: "#d97706" },
                                        { label: "BC", color: "#7c3aed" },
                                        { label: "BL", color: "#2563eb" },
                                    ].map((item, i) => (
                                        <div key={i} className="fatoora-pie-legend-item">
                                            <span className="fatoora-pie-dot" style={{ background: item.color }} />
                                            <span>{item.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Status breakdown bar chart + Quick actions */}
                        <div className="fatoora-dashboard-grid">
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title"><IconReporting /> Statut des factures</h3>
                                <ResponsiveContainer width="100%" height={180}>
                                    <BarChart data={[
                                        { status: "Payées", count: DEMO_DOCS.filter(d => d.status === "paid").length, fill: "#059669" },
                                        { status: "Envoyées", count: DEMO_DOCS.filter(d => d.status === "sent").length, fill: "#2563eb" },
                                        { status: "Brouillons", count: DEMO_DOCS.filter(d => d.status === "draft").length, fill: "#94a3b8" },
                                        { status: "En retard", count: DEMO_DOCS.filter(d => d.status === "overdue").length, fill: "#dc2626" },
                                    ]} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                        <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} allowDecimals={false} />
                                        <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12, border: "1px solid #e2e8f0" }} />
                                        <Bar dataKey="count" name="Documents" radius={[6, 6, 0, 0]} barSize={36}>
                                            {[
                                                { fill: "#059669" }, { fill: "#2563eb" }, { fill: "#94a3b8" }, { fill: "#dc2626" },
                                            ].map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.fill} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title"><IconZap /> Actions rapides</h3>
                                <div className="fatoora-quick-actions">
                                    {(Object.keys(DOC_TYPE_CONFIG) as DocType[]).map((dt) => {
                                        const cfg = DOC_TYPE_CONFIG[dt];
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
                                <h3 className="fatoora-card-title"><IconFileText /> Documents récents</h3>
                                <button className="fatoora-link-btn" onClick={() => setActiveTab("documents")}>Voir tout &rarr;</button>
                            </div>
                            <div className="fatoora-docs-table">
                                <div className="fatoora-docs-thead">
                                    <span>Document</span><span>Client</span><span>Montant</span><span>Statut</span><span>Date</span>
                                </div>
                                {DEMO_DOCS.slice(0, 4).map((doc) => (
                                    <div key={doc.id} className="fatoora-docs-row">
                                        <span className="fatoora-doc-ref">
                                            <span className="fatoora-doc-type-dot" style={{ background: DOC_TYPE_CONFIG[doc.type].color }} />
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
                        <div className="fatoora-chat-messages" ref={messagesContainerRef}>
                            {messages.length === 0 ? (
                                <div className="fatoora-empty">
                                    <div className="fatoora-empty-icon-wrap">
                                        <FatooraLogo size={48} />
                                    </div>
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
                                        {msg.role === "assistant" && <div className="fatoora-msg-avatar"><FatooraLogo size={24} /></div>}
                                        <div className={`fatoora-msg-bubble ${msg.role}`}>
                                            {msg.role === "assistant" ? (
                                                <>
                                                    {renderMarkdown(msg.content)}
                                                    {isStreaming && idx === messages.length - 1 && <span className="fatoora-cursor" />}
                                                </>
                                            ) : msg.content}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                        <div className="fatoora-chat-input-area">
                            <div className="fatoora-input-box">
                                <textarea ref={textareaRef} className="fatoora-textarea" value={input}
                                    onChange={(e) => { setInput(e.target.value); const ta = e.target; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; }}
                                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                                    placeholder="Décrivez votre document ou posez une question fiscale..." rows={1} disabled={isStreaming} />
                                <button className="fatoora-send-btn" onClick={() => handleSend()} disabled={!input.trim() || isStreaming}>
                                    <IconSend />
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
                            <button className="fatoora-action-btn primary" onClick={() => setActiveTab("chat")}>
                                <IconChat /> Créer via IA
                            </button>
                        </div>

                        {/* Filter tabs */}
                        <div className="fatoora-filter-tabs">
                            <button className={`fatoora-filter-tab ${docFilter === "all" ? "active" : ""}`} onClick={() => setDocFilter("all")}>
                                Tous <span className="fatoora-filter-count">{DEMO_DOCS.length}</span>
                            </button>
                            {(Object.keys(DOC_TYPE_CONFIG) as DocType[]).map((dt) => (
                                <button key={dt} className={`fatoora-filter-tab ${docFilter === dt ? "active" : ""}`} onClick={() => setDocFilter(dt)}>
                                    <span className="filter-tab-icon">{DOC_TYPE_CONFIG[dt].icon}</span> {DOC_TYPE_CONFIG[dt].label}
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
                                        <span className="fatoora-doc-type-badge" style={{ background: DOC_TYPE_CONFIG[doc.type].color + "14", color: DOC_TYPE_CONFIG[doc.type].color }}>
                                            <span className="doc-type-icon">{DOC_TYPE_CONFIG[doc.type].icon}</span> {DOC_TYPE_CONFIG[doc.type].label}
                                        </span>
                                        <span className="fatoora-doc-ref-bold">{doc.number}</span>
                                        <span className="fatoora-doc-client">{doc.client}</span>
                                        <span className="fatoora-doc-amount">{doc.amount.toLocaleString("fr-TN")} TND</span>
                                        <span>{statusBadge(doc.status)}</span>
                                        <span className="fatoora-doc-date">{doc.date}</span>
                                        <span className="fatoora-doc-actions">
                                            <button className="fatoora-icon-btn" title="Télécharger PDF" onClick={() => downloadPdf(doc)}>
                                                <IconDownload />
                                            </button>
                                            <button className="fatoora-icon-btn" title="XML TEIF" onClick={() => downloadXml(doc)}>
                                                <IconFileText />
                                            </button>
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
                                <div className="fatoora-stat-icon green"><IconArrowUp /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{DEMO_TREASURY.filter(t => t.type === "in").reduce((s, t) => s + t.amount, 0).toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Entrées</span>
                                </div>
                            </div>
                            <div className="fatoora-stat-card red">
                                <div className="fatoora-stat-icon red"><IconArrowDown /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{DEMO_TREASURY.filter(t => t.type === "out").reduce((s, t) => s + t.amount, 0).toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Sorties</span>
                                </div>
                            </div>
                            <div className="fatoora-stat-card purple">
                                <div className="fatoora-stat-icon purple"><IconTreasury /></div>
                                <div className="fatoora-stat-content">
                                    <span className="fatoora-stat-value">{treasuryBalance.toLocaleString("fr-TN")} TND</span>
                                    <span className="fatoora-stat-label">Solde net</span>
                                </div>
                            </div>
                        </div>

                        {/* Treasury timeline */}
                        <div className="fatoora-card">
                            <h3 className="fatoora-card-title"><IconCalendar /> Mouvements récents</h3>
                            <div className="fatoora-treasury-list">
                                {DEMO_TREASURY.map((entry) => (
                                    <div key={entry.id} className={`fatoora-treasury-row ${entry.type}`}>
                                        <div className={`fatoora-treasury-indicator ${entry.type}`}>
                                            {entry.type === "in" ? <IconArrowUp /> : <IconArrowDown />}
                                        </div>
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
                        </div>

                        {/* Summary card */}
                        <div className="fatoora-report-summary">
                            <h3 className="fatoora-card-title"><IconPieChart /> Résumé du mois en cours</h3>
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
                                <div className="fatoora-report-icon green"><IconBarChart /></div>
                                <div className="fatoora-report-info">
                                    <h4>Rapport de chiffre d'affaires</h4>
                                    <p>Analyse complète de vos revenus, ventilation par client et par type de document.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => generateReport("ca")}><IconDownload /> Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>

                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon blue"><IconCreditCard /></div>
                                <div className="fatoora-report-info">
                                    <h4>Rapport de trésorerie</h4>
                                    <p>Suivi des flux entrants/sortants, solde de trésorerie et prévisions.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => generateReport("tresorerie")}><IconDownload /> Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>

                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon purple"><IconClipboard /></div>
                                <div className="fatoora-report-info">
                                    <h4>État des impayés</h4>
                                    <p>Liste des factures en retard avec relances recommandées et montants dus.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => generateReport("impayes")}><IconDownload /> Générer PDF</button>
                                    <button className="fatoora-report-btn">Aperçu</button>
                                </div>
                            </div>

                            <div className="fatoora-report-card">
                                <div className="fatoora-report-icon amber"><IconFlag /></div>
                                <div className="fatoora-report-info">
                                    <h4>Rapport fiscal (TVA)</h4>
                                    <p>Déclaration TVA mensuelle avec détail par taux, base imposable et montant collecté.</p>
                                </div>
                                <div className="fatoora-report-actions">
                                    <button className="fatoora-report-btn primary" onClick={() => generateReport("tva")}><IconDownload /> Générer PDF</button>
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
                                <h3 className="fatoora-card-title"><IconImage /> Logo de l'entreprise</h3>
                                <div className="fatoora-logo-upload">
                                    {logoPreview ? (
                                        <div className="fatoora-logo-preview">
                                            <img src={logoPreview} alt="Logo" />
                                            <button className="fatoora-logo-delete" onClick={handleDeleteLogo}><IconXMark /></button>
                                        </div>
                                    ) : (
                                        <button className="fatoora-logo-upload-btn" onClick={() => logoInputRef.current?.click()}>
                                            <IconImage />
                                            <span>Uploader votre logo</span>
                                        </button>
                                    )}
                                    <input ref={logoInputRef} type="file" accept="image/*" hidden onChange={handleLogoUpload} />
                                </div>
                            </div>

                            {/* Company info card */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title"><IconBuilding /> Informations entreprise</h3>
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
                                <h3 className="fatoora-card-title"><IconTreasury /> Coordonnées bancaires</h3>
                                <div className="fatoora-form-grid">
                                    <div className="fatoora-field"><label>Banque</label><input className="fatoora-settings-input" value={settings.bank_name} onChange={(e) => updateField("bank_name", e.target.value)} placeholder="Ex: BIAT" /></div>
                                    <div className="fatoora-field"><label>RIB</label><input className="fatoora-settings-input" value={settings.bank_rib} onChange={(e) => updateField("bank_rib", e.target.value)} placeholder="XX XXX XXXXX XXXXXXXXXX XX" /></div>
                                </div>
                            </div>

                            {/* Defaults card */}
                            <div className="fatoora-card">
                                <h3 className="fatoora-card-title"><IconSettings /> Paramètres par défaut</h3>
                                <div className="fatoora-form-grid">
                                    <div className="fatoora-field"><label>Conditions de paiement</label><input className="fatoora-settings-input" value={settings.default_payment_terms} onChange={(e) => updateField("default_payment_terms", e.target.value)} /></div>
                                    <div className="fatoora-field"><label>TVA par défaut (%)</label><input className="fatoora-settings-input" type="number" value={settings.default_vat_rate} onChange={(e) => updateField("default_vat_rate", parseFloat(e.target.value) || 19)} /></div>
                                </div>
                            </div>
                        </div>

                        <div className="fatoora-settings-save-bar">
                            <button className="fatoora-action-btn primary save-btn" onClick={handleSaveSettings} disabled={settingsSaving}>
                                {settingsSaved ? <><IconCheck /> Enregistré !</> : settingsSaving ? "Enregistrement..." : <><IconSave /> Enregistrer les paramètres</>}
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
                        {chatbotOpen ? <IconXMark /> : <IconMessageCircle />}
                        {!chatbotOpen && <span className="fab-pulse" />}
                    </button>

                    {chatbotOpen && (
                        <div className="fatoora-chatbot-window">
                            <div className="fatoora-chatbot-header">
                                <div className="fatoora-chatbot-header-icon"><FatooraLogo size={28} /></div>
                                <div className="fatoora-chatbot-header-text">
                                    <h4>Fatoora Assistant</h4>
                                    <p>Posez vos questions sur vos données</p>
                                </div>
                            </div>

                            <div className="fatoora-chatbot-messages" ref={chatbotContainerRef}>
                                {chatbotMessages.length === 0 && (
                                    <div className="fatoora-chatbot-empty">
                                        <div className="fatoora-chatbot-empty-icon"><IconMessageCircle /></div>
                                        <p className="fatoora-chatbot-empty-title">Comment puis-je vous aider ?</p>
                                        <p className="fatoora-chatbot-empty-sub">Posez des questions sur vos ventes, commandes, livraisons ou rapports.</p>
                                    </div>
                                )}
                                {chatbotMessages.map((msg, idx) => (
                                    <div key={idx} className={`fatoora-msg-row ${msg.role}`}>
                                        {msg.role === "assistant" && <div className="fatoora-msg-avatar small"><FatooraLogo size={20} /></div>}
                                        <div className={`fatoora-msg-bubble ${msg.role} small`}>
                                            {msg.role === "assistant" ? (
                                                <>
                                                    {renderMarkdown(msg.content)}
                                                    {chatbotStreaming && idx === chatbotMessages.length - 1 && <span className="fatoora-cursor" />}
                                                </>
                                            ) : msg.content}
                                        </div>
                                    </div>
                                ))}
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
                                        <IconSend />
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
