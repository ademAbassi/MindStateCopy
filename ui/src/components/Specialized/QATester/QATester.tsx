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
    BarChart3,
    LayoutGrid,
    TrendingUp,
    FileText,
    MessageSquare,
    CheckSquare,
    Code2,
    Menu,
    Sparkles,
    Cpu,
    Square
} from "lucide-react";
import { Edit, Copy, Play, Save } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import SyntaxHighlighter from 'react-syntax-highlighter';
import { github } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import { Conversation, Message, qaAgentService, qaAgentServiceV2, TestCase, TestResult } from "../../../api/qaAgent";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import "./QAAgentInterface.css";


type Role = "user" | "assistant";
type Tab = "chat" | "testcases" | "selenium" | "results";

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
    welcomeMessage: string;
    loadedSession: string;
    notFound: string;
    placeholder: string;
    allDeleted: string;
    deleteError: string;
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
    version1: string;
    version2: string;
    tabChat: string;
    tabTestCases: string;
    tabSelenium: string;
    tabResults: string;
    analyzing: string;
    send: string;
}

const dict: Record<string, T> = {
    Francais: {
        history: "Historique",
        search: "Rechercher une analyse...",
        newAnalysis: "Nouvelle analyse",
        noItems: "Aucune analyse trouvée !",
        noItemsSub: "Démarrez votre première analyse<br />dans le panneau de droite.",
        deleteAll: "Supprimer toutes les analyses",
        loading: "Chargement...",
        today: "Aujourd'hui",
        yesterday: "Hier",
        thisWeek: "Cette semaine",
        lastWeek: "Semaine dernière",
        thisMonth: "Ce mois-ci",
        lastMonth: "Mois dernier",
        older: "Plus ancien",
        title: "Agent QA",
        welcomeMessage: "Bonjour ! Je suis votre assistant en assurance qualité.",
        loadedSession: "Session chargée\n\nVous pouvez continuer votre analyse.",
        notFound: "Analyse introuvable.\n\nDémarrons une nouvelle analyse.",
        placeholder: "Collez une URL ou décrivez votre scénario de test...",
        allDeleted: "Toutes les analyses ont été supprimées",
        deleteError: "Erreur lors de la suppression",
        deleteConfirm: "Voulez-vous vraiment supprimer cette analyse ?",
        noTitle: "Analyse sans titre",
        serviceError: "Service temporairement indisponible. Veuillez réessayer.",
        thinking: "Analyse en cours...",
        welcomeTitle: "Bienvenue dans Agent QA — Votre Expert en Assurance Qualité !",
        welcomeSubtitle: "Comment puis-je vous aider aujourd'hui ?",
        quickOneLabel: "Test de connexion",
        quickOnePrompt: "tester le login sur https://practice.expandtesting.com/login",
        quickTwoLabel: "Execution Directe via MCP",
        quickTwoPrompt: "Teste le login sur https://practice.expandtesting.com/login",
        version1: "Version 1",
        version2: "Version 2",
        tabChat: "Chat",
        tabTestCases: "Cas de test",
        tabSelenium: "Selenium",
        tabResults: "Résultats",
        analyzing: "Analyse en cours...",
        send: "Envoyer"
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
        title: "Agent QA",
        welcomeMessage: "Hello! I am your quality assurance assistant.",
        loadedSession: "Session loaded\n\nYou can continue your analysis.",
        notFound: "Analysis not found.\n\nLet's start a new analysis.",
        placeholder: "Paste a URL or describe your test scenario...",
        allDeleted: "All analyses have been deleted",
        deleteError: "Deletion error",
        deleteConfirm: "Do you really want to delete this analysis?",
        noTitle: "Untitled analysis",
        serviceError: "Service temporarily unavailable. Please try again.",
        thinking: "Analyzing...",
        welcomeTitle: "Welcome to Agent QA — Your Quality Assurance Expert!",
        welcomeSubtitle: "How can I help you today?",
        quickOneLabel: "Selenium Code Generator",
        quickOnePrompt: "Generate Selenium scripts to test login at https://practice.expandtesting.com/login",
        quickTwoLabel: "Direct MCP Execution",
        quickTwoPrompt: "Test login at https://practice.expandtesting.com/login",
        version1: "Version 1",
        version2: "Version 2",
        tabChat: "Chat",
        tabTestCases: "Test Cases",
        tabSelenium: "Selenium",
        tabResults: "Results",
        analyzing: "Analyzing...",
        send: "Send"
    }
};

const langKey = (raw: string | null) => {
    if (raw && dict[raw]) return raw;
    if (raw === "Français" || raw === "Francais") return "Francais";
    return "Francais";
};

