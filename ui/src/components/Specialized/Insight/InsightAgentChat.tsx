import React, { Children, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertCircle,
    Check,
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
    Zap,
    BarChart3, LayoutGrid, TrendingUp, FileText, MessageCircle,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { insightAgentService, ActivityStep } from "../../../api/insight";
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
    <div className={`ixchat-agent-avatar ${large ? "ixchat-avatar-large" : ""}`}>
        <svg
            width={large ? 32 : 24}
            height={large ? 32 : 24}
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
        >
            <g clipPath="url(#clip0_727_8928)">
                <path d="M4 24H22.6667" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M12 12L16 16L12 20" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M18.666 20L22.666 24L18.666 28" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M4 4V28" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M4 16H16" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M24 4L28 8L24 12" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M4 8H28" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </g>
            <defs>
                <clipPath id="clip0_727_8928">
                    <rect width="32" height="32" fill="white"/>
                </clipPath>
            </defs>
        </svg>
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
        <div className="ixchat-report-row">
            <div className="ixchat-report-card">
                <div className="ixchat-report-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                            d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-6Z"
                            stroke="currentColor"
                            strokeWidth="2"
                        />
                        <path d="M14 2v6h6" stroke="currentColor" strokeWidth="2" />
                    </svg>
                </div>

                <div className="ixchat-report-meta">
                    <div className="ixchat-report-name" title={filename}>{filename}</div>
                </div>
            </div>

            <div className="ixchat-report-actions">
                <button type="button" className="ixchat-report-actionbtn" onClick={onView} title="Voir">
                    <ExternalLink size={16} />
                </button>
                <button type="button" className="ixchat-report-actionbtn" onClick={onDownload} title="Télécharger">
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

    interface TrackedStep {
        id: string;
        name: string;
        label: string;
        status: "running" | "done";
        duration_ms?: number;
    }
    const [activitySteps, setActivitySteps] = useState<TrackedStep[]>([]);
    const [showActivity, setShowActivity] = useState(true);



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

            // Only check for report if conversation history mentions one
            const hasReportMention = history?.some(
                (m: any) => m.role === "assistant" && insightAgentService.detectReportInResponse(m.content)
            );
            if (hasReportMention) {
                try {
                    setReportAvailable((await insightAgentService.checkReportAvailable(id)) ? id : null);
                } catch {
                    setReportAvailable(null);
                }
            } else {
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
        setActivitySteps([]);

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

            const onStep = (step: ActivityStep) => {
                setActivitySteps((prev) => {
                    if (step.event === "start") {
                        return [...prev, { id: step.id, name: step.name, label: step.label, status: "running" as const }];
                    }
                    return prev.map((s) =>
                        s.id === step.id
                            ? { ...s, status: "done" as const, label: step.label, duration_ms: step.duration_ms }
                            : s
                    );
                });
            };

            const res = conversationId
                ? await insightAgentService.continueConversation(userId, msg, conversationId, true, onChunk, onStep)
                : await insightAgentService.createConversation(userId, msg, true, onChunk, onStep);

            if (!conversationId && res.conversation_id) setConversationId(res.conversation_id);

            const cid = res.conversation_id || conversationId;
            if (cid && insightAgentService.detectReportInResponse(streamed)) {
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
        <div className="ixchat-root-frame">
            {notification && (
                <div className={`ixchat-toast ${notification.type === "success" ? "ixchat-toast-success" : "ixchat-toast-error"}`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="ixchat-toast-icon" />
                    ) : (
                        <AlertCircle className="ixchat-toast-icon" />
                    )}
                    <span className="ixchat-toast-text">{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="ixchat-toast-close">
                        <X className="ixchat-toast-closeglyph" />
                    </button>
                </div>
            )}

            <div className="ixchat-dialog-orbit">
                <>
                    <div
                        className={`ixchat-drawer-dim ${showHistorySidebar ? "ixchat-state-open" : ""}`}
                        onClick={() => setShowHistorySidebar(false)}
                        aria-hidden={!showHistorySidebar}
                    />

                    <aside
                        className={`ixchat-drawer-panel ${showHistorySidebar ? "ixchat-state-open" : ""}`}
                        role="dialog"
                        aria-modal="true"
                        aria-hidden={!showHistorySidebar}
                    >
                        <div className="ixchat-drawer-panel-header">
                            <h2 className="ixchat-drawer-panel-title">{t.history}</h2>

                            <button
                                type="button"
                                className="ixchat-drawer-panel-close"
                                onClick={() => setShowHistorySidebar(false)}
                                aria-label="Close"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="ixchat-drawer-panel-body">
                            <div className="ixchat-history-searchbar">
                                <Search size={16} className="ixchat-history-searchbar-icon" />
                                <input
                                    type="text"
                                    placeholder={t.search}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="ixchat-history-searchbar-input"
                                />
                            </div>

                            <button type="button" className="ixchat-history-createbtn" onClick={() => loadSession("new")}>
                                <Plus size={18} />
                                <span>{t.newAnalysis}</span>
                            </button>

                            <div className="ixchat-history-list">
                                {sessions.length === 0 ? (
                                    <div className="ixchat-history-empty">
                                        <div className="ixchat-history-emptytitle">{t.noItems}</div>
                                        <div className="ixchat-history-emptysub" dangerouslySetInnerHTML={{ __html: t.noItemsSub }} />
                                    </div>
                                ) : (
                                    grouped.map(([groupName, groupSessions]) => {
                                        const isExpanded = expandedGroups.has(groupName);

                                        return (
                                            <div key={groupName} className="ixchat-history-cluster">
                                                <button
                                                    type="button"
                                                    className="ixchat-history-clusterhead"
                                                    onClick={() =>
                                                        setExpandedGroups((prev) => {
                                                            const n = new Set(prev);
                                                            n.has(groupName) ? n.delete(groupName) : n.add(groupName);
                                                            return n;
                                                        })
                                                    }
                                                >
                                                    <span className="ixchat-history-clustertitle">{groupName}</span>
                                                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                </button>

                                                {isExpanded && (
                                                    <div className="ixchat-history-itemstack">
                                                        {groupSessions.map((s) => (
                                                            <div
                                                                key={s.id}
                                                                className={`ixchat-history-entry ${conversationId === s.id ? "ixchat-state-active" : ""}`}
                                                                onClick={() => loadSession(s.id)}
                                                                role="button"
                                                                tabIndex={0}
                                                            >
                                                                <span className="ixchat-history-entry-title">{s.title || t.noTitle}</span>

                                                                <button
                                                                    type="button"
                                                                    className="ixchat-history-entry-trash"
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




                <div className="ixchat-shell-hub">
                    <div className="ixchat-main-pane">
                        <div className="ixchat-topbar">
                            <div className="ixchat-topbar-grid">
                                <div className="ixchat-topbar-left">
                                    <div className="ixchat-brand-title">Market Agent</div>
                                </div>

                                <div className="ixchat-session-title">
                                    {sessions.find((s) => s.id === conversationId)?.title || t.noTitle}
                                </div>

                                <div className="ixchat-topbar-actions">
                                    <button
                                        className="ixchat-topbar-iconbtn"
                                        onClick={createNewSession}
                                        title={t.newAnalysis}
                                        type="button"
                                    >
                                        <Plus size={22} color="#595959" />
                                    </button>

                                    <button
                                        className="ixchat-topbar-iconbtn"
                                        onClick={() => setShowHistorySidebar((v) => !v)}
                                        title={t.history}
                                        type="button"
                                    >
                                        <History size={22} color="#595959" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="ixchat-scroll-region">
                            {loadingHistory ? (
                                <div className="ixchat-loading-stage">
                                    <div className="ixchat-loading-inline">
                                        <Loader2 className="ixchat-spinner-glyph" />
                                        <span className="ixchat-loading-caption">{t.loading}</span>
                                    </div>
                                </div>
                            ) : showWelcome ? (
                                <div className="ixchat-welcome-canvas">
                                    <div className="ixchat-welcome-aura" />
                                    <div className="ixchat-welcome-emblem">
                                        <InsightAvatar />
                                    </div>

                                    <h2 className="ixchat-welcome-headline">
                                        Bienvenue dans Market Agent — Votre Expert en Analyse Stratégique !
                                    </h2>
                                    <p className="ixchat-welcome-subline">Comment puis-je vous aider aujourd'hui ?</p>

                                    <div className="ixchat-welcome-chiprow">
                                        {quickActions.map((a) => {
                                            const Icon = a.icon;
                                            return (
                                                <button
                                                    key={a.label}
                                                    className="ixchat-welcome-chip"
                                                    onClick={() => quick(a.prompt)}
                                                    type="button"
                                                >
                                                    <Icon className="ixchat-welcome-chipicon" size={16} />
                                                    <span className="ixchat-welcome-chiptext">{a.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="ixchat-thread-stack">
                                    {messages.map((m, i) => {
                                        const last = i === messages.length - 1;
                                        const showTyping = thinking && last && m.role === "assistant" && m.content.trim() === "";

                                        return (
                                            <div
                                                key={`${m.role}-${i}`}
                                                className={`ixchat-message-lane ${m.role === "user" ? "ixchat-message-lane-user" : "ixchat-message-lane-agent"}`}
                                            >
                                                <div className={`ixchat-message-payload ${m.role === "user" ? "ixchat-message-user" : "ixchat-message-agent"}`}>
                                                    <div className={`ixchat-avatar-shell ${m.role === "user" ? "ixchat-avatar-shell-user" : ""}`}>
                                                        {m.role === "user" ? (
                                                            profileImage ? (
                                                                <img src={profileImage} alt="Profile" className="ixchat-avatar-image" />
                                                            ) : (
                                                                <div className="ixchat-avatar-initials ixchat-avatar-initials-user">{initials()}</div>
                                                            )
                                                        ) : (
                                                            <InsightAvatar />
                                                        )}
                                                    </div>

                                                    <div className="ixchat-bubble-wrap">
                                                        {m.role === "user" ? (
                                                            <div className="ixchat-bubble-user-wrap">
                                                                <div className="ixchat-bubble-user">
                                                                    <p className="ixchat-bubble-usertext">{m.content}</p>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="ixchat-bubble-agent-wrap">
                                                                <div className="ixchat-markdown-core ixchat-markdown-surface">
                                                                    {showTyping ? (
                                                                        <div>
                                                                            {activitySteps.length > 0 && (
                                                                                <div className={`ixchat-activity-timeline ${showActivity ? "expanded" : "collapsed"}`}>
                                                                                    <button className="ixchat-activity-toggle" onClick={() => setShowActivity(!showActivity)}>
                                                                                        <Zap size={12} />
                                                                                        <span>{activitySteps.length} {activitySteps.length > 1 ? "steps" : "step"}</span>
                                                                                        <ChevronDown size={12} className={showActivity ? "ixchat-rotated" : ""} />
                                                                                    </button>
                                                                                    {showActivity && (
                                                                                        <div className="ixchat-activity-steps">
                                                                                            {activitySteps.map((step) => (
                                                                                                <div key={step.id} className={`ixchat-activity-step ${step.status}`}>
                                                                                                    <span className="ixchat-activity-step-icon">
                                                                                                        {step.status === "running" ? (
                                                                                                            <Loader2 size={12} className="ixchat-spinning" />
                                                                                                        ) : (
                                                                                                            <Check size={12} />
                                                                                                        )}
                                                                                                    </span>
                                                                                                    <span className="ixchat-activity-step-label">{step.label}</span>
                                                                                                    {step.duration_ms != null && (
                                                                                                        <span className="ixchat-activity-step-duration">
                                                                                                            {(step.duration_ms / 1000).toFixed(1)}s
                                                                                                        </span>
                                                                                                    )}
                                                                                                </div>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                            <div className="ixchat-typing-shell">
                                                                                <div className="ixchat-typing-dotrow">
                                                                                    <div className="ixchat-typing-dot" />
                                                                                    <div className="ixchat-typing-dot" />
                                                                                    <div className="ixchat-typing-dot" />
                                                                                </div>
                                                                                <span>{t.thinking}</span>
                                                                            </div>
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
                                                                                        p: ({ children }) => <div className="ixchat-md-paragraph">{children}</div>,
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

                                    {/* Activity timeline shown during streaming (when text is flowing) */}
                                    {thinking && activitySteps.length > 0 && messages.length > 0 && messages[messages.length - 1].content.trim() !== "" && (
                                        <div className="ixchat-message-lane ixchat-message-lane-agent">
                                            <div style={{ width: '36px', flexShrink: 0 }} />
                                            <div className={`ixchat-activity-timeline ${showActivity ? "expanded" : "collapsed"}`}>
                                                <button className="ixchat-activity-toggle" onClick={() => setShowActivity(!showActivity)}>
                                                    <Zap size={12} />
                                                    <span>{activitySteps.length} {activitySteps.length > 1 ? "steps" : "step"}</span>
                                                    <ChevronDown size={12} className={showActivity ? "ixchat-rotated" : ""} />
                                                </button>
                                                {showActivity && (
                                                    <div className="ixchat-activity-steps">
                                                        {activitySteps.map((step) => (
                                                            <div key={step.id} className={`ixchat-activity-step ${step.status}`}>
                                                                <span className="ixchat-activity-step-icon">
                                                                    {step.status === "running" ? (
                                                                        <Loader2 size={12} className="ixchat-spinning" />
                                                                    ) : (
                                                                        <Check size={12} />
                                                                    )}
                                                                </span>
                                                                <span className="ixchat-activity-step-label">{step.label}</span>
                                                                {step.duration_ms != null && (
                                                                    <span className="ixchat-activity-step-duration">
                                                                        {(step.duration_ms / 1000).toFixed(1)}s
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* sentinel for reliable scroll-to-bottom */}
                                    <div ref={messagesEndRef} />
                                </div>
                            )}

                            {/* sentinel also when welcome/loading to avoid null */}
                            {(loadingHistory || showWelcome) && <div ref={messagesEndRef} />}
                        </div>

                        <div className="ixchat-input-shell">
                            <div className="ixchat-input-row">
                                <div className="ixchat-input-fieldwrap">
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
                                        className="ixchat-input-textarea"
                                        rows={1}
                                    />
                                </div>

                                <button onClick={sendMessage} disabled={thinking || !input.trim()} className="ixchat-send-orb" title="Envoyer">
                                    {thinking ? <Loader2 className="ixchat-send-glyph ixchat-state-loading" /> : (
                                        <svg className="ixchat-send-glyph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">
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