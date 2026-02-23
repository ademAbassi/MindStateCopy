import React, { Children, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertCircle,
    CheckCircle,
    ChevronDown,
    ChevronRight,
    Download,
    ExternalLink,
    History,
    Loader2,
    Plus,
    Search,
    Send,
    Trash2,
    X,
    BarChart3, LayoutGrid, TrendingUp, FileText, MessageCircle,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { insightAgentService } from "../../../api/insight";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import "./InsightAgentInterface.css";

type Role = "user" | "assistant";
interface Message {
    role: Role;
    content: string;
    timestamp?: Date;
}
interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}
interface T {
    history: string;
    search: string;
    newAnalysis: string;
    noItems: string;
    noItemsSub: string;
    deleteAll: string;
    loading: string;
    today: string;
    yesterday: string;
    thisWeek: string;
    lastWeek: string;
    thisMonth: string;
    lastMonth: string;
    older: string;
    title: string;
    status: string;
    viewReport: string;
    downloading: string;
    downloadPDF: string;
    welcomeMessage: string;
    loadedSession: string;
    notFound: string;
    placeholder: string;
    allDeleted: string;
    deleteError: string;
    reportDownloaded: string;
    downloadError: string;
    popupError: string;
    htmlError: string;
    deleteConfirm: string;
    noTitle: string;
    serviceError: string;
    thinking: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    quickOneLabel: string;
    quickOnePrompt: string;
    quickTwoLabel: string;
    quickTwoPrompt: string;
}

const dict: Record<string, T> = {
    Francais: {
        history: "Historique",
        search: "Rechercher une analyse...",
        newAnalysis: "Nouvelle analyse",
        noItems: "Aucune analyse trouvee !",
        noItemsSub: "Demarrez votre premiere analyse<br />dans le panneau de droite.",
        deleteAll: "Supprimer toutes les analyses",
        loading: "Chargement...",
        today: "Aujourd'hui",
        yesterday: "Hier",
        thisWeek: "Cette semaine",
        lastWeek: "Semaine derniere",
        thisMonth: "Ce mois-ci",
        lastMonth: "Mois dernier",
        older: "Plus ancien",
        title: "Market Agent",
        status: "Pret a analyser",
        viewReport: "Voir le rapport",
        downloading: "Telechargement...",
        downloadPDF: "Telecharger PDF",
        welcomeMessage: "**Bonjour ! Je suis votre assistant en analyse strategique.**",
        loadedSession: "**Session chargee**\n\nVous pouvez continuer votre analyse.",
        notFound: "Analyse introuvable.\n\nDemarrons une nouvelle analyse.",
        placeholder: "Decrivez votre demande d'analyse ou posez votre question...",
        allDeleted: "Toutes les analyses ont ete supprimees",
        deleteError: "Erreur lors de la suppression",
        reportDownloaded: "Rapport telecharge avec succes",
        downloadError: "Echec du telechargement",
        popupError: "Impossible d'ouvrir une nouvelle fenetre.",
        htmlError: "Impossible de charger la vue HTML",
        deleteConfirm: "Voulez-vous vraiment supprimer cette analyse ?",
        noTitle: "Analyse sans titre",
        serviceError: "Service temporairement indisponible. Veuillez reessayer.",
        thinking: "Analyse en cours...",
        welcomeTitle: "Bienvenue dans votre espace Insight",
        welcomeSubtitle: "Comment puis-je vous aider aujourd'hui ?",
        quickOneLabel: "Analyse strategique complete",
        quickOnePrompt: "Lance une analyse strategique complete de ma situation actuelle.",
        quickTwoLabel: "Points de vigilance",
        quickTwoPrompt: "Identifie les points de vigilance majeurs et un plan d'action priorise.",
    },
    English: {
        history: "History",
        search: "Search an analysis...",
        newAnalysis: "New analysis",
        noItems: "No analysis found!",
        noItemsSub: "Start your first analysis<br />in the right panel.",
        deleteAll: "Delete all analyses",
        loading: "Loading...",
        today: "Today",
        yesterday: "Yesterday",
        thisWeek: "This week",
        lastWeek: "Last week",
        thisMonth: "This month",
        lastMonth: "Last month",
        older: "Older",
        title: "Market Agent",
        status: "Ready to analyze",
        viewReport: "View report",
        downloading: "Downloading...",
        downloadPDF: "Download PDF",
        welcomeMessage: "**Hello! I am your strategic analysis assistant.**",
        loadedSession: "**Session loaded**\n\nYou can continue your analysis.",
        notFound: "Analysis not found.\n\nLet's start a new analysis.",
        placeholder: "Describe your analysis request or ask your question...",
        allDeleted: "All analyses have been deleted",
        deleteError: "Deletion error",
        reportDownloaded: "Report downloaded successfully",
        downloadError: "Download failed",
        popupError: "Unable to open a new window.",
        htmlError: "Unable to load HTML view",
        deleteConfirm: "Do you really want to delete this analysis?",
        noTitle: "Untitled analysis",
        serviceError: "Service temporarily unavailable. Please try again.",
        thinking: "Analyzing...",
        welcomeTitle: "Welcome to your Insight workspace",
        welcomeSubtitle: "How can I help you today?",
        quickOneLabel: "Complete strategic analysis",
        quickOnePrompt: "Run a complete strategic analysis of my current situation.",
        quickTwoLabel: "Risk and priorities",
        quickTwoPrompt: "Identify key risks and provide a prioritized action plan.",
    },
    Espagnol: {} as T,
    Deutsch: {} as T,
};
dict.Espagnol = dict.English;
dict.Deutsch = dict.English;

