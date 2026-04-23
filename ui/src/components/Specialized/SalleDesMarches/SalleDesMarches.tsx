import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    TrendingUp,
    TrendingDown,
    Minus,
    Send,
    Sparkles,
    Activity,
    RefreshCw,
    Bell,
    Briefcase,
    FileText,
    Calculator,
    Shield,
    ChevronRight,
    ChevronDown,
    Check,
    Clock,
    LayoutDashboard,
    FileSpreadsheet,
    Download,
} from "lucide-react";
import {
    fetchFxBasket,
    chatSalleMarches,
    computeForward,
    SalleMarchesChatError,
    type FxPair,
    type ChatMessage,
} from "../../../api/salleMarches";
import keycloak from "../../../auth/keycloak";
import {
    buildBlotter,
    buildIntradayPnl,
    buildExposure,
    buildVolumeByProduct,
    buildTopCounterparties,
    buildKpis,
} from "./demoData";
import SalleDesMarchesDashboard from "./SalleDesMarchesDashboard";
import {
    exportDailyReportPdf,
    exportBlotterXlsx,
} from "./exports";
import "./SalleDesMarches.css";

type MorningBriefItem = {
    tag: "BCT" | "Fed" | "BCE" | "Marché";
    title: string;
    body: string;
};

type Position = {
    id: string;
    product: string;
    pair: string;
    side: "Achat" | "Vente";
    notional: string;
    rate: string;
    valueDate: string;
    pnl: number;
};

type ChatBubble = ChatMessage & { error?: boolean };

// ─────────────────────────────────────────────────────────────────────────
// Custom dropdown — replaces the native <select> everywhere in this screen.
// Keyboard (Enter / ArrowUp / ArrowDown / Escape), click-outside-to-close,
// floating panel with blur and MindState pink focus.
// ─────────────────────────────────────────────────────────────────────────
type DropdownOption<T extends string> = { value: T; label: React.ReactNode; hint?: string };

interface DropdownProps<T extends string> {
    value: T;
    options: DropdownOption<T>[];
    onChange: (v: T) => void;
    placeholder?: string;
    ariaLabel?: string;
}