// Avatar pour l'agent QA avec l'icône de la card QaTester
const QAAgentAvatar = ({ large = false }: { large?: boolean }) => (
    <div className={`qa-agent-avatar ${large ? "qa-avatar-large" : ""}`}>
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width={large ? 32 : 24}
            height={large ? 32 : 24}
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
        >
            <g clipPath="url(#clip0)">
                <path
                    d="M15.28 27.7947C11.2657 26.5503 7.90217 23.7765 5.91624 20.0726C3.93031 16.3687 3.48144 12.0321 4.66662 8C8.82066 8.19009 12.8855 6.75543 16 4C19.1144 6.75543 23.1793 8.19009 27.3333 8C28.2382 11.0788 28.1964 14.3586 27.2133 17.4133"
                    stroke="white"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <path
                    d="M20 25.3333L22.6667 28L28 22.6667"
                    stroke="white"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </g>
            <defs>
                <clipPath id="clip0">
                    <rect width="32" height="32" fill="white" />
                </clipPath>
            </defs>
        </svg>
    </div>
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

const QAAgentInterface: React.FC = () => {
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

    const [activeTab, setActiveTab] = useState<Tab>("chat");
    const [useV2, setUseV2] = useState(false);
    const [testCases, setTestCases] = useState<TestCase[]>([]);
    const [seleniumCode, setSeleniumCode] = useState("");
    const [testResults, setTestResults] = useState<TestResult[]>([]);
    const [isEditingCode, setIsEditingCode] = useState(false);
    const [editedCode, setEditedCode] = useState("");
    const [expandedResult, setExpandedResult] = useState<number | null>(null);
    const [copied, setCopied] = useState(false);

    const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

    const [userProfile, setUserProfile] = useState<{ firstName?: string; lastName?: string }>({});
    const [profileImage, setProfileImage] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const quickActions = useMemo(() => ([
        { label: t.quickOneLabel, prompt: t.quickOnePrompt, icon: Code2 },
        { label: t.quickTwoLabel, prompt: t.quickTwoPrompt, icon: Menu },
    ]), [t]);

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

    const getService = () => {
        return useV2 ? qaAgentServiceV2 : qaAgentService;
    };

    const refreshSessions = async () => {
        if (!userId) return;
        try {
            const service = getService();
            const response = await service.getConversations(userId, 20);
            setSessions(
                response.conversations.map((c: any) => ({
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

    const createNewSession = async () => {
        setConversationId(null);
        setShowWelcome(true);
        setShowHistorySidebar(false);
        setShowHistoryMenu(false);
        setMessages([{ role: "assistant", content: t.welcomeMessage, timestamp: new Date() }]);
        setTestCases([]);
        setSeleniumCode("");
        setTestResults([]);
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
            const service = getService();
            const history = await service.getMessages(id, userId);
            setMessages(
                history.messages?.length
                    ? history.messages.map((m: any) => ({ role: m.role, content: m.content, timestamp: new Date(m.timestamp) }))
                    : [{ role: "assistant", content: t.loadedSession, timestamp: new Date() }]
            );
            setConversationId(id);
            setActiveTab("chat");
        } catch {
            setMessages([{ role: "assistant", content: t.notFound, timestamp: new Date() }]);
            setConversationId(null);
        } finally {
            setLoadingHistory(false);
        }
    };

    const deleteSession = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(t.deleteConfirm) || !userId) return;

        try {
            const service = getService();
            await service.deleteConversation(id, userId);
            await refreshSessions();
            if (conversationId === id) await createNewSession();
        } catch (e1) {
            console.warn("Delete failed:", e1);
        }
    };

    const deleteAll = async () => {
        if (!userId) return;
        try {
            const service = getService();
            for (const s of sessions) {
                try {
                    await service.deleteConversation(s.id, userId);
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

        // Ajouter le message utilisateur
        setMessages((prev) => [...prev, { role: "user", content: msg, timestamp: new Date() }]);

        try {
            const service = getService();

            const res = conversationId
                ? await service.continueChat(conversationId, userId, msg)
                : await service.startChat(userId, msg);

            if (!conversationId && res.conversation_id) setConversationId(res.conversation_id);

            // Ajouter la réponse de l'assistant
            setMessages((prev) => [...prev, { role: "assistant", content: res.response, timestamp: new Date() }]);

            if (res.test_cases && res.test_cases.length > 0) {
                setTestCases(res.test_cases.map((tc: any) => ({ ...tc, checked: false })));
            }
            if (res.selenium_code) {
                setSeleniumCode(res.selenium_code);
                setEditedCode(res.selenium_code);
            }
            if (res.test_results && res.test_results.length > 0) {
                setTestResults(res.test_results);
            }

            await refreshSessions();
        } catch (e: any) {
            const err = e?.message || t.serviceError;
            setMessages((prev) => [...prev, { role: "assistant", content: `Erreur\n\n${err}`, timestamp: new Date() }]);
        } finally {
            setThinking(false);
        }
    };

    const quick = (text: string) => {
        setInput(text);
        setTimeout(() => {
            if (!textareaRef.current) return;
            textareaRef.current.focus();
            textareaRef.current.selectionStart = text.length;
            textareaRef.current.selectionEnd = text.length;

            // Auto-envoi du message après un court délai
            setTimeout(() => {
                sendMessage();
            }, 100);
        }, 40);
    };

    const switchVersion = (v2: boolean) => {
        setUseV2(v2);
        createNewSession();
    };

    const toggleTestCase = (index: number) => {
        setTestCases(prev =>
            prev.map((tc, i) => (i === index ? { ...tc, checked: !tc.checked } : tc))
        );
    };

    const copyCode = () => {
        navigator.clipboard.writeText(seleniumCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const startEditingCode = () => {
        setEditedCode(seleniumCode);
        setIsEditingCode(true);
    };

    const cancelEditing = () => {
        setIsEditingCode(false);
        setEditedCode(seleniumCode);
    };

    const saveEditedCode = () => {
        setSeleniumCode(editedCode);
        setIsEditingCode(false);
    };

    const runEditedCode = async () => {
        if (!conversationId || !userId || useV2) {
            alert("La fonction rerun n'est disponible qu'en version v1.");
            return;
        }

        setThinking(true);
        try {
            const result = await qaAgentService.rerunWithCode(conversationId, userId, editedCode);

            setMessages(prev => [...prev, {
                role: "assistant",
                content: `Code modifié exécuté :\n${result.response.substring(0, 300)}${result.response.length > 300 ? '...' : ''}`
            }]);

            setSeleniumCode(editedCode);

            if (result.test_results && result.test_results.length > 0) {
                setTestResults(result.test_results);
            }

            setActiveTab("results");
            setIsEditingCode(false);
            await refreshSessions();
        } catch (error) {
            console.error("Rerun error:", error);
            setMessages(prev => [...prev, {
                role: "assistant",
                content: "Erreur lors de l'exécution du code modifié."
            }]);
        } finally {
            setThinking(false);
        }
    };

    const getResultsStats = () => {
        const normalizedResults = testResults.map(result => {
            const status = (result.status || '').toString().toLowerCase().trim();
            let normalizedStatus = 'unknown';

            if (status.includes('success') || status.includes('pass')) {
                normalizedStatus = 'success';
            } else if (status.includes('fail')) {
                normalizedStatus = 'failure';
            } else if (status.includes('error')) {
                normalizedStatus = 'error';
            }

            return { ...result, normalizedStatus };
        });

        const successCount = normalizedResults.filter(r => r.normalizedStatus === 'success').length;
        const failureCount = normalizedResults.filter(r => r.normalizedStatus === 'failure').length;
        const errorCount = normalizedResults.filter(r => r.normalizedStatus === 'error').length;
        const totalCount = testResults.length;

        return { successCount, failureCount, errorCount, totalCount };
    };

    // load sessions on user/lang
    useEffect(() => {
        refreshSessions();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, lang, useV2]);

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

    // reset expanded groups + welcome message when language changes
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

    const stats = getResultsStats();

    return (
        <div className="qa-root-frame">
            {notification && (
                <div className={`qa-toast ${notification.type === "success" ? "qa-toast-success" : "qa-toast-error"}`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="qa-toast-icon" />
                    ) : (
                        <AlertCircle className="qa-toast-icon" />
                    )}
                    <span className="qa-toast-text">{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="qa-toast-close">
                        <X className="qa-toast-closeglyph" />
                    </button>
                </div>
            )}

            <div className="qa-dialog-orbit">
                {/* Drawer pour l'historique */}
                <>
                    <div
                        className={`qa-drawer-dim ${showHistorySidebar ? "qa-state-open" : ""}`}
                        onClick={() => setShowHistorySidebar(false)}
                        aria-hidden={!showHistorySidebar}
                    />

                    <aside
                        className={`qa-drawer-panel ${showHistorySidebar ? "qa-state-open" : ""}`}
                        role="dialog"
                        aria-modal="true"
                        aria-hidden={!showHistorySidebar}
                    >
                        <div className="qa-drawer-panel-header">
                            <h2 className="qa-drawer-panel-title">{t.history}</h2>

                            <button
                                type="button"
                                className="qa-drawer-panel-close"
                                onClick={() => setShowHistorySidebar(false)}
                                aria-label="Close"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="qa-drawer-panel-body">
                            <div className="qa-history-searchbar">
                                <Search size={16} className="qa-history-searchbar-icon" />
                                <input
                                    type="text"
                                    placeholder={t.search}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="qa-history-searchbar-input"
                                />
                            </div>

                            <button type="button" className="qa-history-createbtn" onClick={() => loadSession("new")}>
                                <Plus size={18} />
                                <span>{t.newAnalysis}</span>
                            </button>

                            <div className="qa-history-list">
                                {sessions.length === 0 ? (
                                    <div className="qa-history-empty">
                                        <div className="qa-history-emptytitle">{t.noItems}</div>
                                        <div className="qa-history-emptysub" dangerouslySetInnerHTML={{ __html: t.noItemsSub }} />
                                    </div>
                                ) : (
                                    grouped.map(([groupName, groupSessions]) => {
                                        const isExpanded = expandedGroups.has(groupName);

                                        return (
                                            <div key={groupName} className="qa-history-cluster">
                                                <button
                                                    type="button"
                                                    className="qa-history-clusterhead"
                                                    onClick={() =>
                                                        setExpandedGroups((prev) => {
                                                            const n = new Set(prev);
                                                            n.has(groupName) ? n.delete(groupName) : n.add(groupName);
                                                            return n;
                                                        })
                                                    }
                                                >
                                                    <span className="qa-history-clustertitle">{groupName}</span>
                                                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                </button>

                                                {isExpanded && (
                                                    <div className="qa-history-itemstack">
                                                        {groupSessions.map((s) => (
                                                            <div
                                                                key={s.id}
                                                                className={`qa-history-entry ${conversationId === s.id ? "qa-state-active" : ""}`}
                                                                onClick={() => loadSession(s.id)}
                                                                role="button"
                                                                tabIndex={0}
                                                            >
                                                                <span className="qa-history-entry-title">{s.title || t.noTitle}</span>

                                                                <button
                                                                    type="button"
                                                                    className="qa-history-entry-trash"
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

                <div className="qa-shell-hub">
                    <div className="qa-main-pane">
                        {/* Header avec bouton de version intégré */}
                        <div className="qa-topbar">
                            <div className="qa-topbar-grid">
                                <div className="qa-topbar-left">
                                    <div className="qa-brand-title">{t.title}</div>
                                    {/* Version switcher directement dans le header comme sur l'image */}
                                    <button
                                        onClick={() => switchVersion(!useV2)}
                                        className={`qa-version-btn ${useV2 ? 'v2' : 'v1'}`}
                                    >
                                        {useV2 ? (
                                            <>
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <g clipPath="url(#clip0_1492_15970)">
                                                        <path d="M13.0002 2L13.0182 2.001L13.0343 2.002L13.1172 2.007L13.1283 2.009H13.1392L13.1772 2.018L13.2292 2.026L13.2452 2.032L13.2562 2.033L13.2852 2.044L13.3372 2.058L13.3562 2.067L13.3713 2.071L13.3993 2.085L13.4392 2.102L13.4602 2.114L13.4823 2.124L13.5052 2.139L13.5363 2.156L13.5702 2.18L13.5883 2.191L13.6012 2.203L13.6252 2.22L13.6632 2.254L13.6853 2.271L13.6932 2.281L13.7072 2.293L13.7432 2.334L13.7692 2.361L13.7752 2.37C13.8952 2.517 13.9712 2.692 13.9932 2.883L13.9943 2.895L13.9963 2.936L14.0002 3V9H19.0002C19.1755 8.99996 19.3477 9.04598 19.4996 9.13345C19.6515 9.22092 19.7777 9.34677 19.8656 9.49839C19.9535 9.65001 20 9.82208 20.0005 9.99734C20.001 10.1726 19.9554 10.3449 19.8682 10.497L19.8083 10.588L11.8082 21.588C11.2402 22.371 10.0002 21.968 10.0002 21V15H5.00025C4.82499 15 4.65279 14.954 4.50091 14.8666C4.34904 14.7791 4.22282 14.6532 4.1349 14.5016C4.04699 14.35 4.00047 14.1779 4 14.0027C3.99954 13.8274 4.04514 13.6551 4.13225 13.503L4.19225 13.412L12.1923 2.412L12.2022 2.399L12.2203 2.375L12.2533 2.337L12.2712 2.315L12.2802 2.307L12.2933 2.293L12.3333 2.257L12.3612 2.231L12.3693 2.225C12.4865 2.12908 12.6239 2.06104 12.7712 2.026L12.7822 2.025L12.8092 2.02L12.8833 2.007L12.8942 2.006L12.9353 2.004L13.0002 2Z" fill="#E91E63"/>
                                                    </g>
                                                    <defs>
                                                        <clipPath id="clip0_1492_15970">
                                                            <rect width="24" height="24" fill="white"/>
                                                        </clipPath>
                                                    </defs>
                                                </svg>
                                                <span>Version 2</span>
                                                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <g clipPath="url(#clip0_1492_16791)">
                                                        <path d="M5 7.5L10 12.5L15 7.5" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                    </g>
                                                    <defs>
                                                        <clipPath id="clip0_1492_16791">
                                                            <rect width="20" height="20" fill="white"/>
                                                        </clipPath>
                                                    </defs>
                                                </svg>
                                            </>
                                        ) : (
                                            <>
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <g clipPath="url(#clip0_1492_16787)">
                                                        <path d="M18 1.60786C19.8242 2.66108 21.3391 4.17593 22.3923 6.00016C23.4455 7.8244 24 9.89373 24 12.0002C24 14.1066 23.4455 16.1759 22.3922 18.0001C21.339 19.8244 19.8241 21.3392 17.9999 22.3924C16.1756 23.4456 14.1063 24 11.9998 24C9.89336 24 7.82402 23.4455 5.9998 22.3922C4.17558 21.339 2.66075 19.8241 1.60756 17.9998C0.554376 16.1756 -5.35076e-05 14.1062 3.87318e-09 11.9998L0.00600014 11.611C0.0732039 9.53859 0.676257 7.51897 1.75637 5.74902C2.83648 3.97907 4.35678 2.5192 6.16907 1.51172C7.98136 0.504243 10.0238 -0.0164528 12.0972 0.000396292C14.1706 0.0172454 16.2043 0.571064 18 1.60786ZM13.6104 7.87181C13.4623 7.81787 13.305 7.79365 13.1475 7.80052C12.99 7.80739 12.8354 7.84523 12.6925 7.91187C12.5497 7.97851 12.4213 8.07265 12.3149 8.1889C12.2084 8.30516 12.1259 8.44125 12.072 8.58941L9.672 15.1894C9.56316 15.4885 9.57761 15.8187 9.71219 16.1072C9.84676 16.3957 10.0904 16.6189 10.3896 16.7277C10.6888 16.8366 11.0189 16.8221 11.3074 16.6876C11.5959 16.553 11.8192 16.3093 11.928 16.0102L14.328 9.4102C14.3819 9.26208 14.4062 9.10477 14.3993 8.94728C14.3924 8.78979 14.3546 8.63519 14.2879 8.49233C14.2213 8.34947 14.1272 8.22113 14.0109 8.11466C13.8947 8.00819 13.7586 7.92567 13.6104 7.87181ZM8.6484 9.3514C8.42337 9.12644 8.1182 9.00006 7.8 9.00006C7.4818 9.00006 7.17663 9.12644 6.9516 9.3514L5.1516 11.1514C4.92664 11.3764 4.80026 11.6816 4.80026 11.9998C4.80026 12.318 4.92664 12.6231 5.1516 12.8482L6.9516 14.6482C7.17663 14.8731 7.4818 14.9995 7.8 14.9995C8.1182 14.9995 8.42337 14.8731 8.6484 14.6482L8.748 14.5354C8.9271 14.3045 9.0158 14.0162 8.99747 13.7246C8.97913 13.4329 8.85501 13.158 8.6484 12.9514L7.698 11.9998L8.6484 11.0482C8.87337 10.8232 8.99974 10.518 8.99974 10.1998C8.99974 9.8816 8.87337 9.57644 8.6484 9.3514ZM17.0484 9.3514C16.8234 9.12644 16.5182 9.00006 16.2 9.00006C15.8818 9.00006 15.5766 9.12644 15.3516 9.3514L15.252 9.4642C15.0729 9.69509 14.9842 9.98338 15.0025 10.275C15.0209 10.5666 15.145 10.8416 15.3516 11.0482L16.302 11.9998L15.3516 12.9514C15.133 13.1777 15.0121 13.4808 15.0148 13.7955C15.0175 14.1101 15.1437 14.4111 15.3662 14.6335C15.5887 14.856 15.8897 14.9822 16.2043 14.985C16.519 14.9877 16.8221 14.8668 17.0484 14.6482L18.8484 12.8482C19.0734 12.6231 19.1997 12.318 19.1997 11.9998C19.1997 11.6816 19.0734 11.3764 18.8484 11.1514L17.0484 9.3514Z" fill="#2B98EE"/>
                                                    </g>
                                                    <defs>
                                                        <clipPath id="clip0_1492_16787">
                                                            <rect width="24" height="24" fill="white"/>
                                                        </clipPath>
                                                    </defs>
                                                </svg>
                                                <span>Version 1</span>
                                                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <g clipPath="url(#clip0_1492_16791)">
                                                        <path d="M5 7.5L10 12.5L15 7.5" stroke="#454545" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                    </g>
                                                    <defs>
                                                        <clipPath id="clip0_1492_16791">
                                                            <rect width="20" height="20" fill="white"/>
                                                        </clipPath>
                                                    </defs>
                                                </svg>
                                            </>
                                        )}
                                    </button>
                                </div>

                                <div className="qa-session-title">
                                    {sessions.find((s) => s.id === conversationId)?.title || t.noTitle}
                                </div>

                                <div className="qa-topbar-actions">
                                    <button
                                        className="qa-topbar-iconbtn"
                                        onClick={createNewSession}
                                        title={t.newAnalysis}
                                        type="button"
                                    >
                                        <Plus size={22} color="#595959" />
                                    </button>

                                    <button
                                        className="qa-topbar-iconbtn"
                                        onClick={() => setShowHistorySidebar((v) => !v)}
                                        title={t.history}
                                        type="button"
                                    >
                                        <History size={22} color="#595959" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Tabs - décalés de 3px sous le header */}
                        <div className="qa-tabs-container">
                            <button
                                className={`qa-tab ${activeTab === "chat" ? "active" : ""}`}
                                onClick={() => setActiveTab("chat")}
                            >
                                <MessageSquare size={16} />
                                {t.tabChat}
                            </button>
                            <button
                                className={`qa-tab ${activeTab === "testcases" ? "active" : ""}`}
                                onClick={() => setActiveTab("testcases")}
                            >
                                <CheckSquare size={16} />
                                {t.tabTestCases}
                                {testCases.length > 0 && (
                                    <span className="qa-tab-count">{testCases.length}</span>
                                )}
                            </button>
                            {!useV2 && (
                                <button
                                    className={`qa-tab ${activeTab === "selenium" ? "active" : ""}`}
                                    onClick={() => setActiveTab("selenium")}
                                >
                                    <Code2 size={16} />
                                    {t.tabSelenium}
                                </button>
                            )}
                            <button
                                className={`qa-tab ${activeTab === "results" ? "active" : ""}`}
                                onClick={() => setActiveTab("results")}
                            >
                                <BarChart3 size={16} />
                                {t.tabResults}
                                {testResults.length > 0 && (
                                    <span className="qa-tab-count">{testResults.length}</span>
                                )}
                            </button>
                        </div>

                        {/* Zone de contenu principal */}
                        <div className="qa-scroll-region" style={{ overflow: showWelcome ? 'hidden' : 'auto' }}>
                            {loadingHistory ? (
                                <div className="qa-loading-stage">
                                    <div className="qa-loading-inline">
                                        <Loader2 className="qa-spinner-glyph" />
                                        <span className="qa-loading-caption">{t.loading}</span>
                                    </div>
                                </div>
                            ) : showWelcome ? (
                                useV2 ? (
                                    // WELCOME SCREEN V2 - Ancien design avec chips
                                    <div className="qa-welcome-canvas">
                                        <div className="qa-welcome-aura" />
                                        <div className="qa-welcome-emblem">
                                            <QAAgentAvatar large />
                                        </div>

                                        <h2 className="qa-welcome-headline">Bienvenue dans Agent QA — Votre Expert en Assurance Qualité V2 !</h2>
                                        <p className="qa-welcome-subline">Comment puis-je vous aider aujourd'hui ?</p>

                                        <div className="qa-welcome-chiprow">
                                            <button className="qa-welcome-chip" onClick={() => quick("tester le login sur https://practice.expandtesting.com/login")} type="button">
                                                <Code2 className="qa-welcome-chipicon" size={16} />
                                                <span className="qa-welcome-chiptext">Test de connexion
</span>
                                            </button>
                                            <button className="qa-welcome-chip" onClick={() => quick("Teste le login sur https://practice.expandtesting.com/login")} type="button">
                                                <Menu className="qa-welcome-chipicon" size={16} />
                                                <span className="qa-welcome-chiptext">Execution Directe via MCP</span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    // WELCOME SCREEN V1 - Nouveau design avec cartes
                                    <div className="qa-welcome-canvas">
                                        <div className="qa-welcome-aura" />
                                        <div className="qa-welcome-emblem">
                                            <QAAgentAvatar large />
                                        </div>

                                        <h2 className="qa-welcome-headline">Bienvenue dans Agent QA — Votre Expert en Assurance Qualité V1 !</h2>
                                        <p className="qa-welcome-subline">Avec quelle version souhaitez-vous travailler ?</p>

                                        <div className="qa-welcome-cards">
                                            {/* Carte Version 1 - Générateur de Code Selenium */}
                                            <div
                                                className="qa-welcome-card"
                                                onClick={() => switchVersion(false)}
                                                role="button"
                                                tabIndex={0}
                                            >
                                                <div className="qa-welcome-card-header">
                                                    <span className="qa-welcome-card-title">Générateur de Code Selenium</span>
                                                    <div className="qa-welcome-card-version">
                                                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                            <path d="M15 1.33988C16.5202 2.21756 17.7826 3.47994 18.6603 5.00014C19.538 6.52033 20 8.24477 20 10.0001C20 11.7555 19.5379 13.4799 18.6602 15.0001C17.7825 16.5203 16.5201 17.7827 14.9999 18.6603C13.4797 19.538 11.7552 20 9.99984 20C8.24446 20 6.52002 19.5379 4.99984 18.6602C3.47965 17.7825 2.21729 16.5201 1.33963 14.9998C0.46198 13.4796 -4.45897e-05 11.7552 3.22765e-09 9.99982L0.00500012 9.67582C0.0610032 7.94882 0.563548 6.26581 1.46364 4.79085C2.36373 3.31589 3.63065 2.09933 5.14089 1.25977C6.65113 0.420202 8.35315 -0.0137107 10.081 0.000330243C11.8089 0.0143712 13.5036 0.475887 15 1.33988ZM11.342 6.55984C11.2186 6.51489 11.0875 6.49471 10.9562 6.50043C10.825 6.50616 10.6962 6.53769 10.5771 6.59323C10.458 6.64876 10.3511 6.72721 10.2624 6.82409C10.1736 6.92096 10.1049 7.03438 10.06 7.15784L8.06 12.6578C7.9693 12.9071 7.98134 13.1822 8.09349 13.4226C8.20564 13.6631 8.4087 13.8491 8.658 13.9398C8.9073 14.0305 9.18243 14.0184 9.42285 13.9063C9.66327 13.7942 9.8493 13.5911 9.94 13.3418L11.94 7.84184C11.985 7.7184 12.0051 7.58731 11.9994 7.45607C11.9937 7.32482 11.9622 7.19599 11.9066 7.07694C11.8511 6.95789 11.7726 6.85094 11.6758 6.76222C11.5789 6.67349 11.4655 6.60473 11.342 6.55984ZM7.207 7.79284C7.01947 7.60537 6.76516 7.50005 6.5 7.50005C6.23484 7.50005 5.98053 7.60537 5.793 7.79284L4.293 9.29282C4.10553 9.48035 4.00021 9.73466 4.00021 9.99982C4.00021 10.265 4.10553 10.5193 4.293 10.7068L5.793 12.2068C5.98053 12.3943 6.23484 12.4996 6.5 12.4996C6.76516 12.4996 7.01947 12.3943 7.207 12.2068L7.29 12.1128C7.43925 11.9204 7.51317 11.6802 7.49789 11.4371C7.48261 11.1941 7.37918 10.965 7.207 10.7928L6.415 9.99982L7.207 9.20682C7.39447 9.0193 7.49979 8.76499 7.49979 8.49983C7.49979 8.23467 7.39447 7.98036 7.207 7.79284ZM14.207 7.79284C14.0195 7.60537 13.7652 7.50005 13.5 7.50005C13.2348 7.50005 12.9805 7.60537 12.793 7.79284L12.71 7.88684C12.5607 8.07924 12.4868 8.31949 12.5021 8.56251C12.5174 8.80554 12.6208 9.03463 12.793 9.20682L13.585 9.99982L12.793 10.7928C12.6108 10.9814 12.51 11.234 12.5123 11.4962C12.5146 11.7584 12.6198 12.0092 12.8052 12.1946C12.9906 12.38 13.2414 12.4852 13.5036 12.4875C13.7658 12.4898 14.0184 12.389 14.207 12.2068L15.707 10.7068C15.8945 10.5193 15.9998 10.265 15.9998 9.99982C15.9998 9.73466 15.8945 9.48035 15.707 9.29282L14.207 7.79284Z" fill="#2B98EE"/>
                                                        </svg>
                                                        <span className="qa-welcome-card-badge">Version 1</span>
                                                    </div>
                                                </div>
                                                <p className="qa-welcome-card-description">
                                                    Transformation d'URL ou de scénarios en scripts Selenium robustes, prêts pour une intégration immédiate
                                                </p>
                                            </div>

                                            {/* Carte Version 2 - Execution Directe via MCP */}
                                            <div
                                                className="qa-welcome-card"
                                                onClick={() => switchVersion(true)}
                                                role="button"
                                                tabIndex={0}
                                            >
                                                <div className="qa-welcome-card-header">
                                                    <span className="qa-welcome-card-title">Execution Directe via MCP</span>
                                                    <div className="qa-welcome-card-version version2">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                            <g clipPath="url(#clip0_1492_15970)">
                                                                <path d="M13.0002 2L13.0182 2.001L13.0343 2.002L13.1172 2.007L13.1283 2.009H13.1392L13.1772 2.018L13.2292 2.026L13.2452 2.032L13.2562 2.033L13.2852 2.044L13.3372 2.058L13.3562 2.067L13.3713 2.071L13.3993 2.085L13.4392 2.102L13.4602 2.114L13.4823 2.124L13.5052 2.139L13.5363 2.156L13.5702 2.18L13.5883 2.191L13.6012 2.203L13.6252 2.22L13.6632 2.254L13.6853 2.271L13.6932 2.281L13.7072 2.293L13.7432 2.334L13.7692 2.361L13.7752 2.37C13.8952 2.517 13.9712 2.692 13.9932 2.883L13.9943 2.895L13.9963 2.936L14.0002 3V9H19.0002C19.1755 8.99996 19.3477 9.04598 19.4996 9.13345C19.6515 9.22092 19.7777 9.34677 19.8656 9.49839C19.9535 9.65001 20 9.82208 20.0005 9.99734C20.001 10.1726 19.9554 10.3449 19.8682 10.497L19.8083 10.588L11.8082 21.588C11.2402 22.371 10.0002 21.968 10.0002 21V15H5.00025C4.82499 15 4.65279 14.954 4.50091 14.8666C4.34904 14.7791 4.22282 14.6532 4.1349 14.5016C4.04699 14.35 4.00047 14.1779 4 14.0027C3.99954 13.8274 4.04514 13.6551 4.13225 13.503L4.19225 13.412L12.1923 2.412L12.2022 2.399L12.2203 2.375L12.2533 2.337L12.2712 2.315L12.2802 2.307L12.2933 2.293L12.3333 2.257L12.3612 2.231L12.3693 2.225C12.4865 2.12908 12.6239 2.06104 12.7712 2.026L12.7822 2.025L12.8092 2.02L12.8833 2.007L12.8942 2.006L12.9353 2.004L13.0002 2Z" fill="#E91E63"/>
                                                            </g>
                                                            <defs>
                                                                <clipPath id="clip0_1492_15970">
                                                                    <rect width="24" height="24" fill="white"/>
                                                                </clipPath>
                                                            </defs>
                                                        </svg>
                                                        <span className="qa-welcome-card-badge">Version 2</span>
                                                    </div>
                                                </div>
                                                <p className="qa-welcome-card-description">
                                                    Automatisation de bout en bout : création des tests et pilotage direct du navigateur via MCP pour une validation en temps réel
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )
                            ) : (
                                // Messages
                                <div className="qa-thread-stack">
                                    {activeTab === "chat" && (
                                        <>
                                            {messages.map((m, i) => {
                                                const last = i === messages.length - 1;
                                                const showTyping = thinking && last && m.role === "assistant" && m.content === "";

                                                return (
                                                    <div
                                                        key={i}
                                                        className={`qa-message-lane ${m.role === "user" ? "qa-message-lane-user" : "qa-message-lane-agent"}`}
                                                    >
                                                        <div className={`qa-message-payload ${m.role === "user" ? "qa-message-user" : "qa-message-agent"}`}>
                                                            <div className={`qa-avatar-shell ${m.role === "user" ? "qa-avatar-shell-user" : ""}`}>
                                                                {m.role === "user" ? (
                                                                    profileImage ? (
                                                                        <img src={profileImage} alt="Profile" className="qa-avatar-image" />
                                                                    ) : (
                                                                        <div className="qa-avatar-initials qa-avatar-initials-user">{initials()}</div>
                                                                    )
                                                                ) : (
                                                                    <QAAgentAvatar />
                                                                )}
                                                            </div>

                                                            <div className="qa-bubble-wrap">
                                                                {m.role === "user" ? (
                                                                    <div className="qa-bubble-user-wrap">
                                                                        <div className="qa-bubble-user">
                                                                            <p className="qa-bubble-usertext">{m.content}</p>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div className="qa-bubble-agent-wrap">
                                                                        <div className="qa-markdown-core qa-markdown-surface">
                                                                            {showTyping ? (
                                                                                <div className="qa-typing-shell">
                                                                                    <div className="qa-typing-dotrow">
                                                                                        <div className="qa-typing-dot" />
                                                                                        <div className="qa-typing-dot" />
                                                                                        <div className="qa-typing-dot" />
                                                                                    </div>
                                                                                    <span>{t.thinking}</span>
                                                                                </div>
                                                                            ) : (
                                                                                <p>{m.content || " "}</p>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                            <div ref={messagesEndRef} />
                                        </>
                                    )}

                                    {/* TEST CASES */}
                                    {activeTab === "testcases" && (
                                        <div className="qa-testcases-grid">
                                            {testCases && testCases.length > 0 ? (
                                                testCases.map((tc, i) => (
                                                    <div key={i} className="qa-testcase-card">
                                                        <div className="qa-testcase-checkbox">
                                                            <button onClick={() => toggleTestCase(i)} className="qa-checkbox-btn">
                                                                {tc.checked ? (
                                                                    <div className="checked" />
                                                                ) : (
                                                                    <div className="unchecked" />
                                                                )}
                                                            </button>
                                                        </div>
                                                        <div className="qa-testcase-content">
                                                            <h3 className="qa-testcase-title">{tc?.title || "Successful login with valid credentials"}</h3>
                                                            <div className="qa-testcase-expected">
                                                                <span className="qa-expected-label">Résultat attendu</span>
                                                                <p className="qa-expected-text">
                                                                    {tc?.expected_result || "User is successfully authenticated and redirected to the Dashboard / Homepage"}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="qa-empty-state" style={{ gridColumn: "1 / -1" }}>
                                                    <p>Aucun cas de test généré</p>
                                                    <button onClick={() => setActiveTab("chat")}>
                                                        Demander au chat
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {activeTab === "selenium" && !useV2 && (
                                        seleniumCode ? (
                                            <div className="qa-code-container">
                                                <div className="qa-code-header">
                                                    <span>selenium_test.py</span>
                                                    <div className="qa-code-actions">
                                                        {!isEditingCode ? (
                                                            <>
                                                                <button onClick={startEditingCode} className="modify-button">
                                                                    <Edit size={14} />
                                                                    Modifier
                                                                </button>
                                                                <button onClick={copyCode} className="copy-button">
                                                                    <Copy size={14} />
                                                                    {copied ? "Copié" : "Copier"}
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button onClick={runEditedCode} disabled={thinking} className="run-button">
                                                                    {thinking ? <Loader2 className="spin" size={14} /> : <Play size={14} />}
                                                                    Exécuter
                                                                </button>
                                                                <button onClick={saveEditedCode} className="save-button">
                                                                    <Save size={14} />
                                                                    Sauvegarder
                                                                </button>
                                                                <button onClick={cancelEditing} className="cancel-button">
                                                                    <X size={14} />
                                                                    Annuler
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="qa-code-content">
                                                    {isEditingCode ? (
                                                        <textarea
                                                            value={editedCode}
                                                            onChange={(e) => setEditedCode(e.target.value)}
                                                            spellCheck="false"
                                                            className="qa-code-textarea"
                                                        />
                                                    ) : (
                                                        <SyntaxHighlighter
                                                            language="python"
                                                            style={github}
                                                            showLineNumbers={true}
                                                            lineNumberStyle={{
                                                                color: '#6e7681',
                                                                minWidth: '40px',
                                                                paddingRight: '16px',
                                                                textAlign: 'right',
                                                                borderRight: '1px solid #e1e4e8',
                                                                marginRight: '16px'
                                                            }}
                                                            customStyle={{
                                                                background: '#ffffff',
                                                                padding: '16px 0',
                                                                margin: 0,
                                                                fontSize: '13px',
                                                                fontFamily: 'SF Mono, Monaco, Consolas, Courier New, monospace',
                                                            }}
                                                            wrapLines={true}
                                                            lineProps={{
                                                                style: {
                                                                    display: 'block',
                                                                    padding: '0 16px',
                                                                    backgroundColor: 'transparent'
                                                                }
                                                            }}
                                                        >
                                                            {seleniumCode}
                                                        </SyntaxHighlighter>
                                                    )}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="qa-empty-state">
                                                <p>Aucun code généré</p>
                                                <button onClick={() => setActiveTab("chat")}>
                                                    Demander au chat
                                                </button>
                                            </div>
                                        )
                                    )}

                                    {activeTab === "results" && (
                                        testResults.length === 0 ? (
                                            <div className="qa-empty-state">
                                                <p>Aucun résultat de test</p>
                                                <button onClick={() => setActiveTab("chat")}>
                                                    Demander au chat
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="qa-stats-grid">
                                                    <div className="qa-stat-card blue">
                                                        <p>Total</p>
                                                        <h3>{stats.totalCount}</h3>
                                                    </div>
                                                    <div className="qa-stat-card pink">
                                                        <p>Succès</p>
                                                        <h3>{stats.successCount}</h3>
                                                    </div>
                                                    <div className="qa-stat-card red">
                                                        <p>Échecs</p>
                                                        <h3>{stats.failureCount}</h3>
                                                    </div>
                                                    <div className="qa-stat-card yellow">
                                                        <p>Erreurs</p>
                                                        <h3>{stats.errorCount}</h3>
                                                    </div>
                                                </div>
                                                <div className="qa-results-list">
                                                    {testResults.map((result, index) => {
                                                        const isSuccess = result.status?.toLowerCase().includes('success');
                                                        const isFailure = result.status?.toLowerCase().includes('fail');

                                                        return (
                                                            <div key={index} className={`qa-result-item ${isSuccess ? 'success' : isFailure ? 'failure' : 'error'}`}>
                                                                <div className="qa-result-header">
                                                                    <div className="qa-result-title">
                                                                        {isSuccess ? <CheckCircle color="#E91E63" /> : isFailure ? <AlertCircle color="#ef4444" /> : <AlertCircle color="#f59e0b" />}
                                                                        <span>Test #{index + 1} - {result.status || "Non spécifié"}</span>
                                                                    </div>
                                                                    {result.details && (
                                                                        <button onClick={() => setExpandedResult(expandedResult === index ? null : index)}>
                                                                            {expandedResult === index ? "Masquer" : "Voir"}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                <p>{result.message}</p>
                                                                {expandedResult === index && result.details && (
                                                                    <pre>{JSON.stringify(result.details, null, 2)}</pre>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </>
                                        )
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Zone de saisie exactement comme Insight */}
                        <div className="qa-input-shell">
                            <div className="qa-input-row">
                                <div className="qa-input-fieldwrap">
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
                                        className="qa-input-textarea"
                                        rows={1}
                                    />
                                </div>

                                <button onClick={sendMessage} disabled={thinking || !input.trim()} className="qa-send-orb" title="Envoyer">
                                    {thinking ? <Loader2 className="qa-send-glyph qa-state-loading" /> : (
                                        <svg className="qa-send-glyph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">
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

export default QAAgentInterface;