const langKey = (raw: string | null) => {
    if (raw && dict[raw]) return raw;
    if (raw === "Français" || raw === "Francais") return "Francais";
    return "Francais";
};

const InsightAvatar = ({ large = false }: { large?: boolean }) => (
    <div className={`insight-avatar ${large ? "large" : ""}`}>
        const InsightAvatar = ({large = false}: {large ?: boolean}) => (
        <div className={`insight-avatar ${large ? "large" : ""}`}>
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width={large ? 32 : 24}
                height={large ? 32 : 24}
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
            >
                <path
                    d="M4 6h3M4 12h3M4 18h3"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                />
                <path
                    d="M7 6h10l-2 2m2-2-2-2"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <path
                    d="M7 12h10l-2 2m2-2-2-2"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <path
                    d="M7 18h10l-2 2m2-2-2-2"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        </div>
        );
    </div>
);

const Dots = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none">
        <path
            d="M12 5a1 1 0 1 0 0 .01M12 12a1 1 0 1 0 0 .01M12 19a1 1 0 1 0 0 .01"
            stroke="#8C8C8C"
            strokeWidth="2"
            strokeLinecap="round"
        />
    </svg>
);

const groupByDate = (sessions: SessionInfo[], t: T) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const y = new Date(today);
    y.setDate(y.getDate() - 1);

    const ws = new Date(today);
    ws.setDate(today.getDate() - today.getDay());

    const lws = new Date(ws);
    lws.setDate(ws.getDate() - 7);

    const ms = new Date(now.getFullYear(), now.getMonth(), 1);
    const lms = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const groups: Record<string, SessionInfo[]> = {
        [t.today]: [],
        [t.yesterday]: [],
        [t.thisWeek]: [],
        [t.lastWeek]: [],
        [t.thisMonth]: [],
        [t.lastMonth]: [],
        [t.older]: [],
    };

    sessions.forEach((s) => {
        const d = new Date(s.lastActivity);
        const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        if (dd.getTime() === today.getTime()) groups[t.today].push(s);
        else if (dd.getTime() === y.getTime()) groups[t.yesterday].push(s);
        else if (d >= ws && d < today) groups[t.thisWeek].push(s);
        else if (d >= lws && d < ws) groups[t.lastWeek].push(s);
        else if (d >= ms && d < ws) groups[t.thisMonth].push(s);
        else if (d >= lms && d < ms) groups[t.lastMonth].push(s);
        else groups[t.older].push(s);
    });

    return Object.entries(groups).filter(([_, list]) => list.length > 0);
};



const ReportFileCard: React.FC<{
    filename: string;
    href: string;
    onView: () => void;
    onDownload: () => void;
}> = ({ filename, href, onView, onDownload }) => {
    return (
        <div className="report-file-row">
            <div className="report-file-card">
                <div className="report-file-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                            d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-6Z"
                            stroke="currentColor"
                            strokeWidth="2"
                        />
                        <path d="M14 2v6h6" stroke="currentColor" strokeWidth="2" />
                    </svg>
                </div>

                <div className="report-file-meta">
                    <div className="report-file-name" title={filename}>{filename}</div>
                </div>
            </div>

            <div className="report-file-actions">
                <button type="button" className="report-icon-btn" onClick={onView} title="Voir">
                    <ExternalLink size={16} />
                </button>
                <button type="button" className="report-icon-btn" onClick={onDownload} title="Télécharger">
                    <Download size={16} />
                </button>
            </div>
        </div>
    );
};

