import React, { useEffect, useRef, useState } from "react";
import {
    History,
    Loader2,
    Plus,
    Send,
    Trash2,
    Play,
    FileSearch,
    X,
    RefreshCw,
    Settings,
    CheckCircle,
    AlertCircle,
    LayoutDashboard,
    Database,
    BarChart3,
    Calendar,
    Building2,
    Clock,
    Tag,
    Euro,
    Globe,
    Activity,
    Search,
    Filter,
    ChevronLeft,
    ChevronRight,
    MessageSquare
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { scrapperAgentService } from "../../../api/scrapper";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import "./ScrapperAgentInterface.css";

// Types adaptés à la structure réelle de l'API
interface Tender {
    id: number;
    tender_number: string;
    buyer: string;
    publication_date: string;
    subject: string;
    submission_deadline: string;
    category: string;
    sector: string;
    region: string;
    language: string;
    normalized_at: string;
    estimated_budget?: number;
    keywords?: string[];
    summary_fr?: string;
    summary_ar?: string;
}

interface TendersResponse {
    tenders: Tender[];
    total: number;
    page: number;
    page_size: number;
}

interface TenderStats {
    total_tenders: number;
    by_source: Record<string, number>;
    by_status: Record<string, number>;
    by_category?: Record<string, number>;
    by_sector?: Record<string, number>;
    by_region?: Record<string, number>;
}

interface SchedulerStatus {
    is_running: boolean;
    last_run?: string;
    next_run?: string;
    total_runs: number;
}

interface Message {
    role: "user" | "assistant";
    content: string;
}

interface Conversation {
    id: string;
    title: string;
    updated_at: string;
}

const parseSchedulerBoolean = (value: unknown): boolean => {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    if (typeof value === "string") {
        const normalized = value.trim().toLowerCase();
        return ["true", "1", "on", "enabled", "running", "active"].includes(normalized);
    }
    return false;
};

const normalizeSchedulerStatus = (status: any, fallbackRunning: boolean = false): SchedulerStatus => {
    const runningValue =
        status?.is_running ??
        status?.isRunning ??
        status?.running ??
        status?.enabled ??
        status?.active;

    const hasRunningValue = runningValue !== undefined && runningValue !== null;

    const totalRunsValue =
        status?.total_runs ??
        status?.totalRuns ??
        status?.runs ??
        0;

    const parsedTotalRuns = typeof totalRunsValue === "number"
        ? totalRunsValue
        : Number(totalRunsValue) || 0;

    return {
        is_running: hasRunningValue ? parseSchedulerBoolean(runningValue) : fallbackRunning,
        last_run: status?.last_run ?? status?.lastRun,
        next_run: status?.next_run ?? status?.nextRun,
        total_runs: parsedTotalRuns
    };
};

// Avatar pour l'assistant
const ScrapperAgentAvatar = ({ large = false }: { large?: boolean }) => (
    <div className={`scrapper-agent-avatar ${large ? "scrapper-avatar-large" : ""}`}
         style={{
             width: large ? 64 : 40,
             height: large ? 64 : 40,
             borderRadius: large ? 32 : 20,
             background: '#7c3dc1',
             display: 'flex',
             alignItems: 'center',
             justifyContent: 'center',
             boxShadow: 'inset 4px 0 4px 0 rgb(0 0 0 / 0.25)'
         }}>
        <svg xmlns="http://www.w3.org/2000/svg" width={large ? 32 : 20} height={large ? 32 : 20} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
    </div>
);

const ScrapperAgentInterface: React.FC = () => {
    const { userId } = useKeycloakUser();

    // États
    const [userProfileImage, setUserProfileImage] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([
        { role: "assistant", content: "👋 Bonjour ! Je suis votre assistant de veille des appels d'offres." }
    ]);
    const [input, setInput] = useState("");
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [activeTab, setActiveTab] = useState<'chat' | 'dashboard'>('dashboard');
    const [showHistorySidebar, setShowHistorySidebar] = useState(false);

    // Notifications
    const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

    // Données Dashboard
    const [tenders, setTenders] = useState<Tender[]>([]);
    const [tendersTotal, setTendersTotal] = useState<number>(0);
    const [stats, setStats] = useState<TenderStats | null>(null);
    const [schedulerStatus, setSchedulerStatus] = useState<SchedulerStatus | null>(null);

    // Filtres
    const [filters, setFilters] = useState({
        sector: '',
        region: '',
        category: '',
        search: ''
    });
    const [showFilters, setShowFilters] = useState(false);
    const [availableSectors, setAvailableSectors] = useState<string[]>([]);
    const [availableRegions, setAvailableRegions] = useState<string[]>([]);
    const [availableCategories, setAvailableCategories] = useState<string[]>([]);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);

    // État pour le détail sélectionné
    const [selectedDetail, setSelectedDetail] = useState<{
        type: 'sector' | 'region' | null;
        name: string;
        count: number;
        percentage: number;
    } | null>(null);

    // Loading states
    const [loadingScraping, setLoadingScraping] = useState(false);
    const [loadingNormalize, setLoadingNormalize] = useState(false);
    const [loadingScheduler, setLoadingScheduler] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [loadingTenders, setLoadingTenders] = useState(false);
    const [loadingDashboard, setLoadingDashboard] = useState(false);
    const [selectedTender, setSelectedTender] = useState<Tender | null>(null);
    const [loadingTenderDetails, setLoadingTenderDetails] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    // Notifications
    const notify = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
    };

    const formatDate = (dateString?: string) => {
        if (!dateString) return "Date inconnue";
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            });
        } catch {
            return String(dateString);
        }
    };

    const formatDateTime = (dateString?: string) => {
        if (!dateString) return "Date inconnue";
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch {
            return String(dateString);
        }
    };

    const formatAmount = (amount?: number, currency: string = 'TND') => {
        if (!amount) return null;
        return `${amount.toLocaleString('fr-FR')} ${currency}`;
    };

    // Charger la photo de profil
    useEffect(() => {
        if (!userId) return;

        const loadUserProfile = async () => {
            try {
                const userData = await getUser(userId);
                if (userData.profile_image_url) {
                    setUserProfileImage(userData.profile_image_url);
                }
            } catch (error) {
                console.error("Erreur chargement photo profil:", error);
            }
        };

        loadUserProfile();
    }, [userId]);

    // Conversations
    const loadConversations = async () => {
        if (!userId) return;
        try {
            const convs = await scrapperAgentService.getConversations(userId, 20);
            setConversations(Array.isArray(convs) ? convs : []);
        } catch (error) {
            console.error("Erreur chargement conversations:", error);
        }
    };

    const loadConversation = async (id: string) => {
        if (!userId) return;
        setLoadingHistory(true);
        setShowHistorySidebar(false);

        try {
            const history = await scrapperAgentService.getConversationMessages(id, userId);
            setMessages(Array.isArray(history) && history.length > 0 ? history : [
                { role: "assistant", content: "Conversation vide" }
            ]);
            setConversationId(id);
            setActiveTab('chat');
        } catch (error) {
            notify("error", "Erreur de chargement");
        } finally {
            setLoadingHistory(false);
        }
    };

    const newConversation = () => {
        setConversationId(null);
        setMessages([{
            role: "assistant",
            content: "👋 Bonjour ! Je suis votre assistant de veille des appels d'offres."
        }]);
        setActiveTab('chat');
    };

    const deleteConversation = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!userId || !window.confirm("Supprimer cette conversation ?")) return;

        try {
            await scrapperAgentService.deleteConversation(id, userId);
            await loadConversations();
            if (conversationId === id) newConversation();
            notify("success", "Conversation supprimée");
        } catch (error) {
            notify("error", "Erreur lors de la suppression");
        }
    };

    // Chat
    const sendMessage = async () => {
        if (!input.trim() || !userId || loading) return;

        const msg = input.trim();
        setInput("");
        setLoading(true);
        setActiveTab('chat');

        setMessages(prev => [...prev,
            { role: "user", content: msg },
            { role: "assistant", content: "..." }
        ]);

        try {
            let fullResponse = "";

            const onChunk = (chunk: string) => {
                fullResponse += chunk;
                setMessages(prev => {
                    const newMessages = [...prev];
                    if (newMessages.length > 0) {
                        newMessages[newMessages.length - 1].content = fullResponse;
                    }
                    return newMessages;
                });
            };

            const res = conversationId
                ? await scrapperAgentService.continueChat(userId, msg, conversationId, true, onChunk)
                : await scrapperAgentService.startChat(userId, msg, true, onChunk);

            if (!conversationId && res?.conversation_id) {
                setConversationId(res.conversation_id);
                loadConversations();
            }
        } catch (error) {
            setMessages(prev => {
                const newMessages = [...prev];
                if (newMessages.length > 0) {
                    newMessages[newMessages.length - 1].content = "❌ Erreur de connexion";
                }
                return newMessages;
            });
        } finally {
            setLoading(false);
        }
    };

    // Scraping - POST /trigger
    const handleScraping = async () => {
        if (!userId || loadingScraping) return;

        setLoadingScraping(true);
        try {
            const result = await scrapperAgentService.triggerScraping();
            notify("success", result?.message || "Scraping lancé !");
            setMessages(prev => [...prev,
                { role: "assistant", content: `✅ ${result?.message || "Scraping lancé !"}` }
            ]);
            // Recharger les données du dashboard
            loadDashboardData();
        } catch (error: any) {
            const errorMessage = error?.message || "Service indisponible";
            notify("error", errorMessage);
            setMessages(prev => [...prev,
                { role: "assistant", content: `❌ ${errorMessage}` }
            ]);
        } finally {
            setLoadingScraping(false);
        }
    };

    // Normalize - POST /normalize
    const handleNormalize = async () => {
        if (!userId || loadingNormalize) return;

        setLoadingNormalize(true);
        try {
            const result = await scrapperAgentService.normalizeData();
            notify("success", result?.message || "Normalisation terminée !");
            setMessages(prev => [...prev,
                { role: "assistant", content: `✅ ${result?.message || "Normalisation terminée !"}` }
            ]);
            // Recharger les données du dashboard
            loadDashboardData();
        } catch (error: any) {
            const errorMessage = error?.message || "Service indisponible";
            notify("error", errorMessage);
            setMessages(prev => [...prev,
                { role: "assistant", content: `❌ ${errorMessage}` }
            ]);
        } finally {
            setLoadingNormalize(false);
        }
    };

    // Charger les détails d'un appel d'offres - GET /tenders/{id}
    const loadTenderDetails = async (id: number) => {
        if (!userId) return;

        setLoadingTenderDetails(true);
        try {
            const tender = await scrapperAgentService.getTenderById(id);
            setSelectedTender(tender);
        } catch (error) {
            notify("error", "Erreur chargement des détails");
        } finally {
            setLoadingTenderDetails(false);
        }
    };

    // Dashboard - Charger toutes les données
    const loadDashboardData = async () => {
        if (!userId) return;

        setLoadingDashboard(true);
        setLoadingTenders(true);

        try {
            // 1. GET /tenders - Charger les appels d'offres
            console.log("📋 Chargement des appels d'offres...");
            const params: any = {
                limit: 100,
                page: 1
            };
            if (filters.sector) params.sector = filters.sector;
            if (filters.region) params.region = filters.region;
            if (filters.category) params.category = filters.category;
            if (filters.search) params.search = filters.search;

            const response = await scrapperAgentService.getTenders(params);
            console.log("✅ Appels d'offres reçus:", response);

            // La réponse a la structure { tenders: [...], total, page, page_size }
            if (response && typeof response === 'object') {
                if (Array.isArray(response)) {
                    // Si c'est un tableau direct
                    setTenders(response);
                    setTendersTotal(response.length);

                    // Extraire les valeurs uniques pour les filtres
                    const sectors = [...new Set(response.map(t => t.sector).filter(Boolean))];
                    const regions = [...new Set(response.map(t => t.region).filter(Boolean))];
                    const categories = [...new Set(response.map(t => t.category).filter(Boolean))];

                    setAvailableSectors(sectors);
                    setAvailableRegions(regions);
                    setAvailableCategories(categories);

                    // Créer des stats basées sur les données
                    const bySector: Record<string, number> = {};
                    const byRegion: Record<string, number> = {};
                    const byCategory: Record<string, number> = {};

                    response.forEach(t => {
                        if (t.sector) bySector[t.sector] = (bySector[t.sector] || 0) + 1;
                        if (t.region) byRegion[t.region] = (byRegion[t.region] || 0) + 1;
                        if (t.category) byCategory[t.category] = (byCategory[t.category] || 0) + 1;
                    });

                    setStats({
                        total_tenders: response.length,
                        by_source: bySector,
                        by_status: {},
                        by_category: byCategory,
                        by_sector: bySector,
                        by_region: byRegion
                    });

                } else if ('tenders' in response && Array.isArray(response.tenders)) {
                    // Structure avec { tenders: [...] }
                    const tendersData = response.tenders;
                    setTenders(tendersData);
                    setTendersTotal(response.total || tendersData.length);

                    // Extraire les valeurs uniques pour les filtres
                    const sectors = [...new Set(tendersData.map(t => t.sector).filter(Boolean))];
                    const regions = [...new Set(tendersData.map(t => t.region).filter(Boolean))];
                    const categories = [...new Set(tendersData.map(t => t.category).filter(Boolean))];

                    setAvailableSectors(sectors);
                    setAvailableRegions(regions);
                    setAvailableCategories(categories);

                    // Créer des stats basées sur les données
                    const bySector: Record<string, number> = {};
                    const byRegion: Record<string, number> = {};
                    const byCategory: Record<string, number> = {};

                    tendersData.forEach(t => {
                        if (t.sector) bySector[t.sector] = (bySector[t.sector] || 0) + 1;
                        if (t.region) byRegion[t.region] = (byRegion[t.region] || 0) + 1;
                        if (t.category) byCategory[t.category] = (byCategory[t.category] || 0) + 1;
                    });

                    setStats({
                        total_tenders: response.total || tendersData.length,
                        by_source: bySector,
                        by_status: {},
                        by_category: byCategory,
                        by_sector: bySector,
                        by_region: byRegion
                    });
                }
            }
            setLoadingTenders(false);

            // 2. GET /scheduler/status - Charger le statut du scheduler
            console.log("⏰ Chargement du statut scheduler...");
            try {
                const schedulerData = await scrapperAgentService.getSchedulerStatus();
                console.log("✅ Statut scheduler reçu:", schedulerData);
                setSchedulerStatus(normalizeSchedulerStatus(schedulerData, false));
            } catch (error) {
                console.log("Scheduler non disponible");
                setSchedulerStatus((prev) => prev ?? { is_running: false, total_runs: 0 });
            }

        } catch (error) {
            console.error("❌ Erreur chargement dashboard:", error);
            notify("error", "Erreur chargement des données");
            setTenders([]);
        } finally {
            setLoadingDashboard(false);
            setLoadingTenders(false);
        }
    };

    // Appliquer les filtres
    const applyFilters = () => {
        setCurrentPage(1);
        loadDashboardData();
    };

    // Réinitialiser les filtres
    const resetFilters = () => {
        setFilters({
            sector: '',
            region: '',
            category: '',
            search: ''
        });
        setCurrentPage(1);
        setTimeout(() => loadDashboardData(), 100);
    };

    // Scheduler
    const checkSchedulerStatus = async () => {
        if (!userId) return;
        try {
            const status = await scrapperAgentService.getSchedulerStatus();
            setSchedulerStatus(normalizeSchedulerStatus(status, false));
        } catch (error) {
            console.log("Scheduler non disponible");
            setSchedulerStatus((prev) => prev ?? { is_running: false, total_runs: 0 });
        }
    };

    const toggleScheduler = async () => {
        if (!userId || loadingScheduler) return;

        setLoadingScheduler(true);
        try {
            // POST /scheduler/toggle
            const status = await scrapperAgentService.toggleScheduler();
            const normalizedStatus = normalizeSchedulerStatus(status, !isSchedulerRunning);
            setSchedulerStatus(normalizedStatus);
            notify("success", `Scheduler ${normalizedStatus.is_running ? 'activé' : 'désactivé'}`);
            await checkSchedulerStatus();
        } catch (error: any) {
            notify("error", "Action non disponible");
        } finally {
            setLoadingScheduler(false);
        }
    };

    // Init
    useEffect(() => {
        if (!userId) return;
        loadConversations();
        checkSchedulerStatus();
        loadDashboardData();
    }, [userId]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    // Fonction pour générer un graphique circulaire (camembert) - AVEC HOVER
    const PieChart = ({ data, total, colors, title, onSegmentClick }: {
        data: [string, number][];
        total: number;
        colors: string[];
        title: string;
        onSegmentClick?: (name: string, count: number, percentage: number) => void;
    }) => {
        const size = 200;
        const radius = 85;
        const center = size / 2;
        const [hoveredSegment, setHoveredSegment] = useState<{ name: string; count: number; percentage: number } | null>(null);

        let startAngle = 0;

        return (
            <div className="pie-chart-container">
                <h4 className="pie-chart-title">{title}</h4>
                <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
                    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                        {/* Tous les segments */}
                        {data.map(([name, value], index) => {
                            const percentage = value / total;
                            const angle = percentage * 360;
                            const endAngle = startAngle + angle;
                            const percentValue = (percentage * 100).toFixed(1);

                            const startRad = (startAngle - 90) * Math.PI / 180;
                            const endRad = (endAngle - 90) * Math.PI / 180;

                            const x1 = center + radius * Math.cos(startRad);
                            const y1 = center + radius * Math.sin(startRad);
                            const x2 = center + radius * Math.cos(endRad);
                            const y2 = center + radius * Math.sin(endRad);

                            const largeArcFlag = angle > 180 ? 1 : 0;

                            const pathData = [
                                `M ${center} ${center}`,
                                `L ${x1} ${y1}`,
                                `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`,
                                `Z`
                            ].join(' ');

                            const segment = (
                                <path
                                    key={name}
                                    d={pathData}
                                    fill={colors[index % colors.length]}
                                    stroke="white"
                                    strokeWidth="1.5"
                                    style={{
                                        cursor: onSegmentClick ? 'pointer' : 'default',
                                        transition: 'transform 0.2s, filter 0.2s',
                                        filter: hoveredSegment?.name === name ? 'brightness(1.2)' : 'brightness(1)',
                                        transform: hoveredSegment?.name === name ? 'scale(1.02)' : 'scale(1)',
                                        transformOrigin: 'center'
                                    }}
                                    onClick={() => onSegmentClick?.(name, value, parseFloat(percentValue))}
                                    onMouseEnter={() => {
                                        setHoveredSegment({ name, count: value, percentage: parseFloat(percentValue) });
                                    }}
                                    onMouseLeave={() => setHoveredSegment(null)}
                                />
                            );

                            startAngle = endAngle;
                            return segment;
                        })}

                        {/* Petit cercle blanc au centre */}
                        <circle cx={center} cy={center} r="35" fill="white" stroke="#e5e7eb" strokeWidth="1" />
                        <text x={center} y={center + 5} textAnchor="middle" fontSize="16" fontWeight="600" fill="#1f2937">
                            {total}
                        </text>
                    </svg>

                    {/* Info-bulle au survol */}
                    {hoveredSegment && (
                        <div style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -80px)',
                            background: 'white',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                            fontSize: '13px',
                            fontWeight: '500',
                            color: '#1f2937',
                            zIndex: 10,
                            pointerEvents: 'none',
                            whiteSpace: 'nowrap',
                            border: '1px solid #e5e7eb'
                        }}>
                            <strong>{hoveredSegment.name}</strong>: {hoveredSegment.count} ({hoveredSegment.percentage}%)
                        </div>
                    )}
                </div>
                {/* Plus de légende en dessous */}
            </div>
        );
    };

    // Rendu du Dashboard
    const renderDashboard = () => {
        if (loadingDashboard) {
            return (
                <div className="scrapper-loading-stage">
                    <div className="scrapper-loading-inline">
                        <Loader2 className="scrapper-spinner-glyph" />
                        <span>Chargement du tableau de bord...</span>
                    </div>
                </div>
            );
        }

        const colors = ['#2563eb', '#7c3dc1', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#14b8a6', '#d97706', '#059669', '#dc2626', '#9333ea'];
        const totalPages = Math.ceil(tendersTotal / itemsPerPage);
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = Math.min(startIndex + itemsPerPage, tendersTotal);
        const currentTenders = tenders.slice(startIndex, endIndex);

        return (
            <div className="scrapper-dashboard">
                {/* En-tête du dashboard */}
                <div className="scrapper-dashboard-header">
                    <h2>
                        <LayoutDashboard size={24} color="#2563eb" />
                        Tableau de bord des appels d'offres
                    </h2>
                    <button
                        className="scrapper-refresh-btn"
                        onClick={loadDashboardData}
                        disabled={loadingDashboard}
                    >
                        <RefreshCw size={16} className={loadingDashboard ? 'spin' : ''} />
                        Rafraîchir
                    </button>
                </div>

                {/* Filtres */}


                {/* Statistiques générales */}
                {stats && (
                    <div className="scrapper-stats-cards">
                        <div className="scrapper-stat-card blue">
                            <Database size={24} />
                            <div className="scrapper-stat-content">
                                <span className="scrapper-stat-label">Total offres</span>
                                <span className="scrapper-stat-value">{stats.total_tenders}</span>
                            </div>
                        </div>

                        <div className="scrapper-stat-card green">
                            <Building2 size={24} />
                            <div className="scrapper-stat-content">
                                <span className="scrapper-stat-label">Secteurs</span>
                                <span className="scrapper-stat-value">{Object.keys(stats.by_sector || {}).length}</span>
                            </div>
                        </div>

                        <div className="scrapper-stat-card purple">
                            <Globe size={24} />
                            <div className="scrapper-stat-content">
                                <span className="scrapper-stat-label">Régions</span>
                                <span className="scrapper-stat-value">{Object.keys(stats.by_region || {}).length}</span>
                            </div>
                        </div>
                    </div>
                )}

                {/* Graphiques circulaires côte à côte - SANS LÉGENDE MAIS AVEC HOVER */}
                <div className="pie-charts-row">
                    {stats && stats.by_sector && Object.keys(stats.by_sector).length > 0 && (
                        <div className="pie-chart-card">
                            <PieChart
                                data={Object.entries(stats.by_sector).sort((a, b) => b[1] - a[1])}
                                total={stats.total_tenders}
                                colors={colors}
                                title="Secteurs"
                                onSegmentClick={(name, count, percentage) => {
                                    setSelectedDetail({
                                        type: 'sector',
                                        name,
                                        count,
                                        percentage
                                    });
                                }}
                            />
                        </div>
                    )}

                    {stats && stats.by_region && Object.keys(stats.by_region).length > 0 && (
                        <div className="pie-chart-card">
                            <PieChart
                                data={Object.entries(stats.by_region).sort((a, b) => b[1] - a[1])}
                                total={stats.total_tenders}
                                colors={colors}
                                title="Régions"
                                onSegmentClick={(name, count, percentage) => {
                                    setSelectedDetail({
                                        type: 'region',
                                        name,
                                        count,
                                        percentage
                                    });
                                }}
                            />
                        </div>
                    )}
                </div>

                {/* MODALE DE DÉTAILS SIMPLE */}
                {(selectedDetail || selectedTender) && (
                    <>
                        <div className="scrapper-detail-overlay" onClick={() => {
                            setSelectedDetail(null);
                            setSelectedTender(null);
                        }} />
                        <div className="scrapper-detail-modal">
                            <button
                                className="scrapper-detail-close"
                                onClick={() => {
                                    setSelectedDetail(null);
                                    setSelectedTender(null);
                                }}
                            >
                                <X size={16} />
                            </button>
                            <div className="scrapper-detail-content">
                                {selectedDetail && (
                                    <>
                                        <h4>{selectedDetail.name}</h4>
                                        <div className="scrapper-detail-stats">
                                            <div>
                                                <span>Total</span>
                                                <strong>{selectedDetail.count}</strong>
                                            </div>
                                            <div>
                                                <span>Pourcentage</span>
                                                <strong>{selectedDetail.percentage.toFixed(1)}%</strong>
                                            </div>
                                        </div>
                                    </>
                                )}
                                {selectedTender && (
                                    <>
                                        <h4>Détails de l'offre</h4>
                                        <div className="scrapper-detail-info">
                                            <p><strong>N°:</strong> {selectedTender.tender_number}</p>
                                            <p><strong>Acheteur:</strong> {selectedTender.buyer}</p>
                                            <p><strong>Objet:</strong> {selectedTender.subject}</p>
                                            <p><strong>Publié:</strong> {formatDate(selectedTender.publication_date)}</p>
                                            <p><strong>Deadline:</strong> {formatDate(selectedTender.submission_deadline)}</p>
                                            <p><strong>Catégorie:</strong> {selectedTender.category}</p>
                                            <p><strong>Secteur:</strong> {selectedTender.sector}</p>
                                            <p><strong>Région:</strong> {selectedTender.region}</p>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </>
                )}

                {/* Liste des appels d'offres avec navigation */}
                <div className="scrapper-dashboard-section">
                    <h3>
                        <Database size={18} color="#2563eb" />
                        Appels d'offres ({tendersTotal})
                    </h3>

                    {loadingTenders ? (
                        <div className="scrapper-loading-inline">
                            <Loader2 className="scrapper-spinner-glyph" />
                            <span>Chargement des offres...</span>
                        </div>
                    ) : (
                        <>
                            <div className="scrapper-tenders-table" style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                                    <thead>
                                    <tr style={{ backgroundColor: '#f2f2f2', borderBottom: '2px solid #ddd' }}>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>N° A.O</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Acheteur</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Date Publication</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Objet</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Deadline</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Catégorie</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Secteur</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Région</th>
                                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold' }}>Actions</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {currentTenders.map(tender => (
                                        <tr key={tender.id} style={{ borderBottom: '1px solid #eee' }}>
                                            <td style={{ padding: '10px' }}>{tender.tender_number}</td>
                                            <td style={{ padding: '10px' }}>{tender.buyer}</td>
                                            <td style={{ padding: '10px' }}>{formatDate(tender.publication_date)}</td>
                                            <td style={{ padding: '10px', maxWidth: '300px' }}>
                                                <div style={{
                                                    whiteSpace: 'nowrap',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis'
                                                }}>
                                                    {tender.subject}
                                                </div>
                                            </td>
                                            <td style={{ padding: '10px' }}>{formatDate(tender.submission_deadline)}</td>
                                            <td style={{ padding: '10px' }}>{tender.category}</td>
                                            <td style={{ padding: '10px' }}>{tender.sector}</td>
                                            <td style={{ padding: '10px' }}>{tender.region}</td>
                                            <td style={{ padding: '10px' }}>
                                                <button
                                                    onClick={() => loadTenderDetails(tender.id)}
                                                    disabled={loadingTenderDetails}
                                                    style={{
                                                        padding: '4px 8px',
                                                        background: '#2563eb',
                                                        color: 'white',
                                                        border: 'none',
                                                        borderRadius: '4px',
                                                        fontSize: '12px',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    Détails
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>

                            {tenders.length === 0 && (
                                <div className="scrapper-empty-message">
                                    Aucun appel d'offres trouvé. Lancez un scraping pour commencer.
                                </div>
                            )}

                            {/* Navigation Précédent/Suivant */}
                            {totalPages > 1 && (
                                <div style={{
                                    display: 'flex',
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    gap: '10px',
                                    marginTop: '20px'
                                }}>
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                        disabled={currentPage === 1}
                                        style={{
                                            padding: '8px 16px',
                                            background: currentPage === 1 ? '#f3f4f6' : '#2563eb',
                                            color: currentPage === 1 ? '#9ca3af' : 'white',
                                            border: 'none',
                                            borderRadius: '6px',
                                            fontSize: '13px',
                                            fontWeight: '500',
                                            cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}
                                    >
                                        <ChevronLeft size={16} />
                                        Précédent
                                    </button>
                                    <span style={{
                                        padding: '8px 16px',
                                        background: '#f3f4f6',
                                        borderRadius: '6px',
                                        fontSize: '13px',
                                        fontWeight: '500',
                                        color: '#4b5563'
                                    }}>
                                        Page {currentPage} / {totalPages}
                                    </span>
                                    <button
                                        onClick={() => setCurrentPage(prev => prev + 1)}
                                        disabled={currentPage >= totalPages}
                                        style={{
                                            padding: '8px 16px',
                                            background: currentPage >= totalPages ? '#f3f4f6' : '#2563eb',
                                            color: currentPage >= totalPages ? '#9ca3af' : 'white',
                                            border: 'none',
                                            borderRadius: '6px',
                                            fontSize: '13px',
                                            fontWeight: '500',
                                            cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}
                                    >
                                        Suivant
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        );
    };

    const isSchedulerRunning = schedulerStatus?.is_running ?? false;

    return (
        <div className="scrapper-root-frame">
            {/* Toast notifications */}
            {notification && (
                <div className={`scrapper-toast ${notification.type === "success" ? "scrapper-toast-success" : "scrapper-toast-error"}`}>
                    {notification.type === "success" ? (
                        <CheckCircle size={18} />
                    ) : (
                        <AlertCircle size={18} />
                    )}
                    <span>{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="scrapper-toast-close">
                        <X size={16} />
                    </button>
                </div>
            )}

            <div className="scrapper-dialog-orbit">
                {/* Drawer historique */}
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
                            <h2 className="qa-drawer-panel-title">Historique</h2>
                            <button
                                type="button"
                                className="qa-drawer-panel-close"
                                onClick={() => setShowHistorySidebar(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="qa-drawer-panel-body">
                            <button type="button" className="qa-history-createbtn" onClick={newConversation}>
                                <Plus size={18} />
                                <span>Nouvelle conversation</span>
                            </button>

                            <div className="qa-history-list">
                                {conversations.length === 0 ? (
                                    <div className="qa-history-empty">
                                        <div className="qa-history-emptytitle">Aucune conversation</div>
                                    </div>
                                ) : (
                                    conversations.map((conv) => (
                                        <div
                                            key={conv.id}
                                            className={`qa-history-entry ${conversationId === conv.id ? "qa-state-active" : ""}`}
                                            onClick={() => loadConversation(conv.id)}
                                            role="button"
                                            tabIndex={0}
                                        >
                                            <span className="qa-history-entry-title">{conv.title || "Sans titre"}</span>
                                            <button
                                                type="button"
                                                className="qa-history-entry-trash"
                                                onClick={(e) => deleteConversation(conv.id, e)}
                                                aria-label="Delete"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </aside>
                </>

                <div className="scrapper-shell-hub">
                    <div className="scrapper-main-pane">
                        {/* Header */}
                        <div className="scrapper-topbar">
                            <div className="scrapper-topbar-grid">
                                <div className="scrapper-topbar-left">
                                    <div className="scrapper-brand-title">Scrapper Agent</div>
                                </div>

                                <div className="scrapper-session-title">
                                    {conversations.find(c => c.id === conversationId)?.title || "Nouvelle conversation"}
                                </div>

                                <div className="scrapper-topbar-actions">
                                    <button
                                        className="scrapper-topbar-iconbtn"
                                        onClick={newConversation}
                                        title="Nouvelle conversation"
                                    >
                                        <Plus size={22} color="#595959" />
                                    </button>

                                    <button
                                        className="scrapper-topbar-iconbtn"
                                        onClick={() => setShowHistorySidebar(true)}
                                        title="Historique"
                                    >
                                        <History size={22} color="#595959" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Boutons d'action rapide */}
                        <div className="scrapper-action-bar">
                            <button
                                className={`scrapper-action-btn ${activeTab === 'chat' ? 'active' : ''}`}
                                onClick={() => setActiveTab('chat')}
                            >
                                <MessageSquare size={16} />
                                <span>Chat</span>
                            </button>

                            <button
                                className="scrapper-action-btn"
                                onClick={handleScraping}
                                disabled={loadingScraping}
                            >
                                {loadingScraping ? <Loader2 size={16} className="spin" /> : <Play size={16} />}
                                <span>Scraping</span>
                            </button>

                            <button
                                className="scrapper-action-btn"
                                onClick={handleNormalize}
                                disabled={loadingNormalize}
                            >
                                {loadingNormalize ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
                                <span>Normaliser</span>
                            </button>

                            <button
                                className={`scrapper-action-btn scrapper-scheduler-toggle ${isSchedulerRunning ? 'is-on' : ''}`}
                                onClick={toggleScheduler}
                                disabled={loadingScheduler}
                                aria-pressed={isSchedulerRunning}
                                aria-label={isSchedulerRunning ? "Désactiver le scheduler" : "Activer le scheduler"}
                                title={isSchedulerRunning ? "Désactiver le scheduler" : "Activer le scheduler"}
                            >
                                <span className="scrapper-scheduler-toggle-left">
                                    {loadingScheduler ? <Loader2 size={16} className="spin" /> : <Settings size={16} />}
                                    <span>Scheduler</span>
                                </span>
                                <span className={`scrapper-switch ${isSchedulerRunning ? 'is-on' : ''}`} aria-hidden="true">
                                    <span className="scrapper-switch-thumb" />
                                </span>
                            </button>

                            <button
                                className={`scrapper-action-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
                                onClick={() => {
                                    setActiveTab('dashboard');
                                    loadDashboardData();
                                }}
                            >
                                <LayoutDashboard size={16} />
                                <span>Dashboard</span>
                            </button>
                        </div>

                        {/* Zone de contenu */}
                        <div className="scrapper-scroll-region">
                            {loadingHistory ? (
                                <div className="scrapper-loading-stage">
                                    <div className="scrapper-loading-inline">
                                        <Loader2 className="scrapper-spinner-glyph" />
                                        <span>Chargement...</span>
                                    </div>
                                </div>
                            ) : activeTab === 'chat' ? (
                                <div className="scrapper-thread-stack">
                                    {messages.map((msg, index) => {
                                        const showTyping = loading && index === messages.length - 1 && msg.role === "assistant" && msg.content === "...";

                                        return (
                                            <div
                                                key={index}
                                                className={`scrapper-message-lane ${
                                                    msg.role === "user" ? "scrapper-message-lane-user" : "scrapper-message-lane-assistant"
                                                }`}
                                            >
                                                <div className="scrapper-message-payload">
                                                    <div className={`scrapper-avatar-shell ${msg.role === "user" ? "scrapper-avatar-shell-user" : ""}`}>
                                                        {msg.role === "user" ? (
                                                            <div className="scrapper-avatar-initials scrapper-avatar-initials-user">
                                                                {userProfileImage ? (
                                                                    <img
                                                                        src={userProfileImage}
                                                                        alt="Profile"
                                                                        style={{
                                                                            width: '100%',
                                                                            height: '100%',
                                                                            borderRadius: '50%',
                                                                            objectFit: 'cover'
                                                                        }}
                                                                    />
                                                                ) : (
                                                                    "U"
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <ScrapperAgentAvatar />
                                                        )}
                                                    </div>

                                                    <div className="scrapper-bubble-wrap">
                                                        {msg.role === "user" ? (
                                                            <div className="scrapper-bubble-user-wrap">
                                                                <div className="scrapper-bubble-user">
                                                                    <p className="scrapper-bubble-usertext" style={{ marginTop: '4px' }}>{msg.content}</p>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="scrapper-bubble-assistant-wrap">
                                                                <div className="scrapper-markdown-core scrapper-markdown-surface">
                                                                    {showTyping ? (
                                                                        <div className="scrapper-typing-shell">
                                                                            <div className="scrapper-typing-dotrow">
                                                                                <div className="scrapper-typing-dot" />
                                                                                <div className="scrapper-typing-dot" />
                                                                                <div className="scrapper-typing-dot" />
                                                                            </div>
                                                                            <span>Réflexion en cours...</span>
                                                                        </div>
                                                                    ) : (
                                                                        <ReactMarkdown
                                                                            remarkPlugins={[remarkGfm]}
                                                                            components={{
                                                                                p: ({ children }) => <div className="scrapper-md-paragraph">{children}</div>,
                                                                            }}
                                                                        >
                                                                            {msg.content}
                                                                        </ReactMarkdown>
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
                                </div>
                            ) : (
                                renderDashboard()
                            )}
                        </div>

                        {/* Input area - seulement pour le chat */}
                        {activeTab === 'chat' && (
                            <div className="scrapper-input-shell">
                                <div className="scrapper-input-row">
                                    <div className="scrapper-input-fieldwrap">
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
                                            placeholder="Votre message..."
                                            className="scrapper-input-textarea"
                                            rows={1}
                                            disabled={loading}
                                        />
                                    </div>

                                    <button
                                        onClick={sendMessage}
                                        disabled={loading || !input.trim()}
                                        className="scrapper-send-orb"
                                        title="Envoyer"
                                    >
                                        {loading ? (
                                            <Loader2 className="scrapper-send-glyph scrapper-state-loading" />
                                        ) : (
                                            <svg className="scrapper-send-glyph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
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
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ScrapperAgentInterface;