function Dropdown<T extends string>({ value, options, onChange, placeholder, ariaLabel }: DropdownProps<T>) {
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState<number>(() => Math.max(0, options.findIndex((o) => o.value === value)));
    const rootRef = useRef<HTMLDivElement | null>(null);
    const listRef = useRef<HTMLUListElement | null>(null);

    useEffect(() => {
        if (!open) return;
        const handler = (e: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const idx = Math.max(0, options.findIndex((o) => o.value === value));
        setHighlight(idx);
    }, [open, options, value]);

    useEffect(() => {
        if (!open || !listRef.current) return;
        const el = listRef.current.children[highlight] as HTMLElement | undefined;
        el?.scrollIntoView({ block: "nearest" });
    }, [highlight, open]);

    const currentOption = options.find((o) => o.value === value);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
            if (!open) { setOpen(true); e.preventDefault(); return; }
            const opt = options[highlight];
            if (opt) { onChange(opt.value); setOpen(false); e.preventDefault(); }
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) setOpen(true);
            else setHighlight((h) => Math.min(options.length - 1, h + 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) setOpen(true);
            else setHighlight((h) => Math.max(0, h - 1));
        } else if (e.key === "Escape") {
            setOpen(false);
        }
    };

    return (
        <div className={`sdm-dd${open ? " sdm-dd-open" : ""}`} ref={rootRef} onKeyDown={onKeyDown}>
            <button
                type="button"
                className="sdm-dd-trigger"
                onClick={() => setOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
            >
                <span className={`sdm-dd-value${currentOption ? "" : " sdm-dd-placeholder"}`}>
                    {currentOption ? currentOption.label : placeholder || "Sélectionner"}
                </span>
                <ChevronDown size={15} strokeWidth={2} className="sdm-dd-chevron" />
            </button>
            {open && (
                <div className="sdm-dd-panel" role="listbox">
                    <ul className="sdm-dd-list" ref={listRef}>
                        {options.map((opt, i) => {
                            const selected = opt.value === value;
                            return (
                                <li
                                    key={opt.value}
                                    role="option"
                                    aria-selected={selected}
                                    className={`sdm-dd-option${selected ? " sdm-dd-option-selected" : ""}${i === highlight ? " sdm-dd-option-highlight" : ""}`}
                                    onMouseEnter={() => setHighlight(i)}
                                    onClick={() => { onChange(opt.value); setOpen(false); }}
                                >
                                    <span className="sdm-dd-option-label">
                                        {opt.label}
                                        {opt.hint && <span className="sdm-dd-option-hint">{opt.hint}</span>}
                                    </span>
                                    {selected && <Check size={14} strokeWidth={2.4} className="sdm-dd-option-check" />}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </div>
    );
}

type DealDraft = {
    counterparty: string;
    product: "Spot" | "Forward" | "Swap" | "Option";
    pair: string;
    side: "Achat" | "Vente";
    notional: string;
    rate: string;
    valueDate: string;
};

const SalleDesMarches: React.FC = () => {
    const navigate = useNavigate();

    // ── FX basket state ──────────────────────────────────────────────────────
    const [basket, setBasket] = useState<FxPair[]>([]);
    const [loadingBasket, setLoadingBasket] = useState(true);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

    const refreshBasket = async () => {
        setLoadingBasket(true);
        const data = await fetchFxBasket();
        setBasket(data);
        setLastRefresh(new Date());
        setLoadingBasket(false);
    };

    useEffect(() => {
        refreshBasket();
        const id = window.setInterval(refreshBasket, 45_000); // live refresh
        return () => window.clearInterval(id);
    }, []);

    // ── Chat state ───────────────────────────────────────────────────────────
    const [chatInput, setChatInput] = useState("");
    const [chatBusy, setChatBusy] = useState(false);
    const [messages, setMessages] = useState<ChatBubble[]>([
        {
            role: "assistant",
            content:
                "Bonjour. Je suis l'assistant IA de la salle des marchés d'Amen Bank. Demandez-moi une cotation, une stratégie de couverture, ou un brief marché. Exemple : « Client exporte 500k EUR à 60j, meilleure stratégie ? »",
        },
    ]);
    const chatScrollRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
    }, [messages, chatBusy]);

    const sendMessage = async () => {
        const q = chatInput.trim();
        if (!q || chatBusy) return;
        setMessages((prev) => [...prev, { role: "user", content: q }]);
        setChatInput("");
        setChatBusy(true);
        try {
            // Only the non-error history is passed to the model.
            const context = messages.filter((m) => !m.error).map<ChatMessage>(({ role, content }) => ({ role, content }));
            const reply = await chatSalleMarches(q, context);
            setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
        } catch (err) {
            const msg = err instanceof SalleMarchesChatError
                ? `⚠️ **${err.kind === "missing_key" ? "Clé Nebius manquante" : err.kind === "http" ? "Erreur API Nebius" : err.kind === "network" ? "Erreur réseau" : "Réponse invalide"}**\n${err.message}`
                : `⚠️ **Erreur inattendue**\n${err instanceof Error ? err.message : String(err)}`;
            setMessages((prev) => [...prev, { role: "assistant", content: msg, error: true }]);
        } finally {
            setChatBusy(false);
        }
    };

    // ── Forward simulator state ──────────────────────────────────────────────
    const usdPair = basket.find((p) => p.quote === "USD");
    const [fwdQuote, setFwdQuote] = useState("USD");
    const [fwdDirection, setFwdDirection] = useState<"buy" | "sell">("buy");
    const [fwdAmount, setFwdAmount] = useState("250000");
    const [fwdDays, setFwdDays] = useState("90");
    const [fwdTnd, setFwdTnd] = useState("8.00");
    const [fwdForeign, setFwdForeign] = useState("4.30");

    const forwardResult = useMemo(() => {
        const pair = basket.find((p) => p.quote === fwdQuote);
        if (!pair) return null;
        return computeForward({
            spot: pair.mid,
            daysAhead: Number(fwdDays) || 0,
            tndRate: Number(fwdTnd) || 0,
            foreignRate: Number(fwdForeign) || 0,
            direction: fwdDirection,
        });
    }, [basket, fwdQuote, fwdDays, fwdTnd, fwdForeign, fwdDirection]);

    // ── Morning brief (static — curated for demo) ───────────────────────────
    const briefItems: MorningBriefItem[] = [
        {
            tag: "BCT",
            title: "Taux directeur maintenu à 8.00%",
            body: "Conseil d'administration BCT — maintien du taux, communiqué axé inflation (7.2% YoY). TMM ~7.95%.",
        },
        {
            tag: "Fed",
            title: "FOMC : pause attendue",
            body: "Marchés pricent une pause jeudi, dot plot surveillé. Impact sur différentiel USD/TND : neutre à court terme.",
        },
        {
            tag: "BCE",
            title: "Discours Lagarde prudent",
            body: "Désinflation continue mais risques haussiers mentionnés. EUR/USD teste 1.0860, résistance clé.",
        },
        {
            tag: "Marché",
            title: "Points de swap 3M stables",
            body: "TND/USD 3M : +180 pips. TND/EUR 3M : +145 pips. Liquidité interbancaire satisfaisante.",
        },
    ];

    // ── Positions (demo data) ───────────────────────────────────────────────
    const positions: Position[] = [
        { id: "D-2087", product: "Forward", pair: "TND/USD", side: "Vente", notional: "500 000 USD", rate: "3.1480", valueDate: "23/07/26", pnl: 4800 },
        { id: "D-2091", product: "Spot", pair: "TND/EUR", side: "Achat", notional: "250 000 EUR", rate: "3.3875", valueDate: "25/04/26", pnl: -1250 },
        { id: "D-2094", product: "Swap", pair: "TND/USD", side: "Achat", notional: "1 000 000 USD", rate: "3.1255", valueDate: "23/05/26", pnl: 9200 },
        { id: "D-2098", product: "Option", pair: "TND/GBP", side: "Vente", notional: "100 000 GBP", rate: "3.9900", valueDate: "30/06/26", pnl: 780 },
    ];
    const totalPnl = positions.reduce((acc, p) => acc + p.pnl, 0);

    // ── Deal capture ─────────────────────────────────────────────────────────
    const [deal, setDeal] = useState<DealDraft>({
        counterparty: "",
        product: "Forward",
        pair: "TND/USD",
        side: "Achat",
        notional: "",
        rate: "",
        valueDate: "",
    });
    const [dealSaved, setDealSaved] = useState(false);
    const saveDeal = () => {
        if (!deal.counterparty || !deal.notional || !deal.rate) return;
        setDealSaved(true);
        window.setTimeout(() => setDealSaved(false), 2500);
        setDeal({ ...deal, counterparty: "", notional: "", rate: "", valueDate: "" });
    };

    // ── Header date/time ─────────────────────────────────────────────────────
    const [now, setNow] = useState(new Date());
    useEffect(() => {
        const id = window.setInterval(() => setNow(new Date()), 1_000);
        return () => window.clearInterval(id);
    }, []);
    const dateStr = now.toLocaleDateString("fr-FR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
    const timeStr = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

    // ── Suggested prompts ────────────────────────────────────────────────────
    const quickPrompts = [
        "Client importe 250k USD à 90j, quelle stratégie ?",
        "Brief BCT du matin, impact TND ?",
        "Différence entre forward sec et collar zero-cost ?",
        "Risque réglementaire sur les NDF en Tunisie ?",
    ];

    // ── Current user (Keycloak token) ────────────────────────────────────────
    const userName = useMemo(() => {
        const parsed = keycloak.tokenParsed as
            | { name?: string; given_name?: string; family_name?: string; preferred_username?: string; email?: string }
            | undefined;
        if (!parsed) return "Opérateur salle";
        if (parsed.given_name || parsed.family_name) {
            return [parsed.given_name, parsed.family_name].filter(Boolean).join(" ");
        }
        return parsed.name || parsed.preferred_username || parsed.email || "Opérateur salle";
    }, []);

    // ── Demo data (deterministic per day, re-seeded every midnight via `now`) ─
    const demoDate = useMemo(() => {
        // Seed changes only when the local date flips — don't regenerate every second.
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }, [now.getFullYear(), now.getMonth(), now.getDate()]);

    const blotter = useMemo(() => buildBlotter(22, demoDate), [demoDate]);
    const kpis = useMemo(() => buildKpis(blotter), [blotter]);
    const intraday = useMemo(() => buildIntradayPnl(blotter, demoDate), [blotter, demoDate]);
    const exposures = useMemo(() => buildExposure(blotter), [blotter]);
    const volumeByProduct = useMemo(() => buildVolumeByProduct(blotter), [blotter]);
    const topCounterparties = useMemo(() => buildTopCounterparties(blotter, 5), [blotter]);

    // ── Tab + export state ───────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState<"trading" | "dashboard">("trading");
    const [period, setPeriod] = useState<"Jour" | "Semaine" | "Mois" | "Trimestre">("Jour");
    const [exportOpen, setExportOpen] = useState(false);
    const [exportBusy, setExportBusy] = useState<null | "pdf" | "xlsx">(null);
    const exportRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!exportOpen) return;
        const handler = (e: MouseEvent) => {
            if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [exportOpen]);

    const handleExportPdf = async () => {
        if (exportBusy) return;
        setExportBusy("pdf");
        try {
            await exportDailyReportPdf({
                userName,
                generatedAt: new Date(),
                basket,
                blotter,
                kpis,
                exposures,
                topCounterparties,
                volumeByProduct,
                brief: briefItems,
            });
        } catch {
            /* silent — demo never crashes on export */
        } finally {
            setExportBusy(null);
            setExportOpen(false);
        }
    };

    const handleExportXlsx = () => {
        if (exportBusy) return;
        setExportBusy("xlsx");
        try {
            exportBlotterXlsx({
                generatedAt: new Date(),
                basket,
                blotter,
                kpis,
                exposures,
                volumeByProduct,
                topCounterparties,
            });
        } catch {
            /* silent */
        } finally {
            setExportBusy(null);
            setExportOpen(false);
        }
    };

    return (
        <div className="sdm-page">
            {/* ═══════════════════════════════════════ Header ═══════════════════════════════════════ */}
            <header className="sdm-header">
                <div className="sdm-header-left">
                    <button className="sdm-back" onClick={() => navigate("/agents")} aria-label="Retour">
                        <ArrowLeft size={18} strokeWidth={2} />
                    </button>
                    <div className="sdm-brand">
                        <img src="/amen_bank_logo.png" alt="Amen Bank" className="sdm-brand-logo" />
                        <div className="sdm-brand-divider" />
                        <div>
                            <div className="sdm-brand-title">Salle des Marchés</div>
                            <div className="sdm-brand-sub">Siège · FX &amp; Trésorerie</div>
                        </div>
                    </div>
                </div>
                <div className="sdm-header-right">
                    <div className="sdm-tabs" role="tablist" aria-label="Vues Salle des Marchés">
                        <button
                            role="tab"
                            aria-selected={activeTab === "trading"}
                            className={`sdm-tab${activeTab === "trading" ? " sdm-tab-on" : ""}`}
                            onClick={() => setActiveTab("trading")}
                        >
                            <Activity size={13} strokeWidth={2} />
                            <span>Trading</span>
                        </button>
                        <button
                            role="tab"
                            aria-selected={activeTab === "dashboard"}
                            className={`sdm-tab${activeTab === "dashboard" ? " sdm-tab-on" : ""}`}
                            onClick={() => setActiveTab("dashboard")}
                        >
                            <LayoutDashboard size={13} strokeWidth={2} />
                            <span>Dashboard</span>
                        </button>
                    </div>

                    <div className="sdm-export" ref={exportRef}>
                        <button
                            className="sdm-export-btn"
                            onClick={() => setExportOpen((v) => !v)}
                            disabled={exportBusy !== null}
                            aria-haspopup="menu"
                            aria-expanded={exportOpen}
                        >
                            <Download size={13} strokeWidth={2.2} />
                            <span>{exportBusy ? "Export…" : "Exporter"}</span>
                            <ChevronDown size={13} strokeWidth={2} />
                        </button>
                        {exportOpen && (
                            <div className="sdm-export-panel" role="menu">
                                <button
                                    className="sdm-export-item"
                                    onClick={handleExportPdf}
                                    disabled={exportBusy !== null}
                                    role="menuitem"
                                >
                                    <span className="sdm-export-icon sdm-export-icon-pdf">
                                        <FileText size={15} strokeWidth={2} />
                                    </span>
                                    <span className="sdm-export-text">
                                        <span className="sdm-export-title">Rapport journalier (PDF)</span>
                                        <span className="sdm-export-sub">KPIs · panier FX · blotter · brief</span>
                                    </span>
                                </button>
                                <button
                                    className="sdm-export-item"
                                    onClick={handleExportXlsx}
                                    disabled={exportBusy !== null}
                                    role="menuitem"
                                >
                                    <span className="sdm-export-icon sdm-export-icon-xls">
                                        <FileSpreadsheet size={15} strokeWidth={2} />
                                    </span>
                                    <span className="sdm-export-text">
                                        <span className="sdm-export-title">Blotter analyste (XLSX)</span>
                                        <span className="sdm-export-sub">3 feuilles · formules Excel</span>
                                    </span>
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="sdm-live">
                        <span className="sdm-live-dot" />
                        <span>LIVE</span>
                    </div>
                    <div className="sdm-clock">
                        <Clock size={14} strokeWidth={2} />
                        <span className="sdm-date">{dateStr}</span>
                        <span className="sdm-time">{timeStr}</span>
                    </div>
                </div>
            </header>

            {/* ═══════════════════════════════════════ Main content ═══════════════════════════════════════ */}
            {activeTab === "dashboard" ? (
                <SalleDesMarchesDashboard
                    userName={userName}
                    blotter={blotter}
                    kpis={kpis}
                    intraday={intraday}
                    exposures={exposures}
                    topCounterparties={topCounterparties}
                    volumeByProduct={volumeByProduct}
                    period={period}
                    onPeriodChange={setPeriod}
                />
            ) : (
            <div className="sdm-grid">
                {/* ─────────────────────────── Chat ─────────────────────────── */}
                <section className="sdm-col sdm-col-chat">
                    <div className="sdm-panel sdm-chat-panel">
                        <div className="sdm-panel-head">
                            <Sparkles size={14} strokeWidth={2} />
                            <span>Assistant IA · Amen Bank</span>
                        </div>
                        <div className="sdm-chat-scroll" ref={chatScrollRef}>
                            {messages.map((m, i) => (
                                <div key={i} className={`sdm-msg sdm-msg-${m.role}${m.error ? " sdm-msg-error" : ""}`}>
                                    {m.content.split("\n").map((line, j) => (
                                        <p key={j} dangerouslySetInnerHTML={{ __html: formatMd(line) }} />
                                    ))}
                                </div>
                            ))}
                            {chatBusy && (
                                <div className="sdm-msg sdm-msg-assistant sdm-msg-typing">
                                    <span className="sdm-dot" />
                                    <span className="sdm-dot" />
                                    <span className="sdm-dot" />
                                </div>
                            )}
                        </div>
                        <div className="sdm-chat-prompts">
                            {quickPrompts.map((p) => (
                                <button
                                    key={p}
                                    className="sdm-prompt-chip"
                                    onClick={() => setChatInput(p)}
                                    disabled={chatBusy}
                                >
                                    {p}
                                </button>
                            ))}
                        </div>
                        <div className="sdm-chat-inputbar">
                            <input
                                className="sdm-chat-input"
                                placeholder="Cotation, couverture, brief marché…"
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        sendMessage();
                                    }
                                }}
                                disabled={chatBusy}
                            />
                            <button className="sdm-chat-send" onClick={sendMessage} disabled={chatBusy || !chatInput.trim()}>
                                <Send size={15} strokeWidth={2.2} />
                            </button>
                        </div>
                    </div>
                </section>

                {/* ─────────────────────────── Centre : FX + Forward ─────────────────────────── */}
                <section className="sdm-col sdm-col-center">
                    <div className="sdm-panel">
                        <div className="sdm-panel-head sdm-panel-head-wide">
                            <div className="sdm-panel-head-left">
                                <Activity size={14} strokeWidth={2} />
                                <span>Panier BCT · Interbancaire TND</span>
                            </div>
                            <div className="sdm-panel-head-right">
                                <span className="sdm-refresh-time">
                                    maj {lastRefresh.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                                </span>
                                <button className="sdm-refresh-btn" onClick={refreshBasket} disabled={loadingBasket}>
                                    <RefreshCw size={13} strokeWidth={2} className={loadingBasket ? "sdm-spin" : ""} />
                                </button>
                            </div>
                        </div>
                        <div className="sdm-fx-table">
                            <div className="sdm-fx-row sdm-fx-head">
                                <span>Paire</span>
                                <span className="sdm-r">Bid</span>
                                <span className="sdm-r">Mid</span>
                                <span className="sdm-r">Ask</span>
                                <span className="sdm-r">Spread</span>
                                <span className="sdm-r">Var. J-1</span>
                            </div>
                            {basket.length === 0 && loadingBasket ? (
                                <div className="sdm-fx-empty">Chargement du panier…</div>
                            ) : (
                                basket.map((p) => {
                                    const up = p.changePct > 0;
                                    const flat = p.changePct === 0;
                                    return (
                                        <div key={p.pair} className="sdm-fx-row">
                                            <span className="sdm-fx-pair">{p.pair}</span>
                                            <span className="sdm-r sdm-mono">{p.bid.toFixed(4)}</span>
                                            <span className="sdm-r sdm-mono sdm-fx-mid">{p.mid.toFixed(4)}</span>
                                            <span className="sdm-r sdm-mono">{p.ask.toFixed(4)}</span>
                                            <span className="sdm-r sdm-mono sdm-muted">{p.spread.toFixed(4)}</span>
                                            <span className={`sdm-r sdm-mono sdm-var ${up ? "sdm-up" : flat ? "sdm-flat" : "sdm-down"}`}>
                                                {up ? <TrendingUp size={12} /> : flat ? <Minus size={12} /> : <TrendingDown size={12} />}
                                                {p.changePct > 0 ? "+" : ""}
                                                {p.changePct.toFixed(2)}%
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    <div className="sdm-panel">
                        <div className="sdm-panel-head">
                            <Calculator size={14} strokeWidth={2} />
                            <span>Simulateur forward · Couverture</span>
                        </div>
                        <div className="sdm-fwd-grid">
                            <div className="sdm-field">
                                <span>Devise</span>
                                <Dropdown
                                    value={fwdQuote}
                                    onChange={setFwdQuote}
                                    ariaLabel="Choisir une devise"
                                    options={basket.map((p) => ({
                                        value: p.quote,
                                        label: <span className="sdm-dd-pair"><span className="sdm-dd-pair-code">TND/{p.quote}</span><span className="sdm-dd-pair-rate sdm-mono">{p.mid.toFixed(4)}</span></span>,
                                    }))}
                                />
                            </div>
                            <div className="sdm-field">
                                <span>Sens</span>
                                <div className="sdm-toggle">
                                    <button type="button" className={fwdDirection === "buy" ? "sdm-toggle-on" : ""} onClick={() => setFwdDirection("buy")}>Achat</button>
                                    <button type="button" className={fwdDirection === "sell" ? "sdm-toggle-on" : ""} onClick={() => setFwdDirection("sell")}>Vente</button>
                                </div>
                            </div>
                            <label className="sdm-field">
                                <span>Notionnel</span>
                                <input className="sdm-input" type="number" value={fwdAmount} onChange={(e) => setFwdAmount(e.target.value)} />
                            </label>
                            <label className="sdm-field">
                                <span>Horizon (jours)</span>
                                <input className="sdm-input" type="number" value={fwdDays} onChange={(e) => setFwdDays(e.target.value)} />
                            </label>
                            <label className="sdm-field">
                                <span>TMM (%)</span>
                                <input className="sdm-input" type="number" step="0.05" value={fwdTnd} onChange={(e) => setFwdTnd(e.target.value)} />
                            </label>
                            <label className="sdm-field">
                                <span>Taux devise (%)</span>
                                <input className="sdm-input" type="number" step="0.05" value={fwdForeign} onChange={(e) => setFwdForeign(e.target.value)} />
                            </label>
                        </div>
                        {forwardResult && usdPair && (
                            <div className="sdm-fwd-result">
                                <div className="sdm-fwd-kpis">
                                    <div className="sdm-kpi">
                                        <span className="sdm-kpi-label">Cours forward</span>
                                        <span className="sdm-kpi-value sdm-mono">{forwardResult.forwardRate.toFixed(4)}</span>
                                    </div>
                                    <div className="sdm-kpi">
                                        <span className="sdm-kpi-label">Points de swap</span>
                                        <span className={`sdm-kpi-value sdm-mono ${forwardResult.swapPoints >= 0 ? "sdm-up" : "sdm-down"}`}>
                                            {forwardResult.swapPoints >= 0 ? "+" : ""}
                                            {forwardResult.swapPoints.toFixed(4)}
                                        </span>
                                    </div>
                                    <div className="sdm-kpi">
                                        <span className="sdm-kpi-label">Différentiel</span>
                                        <span className="sdm-kpi-value sdm-mono">{forwardResult.annualDelta >= 0 ? "+" : ""}{forwardResult.annualDelta.toFixed(2)}%</span>
                                    </div>
                                    <div className="sdm-kpi">
                                        <span className="sdm-kpi-label">Contre-valeur TND</span>
                                        <span className="sdm-kpi-value sdm-mono">
                                            {(Number(fwdAmount) * forwardResult.forwardRate).toLocaleString("fr-FR", { maximumFractionDigits: 0 })}
                                        </span>
                                    </div>
                                </div>
                                <div className="sdm-fwd-reco">
                                    <Shield size={13} strokeWidth={2} />
                                    <span>{forwardResult.recommendation}</span>
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                {/* ─────────────────────────── Droite : brief + positions + ticket ─────────────────────────── */}
                <section className="sdm-col sdm-col-right">
                    <div className="sdm-panel">
                        <div className="sdm-panel-head">
                            <Bell size={14} strokeWidth={2} />
                            <span>Morning brief</span>
                        </div>
                        <ul className="sdm-brief">
                            {briefItems.map((b) => (
                                <li key={b.title} className="sdm-brief-item">
                                    <span className={`sdm-tag sdm-tag-${b.tag.toLowerCase()}`}>{b.tag}</span>
                                    <div>
                                        <div className="sdm-brief-title">{b.title}</div>
                                        <div className="sdm-brief-body">{b.body}</div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="sdm-panel">
                        <div className="sdm-panel-head sdm-panel-head-wide">
                            <div className="sdm-panel-head-left">
                                <Briefcase size={14} strokeWidth={2} />
                                <span>Positions du jour</span>
                            </div>
                            <span className={`sdm-pnl-total ${totalPnl >= 0 ? "sdm-up" : "sdm-down"}`}>
                                P&L {totalPnl >= 0 ? "+" : ""}{totalPnl.toLocaleString("fr-FR")} TND
                            </span>
                        </div>
                        <ul className="sdm-positions">
                            {positions.map((p) => (
                                <li key={p.id} className="sdm-pos">
                                    <div className="sdm-pos-main">
                                        <span className="sdm-pos-id">{p.id}</span>
                                        <span className="sdm-pos-product">{p.product}</span>
                                        <span className="sdm-pos-pair">{p.pair}</span>
                                    </div>
                                    <div className="sdm-pos-meta">
                                        <span>{p.side} · {p.notional}</span>
                                        <span className="sdm-mono">@ {p.rate} · {p.valueDate}</span>
                                    </div>
                                    <span className={`sdm-pos-pnl sdm-mono ${p.pnl >= 0 ? "sdm-up" : "sdm-down"}`}>
                                        {p.pnl >= 0 ? "+" : ""}{p.pnl.toLocaleString("fr-FR")}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="sdm-panel">
                        <div className="sdm-panel-head">
                            <FileText size={14} strokeWidth={2} />
                            <span>Deal ticket</span>
                        </div>
                        <div className="sdm-deal-grid">
                            <input className="sdm-input" placeholder="Contrepartie"
                                value={deal.counterparty}
                                onChange={(e) => setDeal({ ...deal, counterparty: e.target.value })} />
                            <Dropdown<DealDraft["product"]>
                                value={deal.product}
                                onChange={(v) => setDeal({ ...deal, product: v })}
                                ariaLabel="Produit"
                                options={[
                                    { value: "Spot", label: "Spot", hint: "J+2" },
                                    { value: "Forward", label: "Forward", hint: "à terme" },
                                    { value: "Swap", label: "Swap", hint: "change/change" },
                                    { value: "Option", label: "Option", hint: "vanille / structurée" },
                                ]}
                            />
                            <Dropdown<string>
                                value={deal.pair}
                                onChange={(v) => setDeal({ ...deal, pair: v })}
                                ariaLabel="Paire de devises"
                                options={basket.map((p) => ({
                                    value: p.pair,
                                    label: <span className="sdm-dd-pair"><span className="sdm-dd-pair-code">{p.pair}</span><span className="sdm-dd-pair-rate sdm-mono">{p.mid.toFixed(4)}</span></span>,
                                }))}
                            />
                            <Dropdown<DealDraft["side"]>
                                value={deal.side}
                                onChange={(v) => setDeal({ ...deal, side: v })}
                                ariaLabel="Sens"
                                options={[
                                    { value: "Achat", label: <span className="sdm-dd-side sdm-dd-side-buy">Achat</span> },
                                    { value: "Vente", label: <span className="sdm-dd-side sdm-dd-side-sell">Vente</span> },
                                ]}
                            />
                            <input className="sdm-input" placeholder="Notionnel"
                                value={deal.notional}
                                onChange={(e) => setDeal({ ...deal, notional: e.target.value })} />
                            <input className="sdm-input" placeholder="Taux"
                                value={deal.rate}
                                onChange={(e) => setDeal({ ...deal, rate: e.target.value })} />
                            <input className="sdm-input sdm-col-span-2" placeholder="Date de valeur (jj/mm/aa)"
                                value={deal.valueDate}
                                onChange={(e) => setDeal({ ...deal, valueDate: e.target.value })} />
                        </div>
                        <button className="sdm-deal-save" onClick={saveDeal}
                            disabled={!deal.counterparty || !deal.notional || !deal.rate}>
                            {dealSaved ? "Deal enregistré" : "Enregistrer le deal"}
                            <ChevronRight size={14} strokeWidth={2.2} />
                        </button>
                    </div>
                </section>
            </div>
            )}
        </div>
    );
};

// Minimal inline markdown: **bold** and stars are safe — no user HTML reaches this.
function formatMd(line: string): string {
    return line
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>");
}

export default SalleDesMarches;