const InsightAgentInterface: React.FC = () => {
    const { userId } = useKeycloakUser();

    const [lang, setLang] = useState(() => langKey(localStorage.getItem("selectedLanguage")));
    const t = dict[lang] || dict.Francais;

    const [messages, setMessages] = useState<Message[]>([
        { role: "assistant", content: t.welcomeMessage, timestamp: new Date() },
    ]);
    const [input, setInput] = useState("");
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [thinking, setThinking] = useState(false);

    const [showWelcome, setShowWelcome] = useState(true);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [showHistorySidebar, setShowHistorySidebar] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set([t.today]));
    const [showHistoryMenu, setShowHistoryMenu] = useState(false);

    const [reportAvailable, setReportAvailable] = useState<string | null>(null);
    const [downloading, setDownloading] = useState(false);
    const [downloadingFiles, setDownloadingFiles] = useState<Set<string>>(new Set());

    const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

    const [userProfile, setUserProfile] = useState<{ firstName?: string; lastName?: string }>({});
    const [profileImage, setProfileImage] = useState<string | null>(null);



    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const quickActions = useMemo(() => ([
        { label: "Benchmark Concurrence", prompt: "Fais un benchmark concurrentiel complet sur mon marché.", icon: BarChart3 },
        { label: "Analyse SWOT", prompt: "Réalise une analyse SWOT détaillée de ma situation.", icon: LayoutGrid },
        { label: "Tendances Marché", prompt: "Quelles sont les tendances marché clés et leurs impacts ?", icon: TrendingUp },
        { label: "Rapport Analytique", prompt: "Génère un rapport analytique structuré avec recommandations.", icon: FileText },
    ]), []);

    const initials = () =>
        ((userProfile.firstName?.[0] || "") + (userProfile.lastName?.[0] || "")).toUpperCase() || "U";

    const notify = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
    };

    const filtered = searchQuery.trim()
        ? sessions.filter((s) => `${s.title} ${s.preview}`.toLowerCase().includes(searchQuery.toLowerCase()))
        : sessions;

    const grouped = useMemo(() => groupByDate(filtered, t), [filtered, t]);

    const refreshSessions = async () => {
        if (!userId) return;
        try {
            const response = await insightAgentService.getConversations(userId, 20);
            setSessions(
                response.map((c: any) => ({
                    id: c.id,
                    title: c.title || t.noTitle,
                    preview: "",
                    lastActivity: c.updated_at || c.created_at,
                    messageCount: 0,
                }))
            );
        } catch (e) {
            console.log("Erreur chargement conversations:", e);
        }
    };

    const isReportUrl = (href: string) => {
        if (!href) return false;
        // adapte si besoin à ton endpoint réel
        return (
            href.includes("/ai/insight/") &&
            (href.toLowerCase().includes(".pdf") ||
                href.toLowerCase().includes("report") ||
                href.toLowerCase().includes("download"))
        );
    };

    const getFilenameFromHref = (href: string) => {
        try {
            const url = new URL(href, window.location.origin);
            const last = url.pathname.split("/").pop() || "rapport.pdf";
            return decodeURIComponent(last);
        } catch {
            const last = href.split("/").pop() || "rapport.pdf";
            return decodeURIComponent(last);
        }
    };

    const formatAssistantMarkdown = (md: string) => {
        const lines = md.replace(/\r\n/g, "\n").split("\n");

        let inFence = false;
        let sectionOpen = false;
        let inTable = false;

        const out: string[] = [];

        const isFence = (l: string) => l.trim().startsWith("```");
        const isMdHeading = (l: string) => /^\s{0,3}#{1,6}\s+/.test(l);
        const isBoldTitle = (l: string) => /^\s*\*\*[^*]+\*\*\s*$/.test(l);
        const isHr = (l: string) => /^\s*---+\s*$/.test(l);

        const isListLine = (l: string) => /^\s*([-*+]|\d+\.)\s+/.test(l);

        // markdown table row: starts with | ... |
        const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
        // table separator row: | --- | --- |
        const isTableSep = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(l);

        const looksLikeSectionTitle = (l: string) => {
            const t = l.trim();
            if (!t) return false;
            if (isMdHeading(t) || isBoldTitle(t) || isHr(t)) return true;
            if (t.endsWith(":")) return true;
            if (/\(\s*\d{4}.*\)/.test(t)) return true;
            if (t.length >= 28 && !t.endsWith(".") && !isListLine(t)) return true;
            return false;
        };

        const closeSection = () => {
            if (sectionOpen) {
                out.push("");
                sectionOpen = false;
            }
        };

        for (const rawLine of lines) {
            // keep fenced code blocks untouched
            if (isFence(rawLine)) {
                closeSection();
                inFence = !inFence;
                out.push(rawLine);
                continue;
            }
            if (inFence) {
                out.push(rawLine);
                continue;
            }

            // remove accidental indentation that turns content into code blocks
            const line = rawLine.replace(/^\t+/g, "  ").replace(/^\s{4,6}(?![-*+]|\d+\.)/, "");
            const trimmed = line.trim();

            // TABLE MODE: if we are inside a table, keep rows unchanged until a blank line or non-table line
            if (inTable) {
                if (!trimmed) {
                    out.push("");
                    inTable = false;
                    continue;
                }
                if (isTableRow(line) || isTableSep(line)) {
                    out.push(line);
                    continue;
                }
                // end of table when a non-table line appears
                out.push("");
                inTable = false;
                // fallthrough to normal processing of this line
            }

            // start table when we hit a table row (or separator)
            if (isTableRow(line) || isTableSep(line)) {
                closeSection();
                inTable = true;
                out.push(line);
                continue;
            }

            if (!trimmed) {
                if (!sectionOpen) out.push("");
                continue;
            }

            // boundaries
            if (isMdHeading(line) || isBoldTitle(line) || isHr(line)) {
                closeSection();
                out.push(line);
                out.push("");
                sectionOpen = true;
                continue;
            }

            // heuristic section titles -> turn into ### heading
            if (looksLikeSectionTitle(line) && !isListLine(line)) {
                closeSection();
                out.push(`### ${trimmed.replace(/^#+\s*/, "")}`);
                out.push("");
                sectionOpen = true;
                continue;
            }

            // keep existing lists intact
            if (isListLine(line)) {
                out.push(line);
                continue;
            }

            // bulletize inside section
            if (sectionOpen) {
                out.push(`- ${trimmed}`);
                continue;
            }

            out.push(trimmed);
            out.push("");
        }

        closeSection();
        return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    };

    const createNewSession = async () => {
        setConversationId(null);
        setReportAvailable(null);
        setShowWelcome(true);
        setShowHistorySidebar(false);
        setShowHistoryMenu(false);
        setMessages([{ role: "assistant", content: t.welcomeMessage, timestamp: new Date() }]);
        await refreshSessions();
    };

    const loadSession = async (id: string) => {
        if (id === "new") return createNewSession();
        if (!userId) return;

        setLoadingHistory(true);
        setShowHistorySidebar(false);
        setShowHistoryMenu(false);
        setShowWelcome(false);

        try {
            const history = await insightAgentService.getConversationMessages(id, userId);
            setMessages(
                history?.length
                    ? history.map((m: any) => ({ role: m.role, content: m.content, timestamp: new Date(m.timestamp) }))
                    : [{ role: "assistant", content: t.loadedSession, timestamp: new Date() }]
            );
            setConversationId(id);

            try {
                setReportAvailable((await insightAgentService.checkReportAvailable(id)) ? id : null);
            } catch {
                setReportAvailable(null);
            }
        } catch {
            setMessages([{ role: "assistant", content: t.notFound, timestamp: new Date() }]);
            setConversationId(null);
            setReportAvailable(null);
        } finally {
            setLoadingHistory(false);
        }
    };

    const deleteSession = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(t.deleteConfirm) || !userId) return;

        try {
            await insightAgentService.deleteConversation(id, userId);
            await refreshSessions();
            if (conversationId === id) await createNewSession();
        } catch (e1) {
            console.warn("Delete failed:", e1);
        }
    };

    const deleteAll = async () => {
        if (!userId) return;
        try {
            for (const s of sessions) {
                try {
                    await insightAgentService.deleteConversation(s.id, userId);
                } catch {
                    // ignore individual errors
                }
            }
            await createNewSession();
            setSessions([]);
            setShowHistoryMenu(false);
            notify("success", t.allDeleted);
        } catch {
            notify("error", t.deleteError);
        }
    };

    const sendMessage = async () => {
        if (!input.trim() || thinking || !userId) return;

        const msg = input.trim();
        setInput("");
        setThinking(true);
        setShowWelcome(false);

        // user + placeholder assistant for streaming
        setMessages((prev) => [
            ...prev,
            { role: "user", content: msg, timestamp: new Date() },
            { role: "assistant", content: "", timestamp: new Date() },
        ]);

        let streamed = "";

        try {
            const onChunk = (chunk: string) => {
                streamed += chunk;
                setMessages((prev) => {
                    const next = [...prev];
                    next[next.length - 1] = { role: "assistant", content: streamed, timestamp: new Date() };
                    return next;
                });
            };

            const res = conversationId
                ? await insightAgentService.continueConversation(userId, msg, conversationId, true, onChunk)
                : await insightAgentService.createConversation(userId, msg, true, onChunk);

            if (!conversationId && res.conversation_id) setConversationId(res.conversation_id);

            const cid = res.conversation_id || conversationId;
            if (cid) {
                try {
                    setReportAvailable((await insightAgentService.checkReportAvailable(cid)) ? cid : null);
                } catch {
                    setReportAvailable(null);
                }
            }

            await refreshSessions();
        } catch (e: any) {
            const err = e?.message || t.serviceError;
            setMessages((prev) => {
                const next = [...prev];
                next[next.length - 1] = { role: "assistant", content: `Erreur\n\n${err}`, timestamp: new Date() };
                return next;
            });
        } finally {
            setThinking(false);
        }
    };

    const viewReportHtml = async () => {
        if (!reportAvailable) return;
        try {
            const html = await insightAgentService.getReportHtml(reportAvailable);
            const w = window.open("", "_blank");
            if (!w) return notify("error", t.popupError);
            w.document.open();
            w.document.write(html);
            w.document.close();
        } catch (e: any) {
            notify("error", e?.message || t.htmlError);
        }
    };

    const downloadReport = async (filename = "rapport-insight.pdf") => {
        if (!reportAvailable || downloadingFiles.has(filename)) return;

        setDownloadingFiles((prev) => new Set(prev).add(filename));
        setDownloading(true);

        try {
            await insightAgentService.downloadReport(reportAvailable);
            notify("success", t.reportDownloaded);
        } catch (e: any) {
            notify("error", `Erreur: ${e?.message || t.downloadError}`);
        } finally {
            setDownloadingFiles((prev) => {
                const next = new Set(prev);
                next.delete(filename);
                return next;
            });
            setDownloading(false);
        }
    };

    const quick = (text: string) => {
        setInput(text);
        setTimeout(() => {
            if (!textareaRef.current) return;
            textareaRef.current.focus();
            textareaRef.current.selectionStart = text.length;
            textareaRef.current.selectionEnd = text.length;
        }, 40);
    };

    // load sessions on user/lang
    useEffect(() => {
        refreshSessions();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, lang]);

    // scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, showWelcome]);

    // language sync from localStorage
    useEffect(() => {
        const onStorage = () => setLang(langKey(localStorage.getItem("selectedLanguage")));
        window.addEventListener("storage", onStorage);
        const i = setInterval(() => onStorage(), 500);
        return () => {
            window.removeEventListener("storage", onStorage);
            clearInterval(i);
        };
    }, []);

    // reset expanded groups + welcome message when language changes (only if we're on welcome screen/new session)
    useEffect(() => {
        setExpandedGroups(new Set([t.today]));
        if (!conversationId && showWelcome) {
            setMessages([{ role: "assistant", content: t.welcomeMessage, timestamp: new Date() }]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [t.today, t.welcomeMessage]);

    // load profile
    useEffect(() => {
        (async () => {
            if (!userId) return;
            try {
                const data = await getUser(userId);
                setUserProfile({ firstName: data.first_name, lastName: data.last_name });
                setProfileImage((data as any).profile_image_url || null);
            } catch {
                // ignore
            }
        })();
    }, [userId]);

    return (
        <div className="main-container">
            {notification && (
                <div className={`notification ${notification.type}`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="notification-icon" />
                    ) : (
                        <AlertCircle className="notification-icon" />
                    )}
                    <span className="notification-message">{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="notification-close">
                        <X className="close-icon" />
                    </button>
                </div>
            )}

            <div className="conversations-container">
                <button
                    className="floating-new-conversation-button"
                    onClick={createNewSession}
                    title={t.newAnalysis}
                >
                    <Plus size={24} color="#595959" />
                </button>

                <button
                    className="floating-history-button"
                    onClick={() => setShowHistorySidebar((v) => !v)}
                    title={t.history}
                >
                    <History size={24} color="#595959" />
                </button>

                {showHistorySidebar && (
                    <>
                        <div className="history-overlay" onClick={() => setShowHistorySidebar(false)} />

                        <aside className="history-drawer" role="dialog" aria-modal="true">
                            <div className="history-drawer-header">
                                <h2 className="history-drawer-title">{t.history}</h2>

                                <button
                                    type="button"
                                    className="history-drawer-close"
                                    onClick={() => setShowHistorySidebar(false)}
                                    aria-label="Close"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="history-drawer-body">
                                <div className="history-search">
                                    <Search size={16} className="history-search-icon" />
                                    <input
                                        type="text"
                                        placeholder={t.search}
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="history-search-input"
                                    />
                                </div>

                                <button type="button" className="history-new-btn" onClick={() => loadSession("new")}>
                                    <Plus size={18} />
                                    <span>{t.newAnalysis}</span>
                                </button>

                                <div className="history-list">
                                    {sessions.length === 0 ? (
                                        <div className="history-empty">
                                            <div className="history-empty-title">{t.noItems}</div>
                                            <div className="history-empty-sub" dangerouslySetInnerHTML={{ __html: t.noItemsSub }} />
                                        </div>
                                    ) : (
                                        grouped.map(([groupName, groupSessions]) => {
                                            const isExpanded = expandedGroups.has(groupName);

                                            return (
                                                <div key={groupName} className="history-group">
                                                    <button
                                                        type="button"
                                                        className="history-group-header"
                                                        onClick={() =>
                                                            setExpandedGroups((prev) => {
                                                                const n = new Set(prev);
                                                                n.has(groupName) ? n.delete(groupName) : n.add(groupName);
                                                                return n;
                                                            })
                                                        }
                                                    >
                                                        <span className="history-group-title">{groupName}</span>
                                                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                    </button>

                                                    {isExpanded && (
                                                        <div className="history-items">
                                                            {groupSessions.map((s) => (
                                                                <div
                                                                    key={s.id}
                                                                    className={`history-item ${conversationId === s.id ? "active" : ""}`}
                                                                    onClick={() => loadSession(s.id)}
                                                                    role="button"
                                                                    tabIndex={0}
                                                                >
                                                                    <span className="history-item-title">{s.title || t.noTitle}</span>

                                                                    {/* ✅ corbeille visible au hover */}
                                                                    <button
                                                                        type="button"
                                                                        className="history-item-trash"
                                                                        onClick={(e) => deleteSession(s.id, e)}
                                                                        aria-label="Delete"
                                                                        title="Supprimer"
                                                                    >
                                                                        <Trash2 size={16} />
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </aside>
                    </>
                )}

                <div className={`conversations-sidebar-new ${showHistorySidebar ? "open" : ""}`}>
                    <div className="sidebar-header">
                        <h2 className="sidebar-title">{t.history}</h2>
                        <div className="relative">
                            <button className="history-menu-toggle" onClick={() => setShowHistoryMenu((v) => !v)}>
                                <Dots />
                            </button>
                            {showHistoryMenu && (
                                <div className="history-menu">
                                    <button onClick={deleteAll} className="menu-delete-btn">
                                        <Trash2 size={16} color="#D02B23" />
                                        <span className="delete-text">{t.deleteAll}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="sidebar-content">
                        <div className="search-box">
                            <Search className="search-icon2" size={20} color="#595959" />
                            <input
                                type="text"
                                placeholder={t.search}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="search-input2"
                            />
                        </div>

                        <button type="button" className="new-conversation-button" onClick={() => loadSession("new")}>
                            <Plus size={20} strokeWidth={2.5} />
                            <span>{t.newAnalysis}</span>
                        </button>

                        <div className="conversations-scroll">
                            {sessions.length === 0 ? (
                                <div className="empty-conversations">
                                    <div className="empty-title">{t.noItems}</div>
                                    <div className="empty-subtitle" dangerouslySetInnerHTML={{ __html: t.noItemsSub }} />
                                </div>
                            ) : (
                                <div className="grouped-conversations">
                                    {grouped.map(([groupName, groupSessions]) => {
                                        const isExpanded = expandedGroups.has(groupName);

                                        return (
                                            <div key={groupName} className="conversation-group">
                                                <div
                                                    className="group-header"
                                                    onClick={() =>
                                                        setExpandedGroups((prev) => {
                                                            const n = new Set(prev);
                                                            n.has(groupName) ? n.delete(groupName) : n.add(groupName);
                                                            return n;
                                                        })
                                                    }
                                                >
                                                    <span className="group-title">{groupName}</span>
                                                    <button type="button" className="group-toggle-btn">
                                                        {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                                    </button>
                                                </div>

                                                {isExpanded && (
                                                    <div className="group-items">
                                                        {groupSessions.map((s) => (
                                                            <div
                                                                key={s.id}
                                                                className={`conversation-item-new ${conversationId === s.id ? "active" : ""}`}
                                                                onClick={() => loadSession(s.id)}
                                                            >
                                                                <div className="conversation-item-content">
                                                                    {conversationId === s.id && <div className="conversation-indicator" />}
                                                                    <div className="conversation-title-text">{s.title || t.noTitle}</div>
                                                                </div>

                                                                <button
                                                                    type="button"
                                                                    className="conversation-menu-button"
                                                                    onClick={(e) => deleteSession(s.id, e)}
                                                                >
                                                                    <div className="menu-dot" />
                                                                    <div className="menu-dot" />
                                                                    <div className="menu-dot" />
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="insight-chat-shell">
                    <div className="chat-area">
                        <div className="chat-header">
                            <div className="header-content">
                                <div className="header-left">
                                    <div className="chat-title">{t.title}</div>
                                    <div className="status-indicator">
                                        <div className="status-dot" />
                                        <div className="status-text">{t.status}</div>
                                    </div>
                                </div>


                            </div>
                        </div>

                        <div className="messages-container">
                            {loadingHistory ? (
                                <div className="loading-container">
                                    <div className="loading-spinner">
                                        <Loader2 className="spinner-icon" />
                                        <span className="loading-text">{t.loading}</span>
                                    </div>
                                </div>
                            ) : showWelcome ? (
                                <div className="welcome-screen-2">
                                    <div className="welcome-glow-2" />
                                    <div className="welcome-icon-2">
                                        <InsightAvatar />
                                    </div>

                                    <h2 className="welcome-title-2">
                                        Bienvenue dans Agent Market — Votre Expert en Analyse Stratégique !
                                    </h2>
                                    <p className="welcome-subtitle-2">Comment puis-je vous aider aujourd'hui ?</p>

                                    <div className="welcome-chips">
                                        {quickActions.map((a) => {
                                            const Icon = a.icon;
                                            return (
                                                <button
                                                    key={a.label}
                                                    className="welcome-chip"
                                                    onClick={() => quick(a.prompt)}
                                                    type="button"
                                                >
                                                    <Icon className="welcome-chip-icon" size={16} />
                                                    <span className="welcome-chip-text">{a.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="messages-list">
                                    {messages.map((m, i) => {
                                        const last = i === messages.length - 1;
                                        const showTyping = thinking && last && m.role === "assistant" && m.content.trim() === "";

                                        return (
                                            <div
                                                key={`${m.role}-${i}`}
                                                className={`message-wrapper ${m.role === "user" ? "user-message-wrapper" : "assistant-message-wrapper"}`}
                                            >
                                                <div className={`message-content ${m.role === "user" ? "user-message" : "assistant-message"}`}>
                                                    <div className={`message-avatar ${m.role === "user" ? "user-message-avatar" : ""}`}>
                                                        {m.role === "user" ? (
                                                            profileImage ? (
                                                                <img src={profileImage} alt="Profile" className="avatar-image-in-message" />
                                                            ) : (
                                                                <div className="avatar-initials-in-message user-avatar-initials">{initials()}</div>
                                                            )
                                                        ) : (
                                                            <InsightAvatar />
                                                        )}
                                                    </div>

                                                    <div className="message-bubble-container">
                                                        {m.role === "user" ? (
                                                            <div className="user-message-bubble">
                                                                <div className="user-message-content">
                                                                    <p className="user-text">{m.content}</p>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="assistant-message-bubble">
                                                                <div className="assistant-content markdown-content">
                                                                    {showTyping ? (
                                                                        <div className="typing-loader">
                                                                            <div className="typing-dots">
                                                                                <div className="typing-dot" />
                                                                                <div className="typing-dot" />
                                                                                <div className="typing-dot" />
                                                                            </div>
                                                                            <span>{t.thinking}</span>
                                                                        </div>
                                                                    ) : (
                                                                        (() => {
                                                                            const formatted = formatAssistantMarkdown(m.content);

                                                                            // log only for last assistant message to avoid spam
                                                                            if (i === messages.length - 1 && m.role === "assistant") {
                                                                                console.log("RAW:", m.content);
                                                                                console.log("FORMATTED:", formatted);
                                                                            }

                                                                            return (
                                                                                <ReactMarkdown
                                                                                    remarkPlugins={[remarkGfm]}
                                                                                    components={{
                                                                                        a: ({ href = "", children, ...props }) => {
                                                                                            if (isReportUrl(href)) {
                                                                                                const arr = Children.toArray(children);
                                                                                                const text = arr.map((n) => (typeof n === "string" ? n : "")).join("").trim();
                                                                                                const filenameRaw = text || getFilenameFromHref(href);
                                                                                                const filename = filenameRaw.toLowerCase().endsWith(".pdf") ? filenameRaw : `${filenameRaw}.pdf`;

                                                                                                return (
                                                                                                    <ReportFileCard
                                                                                                        filename={filename}
                                                                                                        href={href}
                                                                                                        onView={() => window.open(href, "_blank")}
                                                                                                        onDownload={() => {
                                                                                                            if (reportAvailable) downloadReport("rapport-insight.pdf");
                                                                                                            else window.open(href, "_blank");
                                                                                                        }}
                                                                                                    />
                                                                                                );
                                                                                            }

                                                                                            return (
                                                                                                <a href={href} target="_blank" rel="noreferrer" {...props}>
                                                                                                    {children}
                                                                                                </a>
                                                                                            );
                                                                                        },

                                                                                        // ✅ IMPORTANT: avoid <p> affecting the layout if it contains a ReportFileCard
                                                                                        p: ({ children }) => <div className="md-paragraph">{children}</div>,
                                                                                    }}
                                                                                >
                                                                                    {formatAssistantMarkdown(m.content)}
                                                                                </ReactMarkdown>
                                                                            );
                                                                        })()
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {/* sentinel for reliable scroll-to-bottom */}
                                    <div ref={messagesEndRef} />
                                </div>
                            )}

                            {/* sentinel also when welcome/loading to avoid null */}
                            {(loadingHistory || showWelcome) && <div ref={messagesEndRef} />}
                        </div>

                        <div className="message-input-container">
                            <div className="input-content">
                                <div className="input-left-section">
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={(e) => {
                                            setInput(e.target.value);
                                            if (textareaRef.current) {
                                                textareaRef.current.style.height = "auto";
                                                textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" && !e.shiftKey) {
                                                e.preventDefault();
                                                sendMessage();
                                            }
                                        }}
                                        placeholder={t.placeholder}
                                        className="message-textarea"
                                        rows={1}
                                    />
                                </div>

                                <button onClick={sendMessage} disabled={thinking || !input.trim()} className="send-button" title="Envoyer">
                                    {thinking ? <Loader2 className="send-icon loading" /> : (
                                        <svg className="send-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">
                                            <path
                                                d="M58.5 8.7 7.7 30.8c-2 .9-1.9 3.8.1 4.6l13.3 5.4c.7.3 1.5.2 2.1-.3L46 22.7c.8-.6 1.8.4 1.2 1.2L29.4 46.8c-.5.6-.6 1.4-.3 2.1l5.4 13.3c.8 2 3.7 2.1 4.6.1L61.3 11.5c.7-1.7-.9-3.4-2.8-2.8Z"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="6"
                                                strokeLinejoin="round"
                                                strokeLinecap="round"
                                            />
                                        </svg>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InsightAgentInterface;