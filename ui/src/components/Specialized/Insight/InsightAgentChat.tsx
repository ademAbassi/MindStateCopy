import React, {useEffect, useMemo, useRef, useState} from "react";
import {
    AlertCircle,
    CheckCircle,
    ChevronDown,
    ChevronRight,
    Download,
    ExternalLink,
    Loader2,
    Menu,
    Plus,
    Search,
    Send,
    X
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {insightAgentService} from "../../../api/insight";
import {useKeycloakUser} from "../../../auth/KeycloakProvider";
import {getUser} from "../../../api/users";
import "./InsightAgentInterface.css";

interface InsightAgentSession {
    id: string;
    createdAt?: string;
}

interface Message {
    role: "user" | "assistant";
    content: string;
    downloadUrl?: string;
    filename?: string;
    timestamp?: Date;
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

// Avatar pour l'utilisateur
const UserAvatar = ({profileImage, initials = "U"}: { profileImage?: string; initials?: string }) => {
    return (
        <div className="user-avatar-container">
            {profileImage ? (
                <img
                    src={profileImage}
                    alt="Profile"
                    className="avatar-image"
                />
            ) : (
                <div className="avatar-initials">{initials}</div>
            )}
        </div>
    );
};

// Avatar pour l'assistant Insight - Version loupe/analyse
const InsightAvatar = () => (
    <div className="insight-avatar">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <g clipPath="url(#clip0_1966_1783)">
                <path
                    d="M11 19C15.4183 19 19 15.4183 19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19Z"
                    stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M21 21L16.65 16.65" stroke="white" strokeWidth="2" strokeLinecap="round"
                      strokeLinejoin="round"/>
                <path d="M11 8V14" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M8 11H14" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </g>
            <defs>
                <clipPath id="clip0_1966_1783">
                    <rect width="24" height="24" fill="white"/>
                </clipPath>
            </defs>
        </svg>
    </div>
);

// Conversation Item Component
const ConversationItem: React.FC<{
    session: SessionInfo;
    isActive: boolean;
    onSelect: () => void;
    onDelete: (e: React.MouseEvent) => void;
    t: any;
}> = ({session, isActive, onSelect, onDelete, t}) => {
    return (
        <div
            className={`conversation-item-new ${isActive ? 'active' : ''}`}
            onClick={onSelect}
        >
            <div className="conversation-item-content">
                {isActive && <div className="conversation-indicator"/>}
                <div className="conversation-title-text">{session.title || t.noTitle}</div>
            </div>

            <button
                type="button"
                className="conversation-menu-button"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(e);
                }}
            >
                <div className="menu-dot"/>
                <div className="menu-dot"/>
                <div className="menu-dot"/>
            </button>
        </div>
    );
};

// Group sessions by time periods
const groupSessionsByDate = (sessions: SessionInfo[], t: any) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const thisWeekStart = new Date(today);
    thisWeekStart.setDate(today.getDate() - today.getDay());

    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(thisWeekStart.getDate() - 7);

    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const groups: { [key: string]: SessionInfo[] } = {
        [t.today]: [],
        [t.yesterday]: [],
        [t.thisWeek]: [],
        [t.lastWeek]: [],
        [t.thisMonth]: [],
        [t.lastMonth]: [],
        [t.older]: []
    };

    sessions.forEach(session => {
        const sessionDate = new Date(session.lastActivity);
        const sessionDateOnly = new Date(sessionDate.getFullYear(), sessionDate.getMonth(), sessionDate.getDate());

        if (sessionDateOnly.getTime() === today.getTime()) {
            groups[t.today].push(session);
        } else if (sessionDateOnly.getTime() === yesterday.getTime()) {
            groups[t.yesterday].push(session);
        } else if (sessionDate >= thisWeekStart && sessionDate < today) {
            groups[t.thisWeek].push(session);
        } else if (sessionDate >= lastWeekStart && sessionDate < thisWeekStart) {
            groups[t.lastWeek].push(session);
        } else if (sessionDate >= thisMonthStart && sessionDate < thisWeekStart) {
            groups[t.thisMonth].push(session);
        } else if (sessionDate >= lastMonthStart && sessionDate < thisMonthStart) {
            groups[t.lastMonth].push(session);
        } else {
            groups[t.older].push(session);
        }
    });

    // Remove empty groups
    return Object.entries(groups).filter(([_, sessions]) => sessions.length > 0);
};

// Icône trois points pour historique
const ThreeDotsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_14095)">
            <path
                d="M11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12Z"
                stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path
                d="M11 19C11 19.2652 11.1054 19.5196 11.2929 19.7071C11.4804 19.8946 11.7348 20 12 20C12.2652 20 12.5196 19.8946 12.7071 19.7071C12.8946 19.5196 13 19.2652 13 19C13 18.7348 12.8946 18.4804 12.7071 18.2929C12.5196 18.1054 12.2652 18 12 18C11.7348 18 11.4804 18.1054 11.2929 18.2929C11.1054 18.4804 11 18.7348 11 19Z"
                stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path
                d="M11 5C11 5.26522 11.1054 5.51957 11.2929 5.70711C11.4804 5.89464 11.7348 6 12 6C12.2652 6 12.5196 5.89464 12.7071 5.70711C12.8946 5.51957 13 5.26522 13 5C13 4.73478 12.8946 4.48043 12.7071 4.29289C12.5196 4.10536 12.2652 4 12 4C11.7348 4 11.4804 4.10536 11.2929 4.29289C11.1054 4.48043 11 4.73478 11 5Z"
                stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_1648_14095">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const InsightAgentInterface: React.FC = () => {
    // Auth
    const {userId, isAuthenticated} = useKeycloakUser();

    // État pour la langue actuelle
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    // Traductions pour chaque langue
    const translations = {
        'Français': {
            // Interface principale
            history: "Historique",
            searchPlaceholder: "Rechercher une analyse...",
            newAnalysis: "Nouvelle analyse",
            noConversationsTitle: "Aucune analyse trouvée !",
            noConversationsSubtitle: "Démarrez votre première analyse<br />dans le panneau de droite.",
            deleteAll: "Supprimer toutes les analyses",
            loading: "Chargement...",

            // Groupes de dates
            today: "Aujourd'hui",
            yesterday: "Hier",
            thisWeek: "Cette semaine",
            lastWeek: "Semaine dernière",
            thisMonth: "Ce mois-ci",
            lastMonth: "Mois dernier",
            older: "Plus ancien",

            // Chat interface
            agentTitle: "Insight Agent",
            statusReady: "Prêt à analyser",
            viewReport: "Voir le rapport",
            downloading: "Téléchargement...",
            downloadPDF: "Télécharger PDF",

            // Messages
            welcomeMessage: "**👋 Bonjour ! Je suis votre assistant en analyse stratégique.**\n",
            newSessionMessage: "**Nouvelle session d'analyse**\n\nPosez-moi votre question ou demandez une analyse complète pour générer un rapport.",
            loadedSessionMessage: "**Session d'analyse chargée**\n\nVous pouvez continuer votre analyse ou demander un rapport complet.",
            notFoundMessage: "⚠️ Analyse introuvable\n\nCréons une nouvelle analyse pour commencer.",

            // Input
            inputPlaceholder: "Décrivez votre demande d'analyse ou posez votre question...",

            // Notifications
            allDeletedSuccess: "Toutes les analyses ont été supprimées",
            deleteError: "Erreur lors de la suppression",
            reportDownloadSuccess: "Rapport téléchargé avec succès",
            downloadError: "Échec du téléchargement",
            popupError: "Impossible d'ouvrir une nouvelle fenêtre. Vérifiez vos paramètres de bloqueur de pop-up.",
            htmlError: "Impossible de charger la vue HTML",

            // Confirmations
            deleteConfirmation: "Voulez-vous vraiment supprimer cette analyse ?",

            // Autres
            noTitle: "Analyse sans titre",
            serviceError: "Service temporairement indisponible. Veuillez réessayer.",
        },
        'English': {
            // Main interface
            history: "History",
            searchPlaceholder: "Search an analysis...",
            newAnalysis: "New analysis",
            noConversationsTitle: "No analysis found!",
            noConversationsSubtitle: "Start your first analysis<br />in the right panel.",
            deleteAll: "Delete all analyses",
            loading: "Loading...",

            // Date groups
            today: "Today",
            yesterday: "Yesterday",
            thisWeek: "This week",
            lastWeek: "Last week",
            thisMonth: "This month",
            lastMonth: "Last month",
            older: "Older",

            // Chat interface
            agentTitle: "Insight Agent",
            statusReady: "Ready to analyze",
            viewReport: "View report",
            downloading: "Downloading...",
            downloadPDF: "Download PDF",

            // Messages
            welcomeMessage: "**👋 Hello! I am your strategic analysis assistant.**\n",
            newSessionMessage: "**New analysis session**\n\nAsk me your question or request a complete analysis to generate a report.",
            loadedSessionMessage: "**Analysis session loaded**\n\nYou can continue your analysis or request a complete report.",
            notFoundMessage: "⚠️ Analysis not found\n\nLet's create a new analysis to get started.",

            // Input
            inputPlaceholder: "Describe your analysis request or ask your question...",

            // Notifications
            allDeletedSuccess: "All analyses have been deleted",
            deleteError: "Error during deletion",
            reportDownloadSuccess: "Report downloaded successfully",
            downloadError: "Download failed",
            popupError: "Unable to open a new window. Check your pop-up blocker settings.",
            htmlError: "Unable to load HTML view",

            // Confirmations
            deleteConfirmation: "Do you really want to delete this analysis?",

            // Others
            noTitle: "Untitled analysis",
            serviceError: "Service temporarily unavailable. Please try again.",
        },
        'Espagnol': {
            // Interfaz principal
            history: "Historial",
            searchPlaceholder: "Buscar un análisis...",
            newAnalysis: "Nuevo análisis",
            noConversationsTitle: "¡No se encontraron análisis!",
            noConversationsSubtitle: "Inicie su primer análisis<br />en el panel derecho.",
            deleteAll: "Eliminar todos los análisis",
            loading: "Cargando...",

            // Grupos de fechas
            today: "Hoy",
            yesterday: "Ayer",
            thisWeek: "Esta semana",
            lastWeek: "Semana pasada",
            thisMonth: "Este mes",
            lastMonth: "Mes pasado",
            older: "Más antiguo",

            // Interfaz de chat
            agentTitle: "Insight Agent",
            statusReady: "Listo para analizar",
            viewReport: "Ver informe",
            downloading: "Descargando...",
            downloadPDF: "Descargar PDF",

            // Mensajes
            welcomeMessage: "**👋 ¡Hola! Soy tu asistente de análisis estratégico.**\n",
            newSessionMessage: "**Nueva sesión de análisis**\n\nHazme tu pregunta o solicita un análisis completo para generar un informe.",
            loadedSessionMessage: "**Sesión de análisis cargada**\n\nPuedes continuar tu análisis o solicitar un informe completo.",
            notFoundMessage: "⚠️ Análisis no encontrado\n\nCreemos un nuevo análisis para comenzar.",

            // Input
            inputPlaceholder: "Describe tu solicitud de análisis o haz tu pregunta...",

            // Notificaciones
            allDeletedSuccess: "Todos los análisis han sido eliminados",
            deleteError: "Error durante la eliminación",
            reportDownloadSuccess: "Informe descargado exitosamente",
            downloadError: "Error en la descarga",
            popupError: "No se puede abrir una nueva ventana. Verifica la configuración de bloqueador de ventanas emergentes.",
            htmlError: "No se puede cargar la vista HTML",

            // Confirmaciones
            deleteConfirmation: "¿Realmente quieres eliminar este análisis?",

            // Otros
            noTitle: "Análisis sin título",
            serviceError: "Servicio temporalmente no disponible. Por favor, inténtalo de nuevo.",
        },
        'Deutsch': {
            // Hauptoberfläche
            history: "Verlauf",
            searchPlaceholder: "Analyse suchen...",
            newAnalysis: "Neue Analyse",
            noConversationsTitle: "Keine Analyse gefunden!",
            noConversationsSubtitle: "Starten Sie Ihre erste Analyse<br />im rechten Bereich.",
            deleteAll: "Alle Analysen löschen",
            loading: "Wird geladen...",

            // Datumsgruppen
            today: "Heute",
            yesterday: "Gestern",
            thisWeek: "Diese Woche",
            lastWeek: "Letzte Woche",
            thisMonth: "Diesen Monat",
            lastMonth: "Letzten Monat",
            older: "Älter",

            // Chat-Oberfläche
            agentTitle: "Insight Agent",
            statusReady: "Bereit zur Analyse",
            viewReport: "Bericht anzeigen",
            downloading: "Wird heruntergeladen...",
            downloadPDF: "PDF herunterladen",

            // Nachrichten
            welcomeMessage: "**👋 Hallo! Ich bin Ihr strategischer Analyse-Assistent.**\n",
            newSessionMessage: "**Neue Analysesitzung**\n\nStellen Sie mir Ihre Frage oder fordern Sie eine vollständige Analyse an, um einen Bericht zu erstellen.",
            loadedSessionMessage: "**Analysesitzung geladen**\n\nSie können Ihre Analyse fortsetzen oder einen vollständigen Bericht anfordern.",
            notFoundMessage: "⚠️ Analyse nicht gefunden\n\nLassen Sie uns eine neue Analyse erstellen, um zu beginnen.",

            // Input
            inputPlaceholder: "Beschreiben Sie Ihre Analyseanfrage oder stellen Sie Ihre Frage...",

            // Benachrichtigungen
            allDeletedSuccess: "Alle Analysen wurden gelöscht",
            deleteError: "Fehler beim Löschen",
            reportDownloadSuccess: "Bericht erfolgreich heruntergeladen",
            downloadError: "Download fehlgeschlagen",
            popupError: "Kann kein neues Fenster öffnen. Überprüfen Sie Ihre Popup-Blocker-Einstellungen.",
            htmlError: "HTML-Ansicht kann nicht geladen werden",

            // Bestätigungen
            deleteConfirmation: "Möchten Sie diese Analyse wirklich löschen?",

            // Andere
            noTitle: "Analyse ohne Titel",
            serviceError: "Dienst vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut.",
        }
    };

    // Fonction pour obtenir les traductions
    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    // Écouter les changements de localStorage pour la langue
    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener('storage', handleStorageChange);

        // Vérifier régulièrement les changements
        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    // Initialiser les messages avec la traduction actuelle
    const [messages, setMessages] = useState<Message[]>(() => [
        {
            role: "assistant",
            content: t.welcomeMessage,
            timestamp: new Date(),
        },
    ]);
    const [input, setInput] = useState("");
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [thinking, setThinking] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set([t.today]));
    const [showHistoryMenu, setShowHistoryMenu] = useState(false);
    const [reportAvailable, setReportAvailable] = useState<string | null>(null);
    const [downloading, setDownloading] = useState(false);

    // État pour la photo de profil de l'utilisateur
    const [userProfile, setUserProfile] = useState<{
        firstName?: string;
        lastName?: string;
    }>({});
    const [profileImage, setProfileImage] = useState<string | null>(null);

    // État pour la sidebar responsive
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const [downloadingFiles, setDownloadingFiles] = useState<Set<string>>(new Set());

    // Fonction helper pour obtenir les initiales
    const getInitialsFromName = () => {
        if (!userProfile.firstName && !userProfile.lastName) return 'U';
        const first = userProfile.firstName?.charAt(0) || '';
        const last = userProfile.lastName?.charAt(0) || '';
        return (first + last).toUpperCase() || 'U';
    };

    useEffect(() => {
        loadConversationsFromServer();
    }, [userId, currentLanguage]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
    }, [messages, thinking]);

    // Mettre à jour le message initial quand la langue change
    useEffect(() => {
        // Si c'est une nouvelle session (pas de conversationId) et qu'il n'y a qu'un seul message,
        // mettre à jour le message de bienvenue
        if (!conversationId && messages.length === 1 && messages[0].role === "assistant") {
            setMessages([
                {
                    role: "assistant",
                    content: t.welcomeMessage,
                    timestamp: new Date(),
                },
            ]);
        }

        // Mettre à jour les groupes expandés
        setExpandedGroups(new Set([t.today]));
    }, [currentLanguage, t.welcomeMessage, t.today]);

    // Charger le profil utilisateur
    useEffect(() => {
        const loadUserProfile = async () => {
            if (!userId) return;
            try {
                const data = await getUser(userId);
                setUserProfile({
                    firstName: data.first_name,
                    lastName: data.last_name,
                });
                setProfileImage((data as any).profile_image_url || null);
            } catch (err) {
                console.error("Erreur chargement profil:", err);
            }
        };

        loadUserProfile();
    }, [userId]);

    // Load conversations from server
    const loadConversationsFromServer = async () => {
        if (!userId) return;

        try {
            const response = await insightAgentService.getConversations(userId, 20);
            const serverSessions: SessionInfo[] = response.map((c: any) => ({
                id: c.id,
                title: c.title || "📊 " + t.noTitle,
                preview: "",
                lastActivity: c.updated_at || c.created_at,
                messageCount: 0
            }));
            setSessions(serverSessions);
        } catch (error) {
            console.log("Erreur chargement conversations:", error);
        }
    };

    const showNotification = (type: "success" | "error", message: string) => {
        setNotification({type, message});
        setTimeout(() => setNotification(null), 5000);
    };

    const toggleGroup = (groupName: string) => {
        setExpandedGroups(prev => {
            const newSet = new Set(prev);
            if (newSet.has(groupName)) {
                newSet.delete(groupName);
            } else {
                newSet.add(groupName);
            }
            return newSet;
        });
    };

    const filterSessions = (sessions: SessionInfo[]) => {
        if (!searchQuery.trim()) return sessions;

        const query = searchQuery.toLowerCase();
        return sessions.filter(session =>
            session.title.toLowerCase().includes(query) ||
            session.preview.toLowerCase().includes(query)
        );
    };

    const createNewSession = async () => {
        setConversationId(null);
        setReportAvailable(null);
        setMessages([
            {
                role: "assistant",
                content: t.newSessionMessage,
                timestamp: new Date(),
            }
        ]);
        setSidebarOpen(false); // Fermer la sidebar sur mobile

        // Refresh conversation list from server
        if (userId) {
            try {
                const response = await insightAgentService.getConversations(userId, 20);
                const serverSessions: SessionInfo[] = response.map((c: any) => ({
                    id: c.id,
                    title: c.title || "📊 " + t.noTitle,
                    preview: "",
                    lastActivity: c.updated_at || c.created_at,
                    messageCount: 0
                }));
                setSessions(serverSessions);
            } catch (e) {
                console.log("Could not refresh conversations:", e);
            }
        }
    };

    const loadSession = async (conversationIdToLoad: string) => {
        if (conversationIdToLoad === "new") {
            await createNewSession();
            return;
        }

        if (!userId) return;

        setLoadingHistory(true);

        try {
            const history = await insightAgentService.getConversationMessages(conversationIdToLoad, userId);

            if (history && history.length > 0) {
                const formattedMessages: Message[] = history.map((msg: any) => ({
                    role: msg.role as "user" | "assistant",
                    content: msg.content,
                    timestamp: new Date(msg.timestamp),
                }));
                setMessages(formattedMessages);
            } else {
                setMessages([
                    {
                        role: "assistant",
                        content: t.loadedSessionMessage,
                        timestamp: new Date(),
                    }
                ]);
            }

            setConversationId(conversationIdToLoad);

            // Vérifier si un rapport est disponible
            try {
                const hasReport = await insightAgentService.checkReportAvailable(conversationIdToLoad);
                setReportAvailable(hasReport ? conversationIdToLoad : null);
            } catch (e) {
                console.log("Pas de rapport disponible:", e);
                setReportAvailable(null);
            }
        } catch (error: any) {
            console.log("Erreur chargement historique:", error);
            setMessages([{
                role: "assistant",
                content: t.notFoundMessage,
                timestamp: new Date(),
            }]);
            setConversationId(null);
            setReportAvailable(null);
        } finally {
            setLoadingHistory(false);
            setSidebarOpen(false); // Fermer la sidebar sur mobile
        }
    };

    const deleteSession = async (conversationIdToDelete: string, e: React.MouseEvent) => {
        e.stopPropagation();

        if (!window.confirm(t.deleteConfirmation)) {
            return;
        }

        if (!userId) return;

        try {
            await insightAgentService.deleteConversation(conversationIdToDelete, userId);
            // Refresh list from server
            const response = await insightAgentService.getConversations(userId, 20);
            const serverSessions: SessionInfo[] = response.map((c: any) => ({
                id: c.id,
                title: c.title || "📊 " + t.noTitle,
                preview: "",
                lastActivity: c.updated_at || c.created_at,
                messageCount: 0
            }));
            setSessions(serverSessions);
        } catch (e) {
            console.warn("Delete failed:", e);
        }

        if (conversationId === conversationIdToDelete) {
            setConversationId(null);
            setMessages([
                {
                    role: "assistant",
                    content: t.newSessionMessage,
                    timestamp: new Date(),
                }
            ]);
            setReportAvailable(null);
        }
    };

    const deleteAllConversations = async () => {
        if (!userId) return;

        try {
            // Supprimer toutes les conversations une par une
            for (const session of sessions) {
                try {
                    await insightAgentService.deleteConversation(session.id, userId);
                } catch (e) {
                    console.warn(`Erreur suppression analyse ${session.id}:`, e);
                }
            }

            // Vider la liste locale
            setSessions([]);

            // Si la conversation actuelle fait partie de celles supprimées
            if (conversationId && sessions.some(s => s.id === conversationId)) {
                setConversationId(null);
                setMessages([
                    {
                        role: "assistant",
                        content: t.newSessionMessage,
                        timestamp: new Date(),
                    }
                ]);
                setReportAvailable(null);
            }

            showNotification("success", t.allDeletedSuccess);
            setShowHistoryMenu(false);
        } catch (error) {
            console.error("Erreur suppression toutes analyses:", error);
            showNotification("error", t.deleteError);
        }
    };

    const sendMessage = async () => {
        if (!input.trim() || thinking) return;
        if (!userId) return;

        const userMsg = input.trim();
        const userMessage: Message = {
            role: "user",
            content: userMsg,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, userMessage]);
        setInput("");
        setThinking(true);

        // Add placeholder message for streaming
        setMessages(prev => [...prev, {
            role: "assistant",
            content: "",
            timestamp: new Date(),
        }]);

        let streamedText = "";

        try {
            let result;

            // Streaming callback that updates the last message progressively
            const onStreamChunk = (chunk: string) => {
                streamedText += chunk;

                setMessages(prev => {
                    const updated = [...prev];
                    updated[updated.length - 1] = {
                        role: "assistant",
                        content: streamedText,
                        timestamp: new Date(),
                    };
                    return updated;
                });
            };

            if (!conversationId) {
                result = await insightAgentService.createConversation(
                    userId,
                    userMsg,
                    true,
                    onStreamChunk
                );
                // Set the conversation ID from the response (if available)
                if (result.conversation_id) {
                    setConversationId(result.conversation_id);
                }
            } else {
                result = await insightAgentService.continueConversation(
                    userId,
                    userMsg,
                    conversationId,
                    true,
                    onStreamChunk
                );
            }

            // Vérifier si un rapport est disponible après la réponse
            const convId = result.conversation_id || conversationId;
            if (convId) {
                try {
                    const hasReport = await insightAgentService.checkReportAvailable(convId);
                    setReportAvailable(hasReport ? convId : null);
                } catch (e) {
                    console.log("Pas de rapport disponible:", e);
                    setReportAvailable(null);
                }
            }

            // Refresh conversation list from server
            try {
                const response = await insightAgentService.getConversations(userId, 20);
                const serverSessions: SessionInfo[] = response.map((c: any) => ({
                    id: c.id,
                    title: c.title || "📊 " + t.noTitle,
                    preview: "",
                    lastActivity: c.updated_at || c.created_at,
                    messageCount: 0
                }));
                setSessions(serverSessions);
            } catch (e) {
                console.log("Could not refresh conversations:", e);
            }

        } catch (error: any) {
            const errorMsg = error.message || t.serviceError;
            // Replace placeholder with error message
            setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = {
                    role: "assistant",
                    content: `❌ Erreur\n\n${errorMsg}`,
                    timestamp: new Date(),
                };
                return updated;
            });
        } finally {
            setThinking(false);
        }
    };

    const viewReportHtml = async () => {
        if (!reportAvailable) return;

        try {
            const html = await insightAgentService.getReportHtml(reportAvailable);

            const newWindow = window.open('', '_blank');
            if (newWindow) {
                newWindow.document.open();
                newWindow.document.write(html);
                newWindow.document.close();
            } else {
                showNotification("error", t.popupError);
            }
        } catch (error: any) {
            console.error("❌ Erreur vue HTML:", error);
            showNotification("error", error.message || t.htmlError);
        }
    };

    const handleDownload = async (filename: string = "rapport-insight.pdf") => {
        if (!reportAvailable) return;

        if (downloadingFiles.has(filename)) return;

        setDownloadingFiles(prev => new Set(prev).add(filename));
        setDownloading(true);

        try {
            await insightAgentService.downloadReport(reportAvailable);
            showNotification("success", t.reportDownloadSuccess);
        } catch (error: any) {
            console.error("Download error:", error);
            showNotification("error", `Erreur: ${error.message || t.downloadError}`);
        } finally {
            setDownloadingFiles(prev => {
                const next = new Set(prev);
                next.delete(filename);
                return next;
            });
            setDownloading(false);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value);
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
        }
    };

    const filteredSessions = filterSessions(sessions);
    const groupedSessions = useMemo(() => groupSessionsByDate(filteredSessions, t), [filteredSessions, t]);

    return (
        <div className="insight-agent-main-container">
            {/* Notification */}
            {notification && (
                <div className={`notification ${notification.type}`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="notification-icon"/>
                    ) : (
                        <AlertCircle className="notification-icon"/>
                    )}
                    <span className="notification-message">{notification.message}</span>
                    <button
                        onClick={() => setNotification(null)}
                        className="notification-close"
                    >
                        <X className="close-icon"/>
                    </button>
                </div>
            )}

            {/* Container principal */}
            <div className="insight-agent-container">
                {/* Mobile Menu Button */}
                <button
                    onClick={() => setSidebarOpen(true)}
                    className="lg:hidden fixed top-4 left-4 z-40 p-3 bg-white rounded-2xl shadow-lg border border-gray-200"
                >
                    <Menu size={24} className="text-gray-700"/>
                </button>

                {/* SIDEBAR HISTORIQUE - RESPONSIVE */}
                <div
                    className={`conversations-sidebar-new fixed lg:static inset-y-0 left-0 z-30 transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
                    {/* Mobile Header */}
                    <div className="lg:hidden flex items-center justify-between p-4 border-b border-gray-200 bg-white">
                        <h2 className="text-lg font-semibold text-gray-900">{t.history}</h2>
                        <button onClick={() => setSidebarOpen(false)} className="p-2 hover:bg-gray-100 rounded-xl">
                            <X size={24} className="text-gray-600"/>
                        </button>
                    </div>

                    {/* Header */}
                    <div className="sidebar-header">
                        <h2 className="sidebar-title">{t.history}</h2>
                        <div className="relative">
                            <button
                                className="history-menu-button"
                                onClick={() => setShowHistoryMenu(!showHistoryMenu)}
                            >
                                <ThreeDotsIcon/>
                            </button>

                            {/* Menu déroulant */}
                            {showHistoryMenu && (
                                <div className="history-menu">
                                    <button
                                        onClick={deleteAllConversations}
                                        className="menu-delete-btn"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"
                                             viewBox="0 0 20 20" fill="none">
                                            <g clipPath="url(#clip0_1703_10495)">
                                                <path d="M3.33398 5.8335H16.6673" stroke="#D02B23" strokeWidth="1.5"
                                                      strokeLinecap="round" strokeLinejoin="round"/>
                                                <path d="M8.33398 9.1665V14.1665" stroke="#D02B23" strokeWidth="1.5"
                                                      strokeLinecap="round" strokeLinejoin="round"/>
                                                <path d="M11.666 9.1665V14.1665" stroke="#D02B23" strokeWidth="1.5"
                                                      strokeLinecap="round" strokeLinejoin="round"/>
                                                <path
                                                    d="M4.16602 5.8335L4.99935 15.8335C4.99935 16.2755 5.17494 16.6994 5.4875 17.012C5.80006 17.3246 6.22399 17.5002 6.66602 17.5002H13.3327C13.7747 17.5002 14.1986 17.3246 14.5112 17.012C14.8238 16.6994 14.9993 16.2755 14.9993 15.8335L15.8327 5.8335"
                                                    stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round"
                                                    strokeLinejoin="round"/>
                                                <path
                                                    d="M7.5 5.83333V3.33333C7.5 3.11232 7.5878 2.90036 7.74408 2.74408C7.90036 2.5878 8.11232 2.5 8.33333 2.5H11.6667C11.8877 2.5 12.0996 2.5878 12.2559 2.74408C12.4122 2.90036 12.5 3.11232 12.5 3.33333V5.83333"
                                                    stroke="#D02B23" strokeWidth="1.5" strokeLinecap="round"
                                                    strokeLinejoin="round"/>
                                            </g>
                                            <defs>
                                                <clipPath id="clip0_1703_10495">
                                                    <rect width="20" height="20" fill="white"/>
                                                </clipPath>
                                            </defs>
                                        </svg>
                                        <span className="delete-text">{t.deleteAll}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    <div className="sidebar-content">
                        {/* Search */}
                        <div className="search-box">
                            <input
                                type="text"
                                placeholder={t.searchPlaceholder}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="search-input"
                            />
                            <Search className="search-icon" size={20} color="#595959"/>
                        </div>

                        {/* Bouton Nouvelle Analyse */}
                        <button
                            type="button"
                            className="new-conversation-button"
                            onClick={() => loadSession("new")}
                        >
                            <Plus size={20} strokeWidth={2.5}/>
                            <span>{t.newAnalysis}</span>
                        </button>

                        {/* Conversations List */}
                        <div className="conversations-scroll">
                            {sessions.length === 0 ? (
                                <div className="empty-conversations">
                                    <div className="empty-title">
                                        {t.noConversationsTitle}
                                    </div>
                                    <div
                                        className="empty-subtitle"
                                        dangerouslySetInnerHTML={{__html: t.noConversationsSubtitle}}
                                    />
                                </div>
                            ) : (
                                <div className="grouped-conversations">
                                    {groupedSessions.map(([groupName, groupSessions]) => {
                                        const isExpanded = expandedGroups.has(groupName);

                                        return (
                                            <div key={groupName} className="conversation-group">
                                                <div
                                                    className="group-header"
                                                    onClick={() => toggleGroup(groupName)}
                                                >
                                                    <span className="group-title">{groupName}</span>
                                                    <button type="button" className="group-toggle-btn">
                                                        {isExpanded ? (
                                                            <ChevronDown size={18}/>
                                                        ) : (
                                                            <ChevronRight size={18}/>
                                                        )}
                                                    </button>
                                                </div>
                                                {isExpanded && (
                                                    <div className="group-items">
                                                        {groupSessions.map(session => (
                                                            <ConversationItem
                                                                key={session.id}
                                                                session={session}
                                                                isActive={conversationId === session.id}
                                                                onSelect={() => loadSession(session.id)}
                                                                onDelete={(e: React.MouseEvent) => deleteSession(session.id, e)}
                                                                t={t}
                                                            />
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

                {/* Overlay pour mobile */}
                {sidebarOpen &&
                    <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)}/>}

                {/* CONTENEUR DROITE - RESPONSIVE */}
                <div className="insight-chat-container">
                    {/* ZONE CHAT PRINCIPALE */}
                    <div className="chat-area">
                        {/* HEADER du chat principal - RESPONSIVE */}
                        <div className="chat-header">
                            <div className="header-content">
                                <div className="header-left">
                                    <div className="chat-title">
                                        {t.agentTitle}
                                    </div>
                                </div>
                                {/* VERSION RESPONSIVE : Boutons adaptés */}
                                {reportAvailable && (
                                    <div className="header-buttons">
                                        <button
                                            onClick={viewReportHtml}
                                            disabled={downloading || thinking}
                                            className="view-report-btn"
                                        >
                                            <ExternalLink className="report-icon"/>
                                            <span className="report-btn-text hidden sm:inline">
                                                {t.viewReport}
                                            </span>
                                            <span className="sm:hidden">Voir</span>
                                        </button>
                                        <button
                                            onClick={() => handleDownload("rapport-insight.pdf")}
                                            disabled={downloading || thinking || downloadingFiles.has("rapport-insight.pdf")}
                                            className="download-report-btn"
                                        >
                                            {downloadingFiles.has("rapport-insight.pdf") || downloading ? (
                                                <>
                                                    <Loader2 className="download-icon loading"/>
                                                    <span className="download-btn-text hidden sm:inline">
                                                        {t.downloading}
                                                    </span>
                                                    <span className="sm:hidden">...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Download className="download-icon"/>
                                                    <span className="download-btn-text hidden sm:inline">
                                                        {t.downloadPDF}
                                                    </span>
                                                    <span className="sm:hidden">PDF</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* ZONE MESSAGES */}
                        <div className="messages-container" ref={messagesEndRef}>
                            {loadingHistory ? (
                                <div className="loading-container">
                                    <div className="loading-spinner">
                                        <Loader2 className="spinner-icon"/>
                                        <span className="loading-text">{t.loading}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="messages-list">
                                    {messages.map((msg, i) => {
                                        const isLastMessage = i === messages.length - 1;
                                        const isAssistant = msg.role === "assistant";
                                        const shouldAvatarAlignWithLastLine = isLastMessage && isAssistant && !thinking;

                                        return (
                                            <div
                                                key={i}
                                                className={`message-wrapper ${msg.role === "user" ? "user-message-wrapper" : "assistant-message-wrapper"}`}
                                            >
                                                <div
                                                    className={`message-content ${msg.role === "user" ? "user-message" : "assistant-message"} ${shouldAvatarAlignWithLastLine ? 'items-baseline' : ''}`}>
                                                    {/* Avatar */}
                                                    <div
                                                        className={`message-avatar ${msg.role === "user" ? "user-message-avatar" : ""} hidden sm:flex`}>
                                                        {msg.role === "user" ? (
                                                            profileImage ? (
                                                                <img
                                                                    src={profileImage}
                                                                    alt="Profile"
                                                                    className="avatar-image-in-message"
                                                                />
                                                            ) : (
                                                                <div
                                                                    className="avatar-initials-in-message user-avatar-initials">
                                                                    {getInitialsFromName()}
                                                                </div>
                                                            )
                                                        ) : (
                                                            <InsightAvatar/>
                                                        )}
                                                    </div>

                                                    {/* Message */}
                                                    <div className="message-bubble-container">
                                                        {msg.role === "user" ? (
                                                            <div className="user-message-bubble">
                                                                {msg.content && (
                                                                    <div className="user-message-content">
                                                                        <p className="user-text">{msg.content}</p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div className="assistant-message-bubble">
                                                                <div className="assistant-content markdown-content">
                                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                                        {msg.content}
                                                                    </ReactMarkdown>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* INPUT - RESPONSIVE */}
                        <div className="message-input-container">
                            <div className="input-content">
                                <div className="input-left-section">
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={handleInputChange}
                                        onKeyPress={handleKeyPress}
                                        placeholder={t.inputPlaceholder}
                                        className="message-textarea"
                                        rows={1}
                                        style={{minHeight: "44px", maxHeight: "120px"}}
                                    />
                                </div>

                                <button
                                    onClick={sendMessage}
                                    disabled={thinking || !input.trim()}
                                    className="send-button"
                                    title="Envoyer le message"
                                >
                                    {thinking ? (
                                        <Loader2 className="send-icon loading"/>
                                    ) : (
                                        <Send className="send-icon"/>
                                    )}
                                </button>
                            </div>

                            <div className="input-hint"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InsightAgentInterface;