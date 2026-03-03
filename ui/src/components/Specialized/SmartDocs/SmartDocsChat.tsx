import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    FiCheckCircle,
    FiFileText,
    FiLoader,
    FiPaperclip,
    FiPlus,
    FiSend,
    FiTrash2,
    FiX,
} from "react-icons/fi";
import {
    askQuestion,
    type Conversation,
    deleteConversation,
    getStoredConversations,
    type Message,
    saveConversations,
    uploadDocument,
} from "../../../api/smartdocs";
import { History, Plus, Search, Trash2, X, ChevronDown, ChevronRight } from "lucide-react";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import "./SmartDocsChat.css";

// Icônes personnalisées pour les quick actions
const QuickActionIcon1 = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g clipPath="url(#clip0_544_12358)">
            <path d="M14 3V7C14 7.26522 14.1054 7.51957 14.2929 7.70711C14.4804 7.89464 14.7348 8 15 8H19" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M17 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V5C5 4.46957 5.21071 3.96086 5.58579 3.58579C5.96086 3.21071 6.46957 3 7 3H14L19 8V19C19 19.5304 18.7893 20.0391 18.4142 20.4142C18.0391 20.7893 17.5304 21 17 21Z" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M12 11V17" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M9 14H15" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_544_12358">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const QuickActionIcon2 = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g clipPath="url(#clip0_544_12366)">
            <path d="M3 19C6.333 17 8 15 8 13C8 10 7 10 6 10C5 10 3.968 11.085 4 13C4.034 15.048 5.658 15.877 6.5 17C8 19 9 19.5 10 18C10.667 17 11.167 16.167 11.5 15.5C12.5 17.833 13.833 19 15.5 19H18" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M20 17V5C20 3.879 19.121 3 18 3C16.879 3 16 3.879 16 5V17L18 19L20 17Z" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M16 7H20" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_544_12366">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const QuickActionIcon3 = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g clipPath="url(#clip0_544_12373)">
            <path d="M4 5C4 4.73478 4.10536 4.48043 4.29289 4.29289C4.48043 4.10536 4.73478 4 5 4H19C19.2652 4 19.5196 4.10536 19.7071 4.29289C19.8946 4.48043 20 4.73478 20 5V7C20 7.26522 19.8946 7.51957 19.7071 7.70711C19.5196 7.89464 19.2652 8 19 8H5C4.73478 8 4.48043 7.89464 4.29289 7.70711C4.10536 7.51957 4 7.26522 4 7V5Z" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M4 13C4 12.7348 4.10536 12.4804 4.29289 12.2929C4.48043 12.1054 4.73478 12 5 12H9C9.26522 12 9.51957 12.1054 9.70711 12.2929C9.89464 12.4804 10 12.7348 10 13V19C10 19.2652 9.89464 19.5196 9.70711 19.7071C9.51957 19.8946 9.26522 20 9 20H5C4.73478 20 4.48043 19.8946 4.29289 19.7071C4.10536 19.5196 4 19.2652 4 19V13Z" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M14 12H20" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M14 16H20" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M14 20H20" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_544_12373">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

const QuickActionIcon4 = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g clipPath="url(#clip0_544_12382)">
            <path d="M5 13C5 12.4696 5.21071 11.9609 5.58579 11.5858C5.96086 11.2107 6.46957 11 7 11H17C17.5304 11 18.0391 11.2107 18.4142 11.5858C18.7893 11.9609 19 12.4696 19 13V19C19 19.5304 18.7893 20.0391 18.4142 20.4142C18.0391 20.7893 17.5304 21 17 21H7C6.46957 21 5.96086 20.7893 5.58579 20.4142C5.21071 20.0391 5 19.5304 5 19V13Z" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M11 16C11 16.2652 11.1054 16.5196 11.2929 16.7071C11.4804 16.8946 11.7348 17 12 17C12.2652 17 12.5196 16.8946 12.7071 16.7071C12.8946 16.5196 13 16.2652 13 16C13 15.7348 12.8946 15.4804 12.7071 15.2929C12.5196 15.1054 12.2652 15 12 15C11.7348 15 11.4804 15.1054 11.2929 15.2929C11.1054 15.4804 11 15.7348 11 16Z" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M8 11V7C8 5.93913 8.42143 4.92172 9.17157 4.17157C9.92172 3.42143 10.9391 3 12 3C13.0609 3 14.0783 3.42143 14.8284 4.17157C15.5786 4.92172 16 5.93913 16 7V11" stroke="#8881F8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <defs>
            <clipPath id="clip0_544_12382">
                <rect width="24" height="24" fill="white"/>
            </clipPath>
        </defs>
    </svg>
);

interface T {
    welcomeMessage: string;
    pdfOnlyError: string;
    uploadSuccess: string;
    uploadError: string;
    serverError: string;
    newConversation: string;
    pendingDocument: string;
    deleteConfirm: string;
    noMessages: string;
    noConversations: string;
    responseInProgress: string;
    askQuestion: string;
    sendPdfPrompt: string;
    messageCount: (count: number) => string;
    history: string;
    search: string;
    today: string;
    yesterday: string;
    thisWeek: string;
    lastWeek: string;
    thisMonth: string;
    lastMonth: string;
    older: string;
    noTitle: string;
    noItems: string;
    noItemsSub: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    quickOneLabel: string;
    quickOnePrompt: string;
    quickTwoLabel: string;
    quickTwoPrompt: string;
    quickThreeLabel: string;
    quickThreePrompt: string;
    quickFourLabel: string;
    quickFourPrompt: string;
}

const translations: Record<string, T> = {
    Français: {
        welcomeMessage: "Bonjour ! Je suis **Smart Docs**.\n\nEnvoyez-moi un document PDF pour commencer.",
        pdfOnlyError: "PDF uniquement • max 10 Mo",
        uploadSuccess: "Document analysé avec succès !\n\nJe peux maintenant répondre à toutes vos questions.",
        uploadError: "Erreur lors du traitement du document. Veuillez réessayer.",
        serverError: "Erreur de réponse du serveur.",
        newConversation: "Nouvelle conversation",
        pendingDocument: "En attente d'un document...",
        deleteConfirm: "Voulez-vous vraiment supprimer cette conversation ?",
        noMessages: "Aucun message",
        noConversations: "Aucune conversation",
        responseInProgress: "Réponse en cours...",
        askQuestion: "Posez votre question...",
        sendPdfPrompt: "Envoyez un PDF pour commencer...",
        messageCount: (count: number) =>
            count === 0 ? "Aucun message" : `${count} message${count > 1 ? "s" : ""}`,
        history: "Historique",
        search: "Rechercher une conversation...",
        today: "Aujourd'hui",
        yesterday: "Hier",
        thisWeek: "Cette semaine",
        lastWeek: "Semaine dernière",
        thisMonth: "Ce mois-ci",
        lastMonth: "Mois dernier",
        older: "Plus ancien",
        noTitle: "Conversation sans titre",
        noItems: "Aucune conversation trouvée !",
        noItemsSub: "Démarrez votre première conversation<br />en cliquant sur Nouvelle conversation.",
        welcomeTitle: "Bienvenue dans Smart Docs — Votre Assistant Document Intelligent !",
        welcomeSubtitle: "Comment puis-je vous aider aujourd'hui ?",
        quickOneLabel: "Analyser un PDF",
        quickOnePrompt: "Je veux analyser un document PDF et poser des questions dessus.",
        quickTwoLabel: "Résumé de document",
        quickTwoPrompt: "Fais-moi un résumé du dernier document que j'ai uploadé.",
        quickThreeLabel: "Extraction de données",
        quickThreePrompt: "Extrais les données clés de mon document PDF.",
        quickFourLabel: "Comparaison",
        quickFourPrompt: "Compare ce document avec un précédent.",
    },
    English: {
        welcomeMessage: "Hello! I'm **Smart Docs**.\n\nSend me a PDF document to get started.",
        pdfOnlyError: "PDF only • max 10 MB",
        uploadSuccess: "Document analyzed successfully!\n\nI can now answer all your questions.",
        uploadError: "Error processing the document. Please try again.",
        serverError: "Server response error.",
        newConversation: "New conversation",
        pendingDocument: "Waiting for a document...",
        deleteConfirm: "Do you really want to delete this conversation?",
        noMessages: "No messages",
        noConversations: "No conversations",
        responseInProgress: "Response in progress...",
        askQuestion: "Ask your question...",
        sendPdfPrompt: "Send a PDF to get started...",
        messageCount: (count: number) =>
            count === 0 ? "No messages" : `${count} message${count > 1 ? "s" : ""}`,
        history: "History",
        search: "Search conversations...",
        today: "Today",
        yesterday: "Yesterday",
        thisWeek: "This week",
        lastWeek: "Last week",
        thisMonth: "This month",
        lastMonth: "Last month",
        older: "Older",
        noTitle: "Untitled conversation",
        noItems: "No conversations found!",
        noItemsSub: "Start your first conversation<br />by clicking New conversation.",
        welcomeTitle: "Welcome to Smart Docs — Your Intelligent Document Assistant!",
        welcomeSubtitle: "How can I help you today?",
        quickOneLabel: "Analyze a PDF",
        quickOnePrompt: "I want to analyze a PDF document and ask questions about it.",
        quickTwoLabel: "Document Summary",
        quickTwoPrompt: "Give me a summary of my last uploaded document.",
        quickThreeLabel: "Data Extraction",
        quickThreePrompt: "Extract key data from my PDF document.",
        quickFourLabel: "Comparison",
        quickFourPrompt: "Compare this document with a previous one.",
    },
    Espagnol: {} as T,
    Deutsch: {} as T,
};

translations.Espagnol = translations.English;
translations.Deutsch = translations.English;

const SmartDocsAvatar = ({ large = false }: { large?: boolean }) => (
    <div className={`smartdocs-agent-avatar ${large ? "smartdocs-avatar-large" : ""}`}>
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g clipPath="url(#clip0_544_12174)">
                <path d="M18.666 4V9.33333C18.666 9.68695 18.8065 10.0261 19.0565 10.2761C19.3066 10.5262 19.6457 10.6667 19.9993 10.6667H25.3327" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M6.66602 10.6667V6.66667C6.66602 5.95942 6.94697 5.28115 7.44706 4.78105C7.94716 4.28095 8.62544 4 9.33268 4H18.666L25.3327 10.6667V25.3333C25.3327 26.0406 25.0517 26.7189 24.5516 27.219C24.0515 27.719 23.3733 28 22.666 28H15.9993" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M4 18.668C4 19.7288 4.42143 20.7463 5.17157 21.4964C5.92172 22.2465 6.93913 22.668 8 22.668C9.06087 22.668 10.0783 22.2465 10.8284 21.4964C11.5786 20.7463 12 19.7288 12 18.668C12 17.6071 11.5786 16.5897 10.8284 15.8395C10.0783 15.0894 9.06087 14.668 8 14.668C6.93913 14.668 5.92172 15.0894 5.17157 15.8395C4.42143 16.5897 4 17.6071 4 18.668Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M6 22.668L4 29.3346L8 27.3346L12 29.3346L10 22.668" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </g>
            <defs>
                <clipPath id="clip0_544_12174">
                    <rect width="32" height="32" fill="white"/>
                </clipPath>
            </defs>
        </svg>
    </div>
);

const groupByDate = (conversations: Conversation[], t: T) => {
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

    const groups: Record<string, Conversation[]> = {
        [t.today]: [],
        [t.yesterday]: [],
        [t.thisWeek]: [],
        [t.lastWeek]: [],
        [t.thisMonth]: [],
        [t.lastMonth]: [],
        [t.older]: [],
    };

    conversations.forEach((conv) => {
        const convDate = new Date(conv.date);
        const convDay = new Date(convDate.getFullYear(), convDate.getMonth(), convDate.getDate());

        if (convDay.getTime() === today.getTime()) {
            groups[t.today].push(conv);
        } else if (convDay.getTime() === yesterday.getTime()) {
            groups[t.yesterday].push(conv);
        } else if (convDate >= thisWeekStart && convDate < today) {
            groups[t.thisWeek].push(conv);
        } else if (convDate >= lastWeekStart && convDate < thisWeekStart) {
            groups[t.lastWeek].push(conv);
        } else if (convDate >= thisMonthStart && convDate < lastWeekStart) {
            groups[t.thisMonth].push(conv);
        } else if (convDate >= lastMonthStart && convDate < thisMonthStart) {
            groups[t.lastMonth].push(conv);
        } else {
            groups[t.older].push(conv);
        }
    });

    return Object.entries(groups).filter(([_, list]) => list.length > 0);
};

interface PendingFile {
    file: File;
    name: string;
}

const SmartDocsChat: React.FC = () => {
    const { userId } = useKeycloakUser();
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const t = useMemo(() => {
        const lang = currentLanguage === "Français" ? "Français" : currentLanguage;
        return translations[lang] || translations.Français;
    }, [currentLanguage]);

    const [currentConversation, setCurrentConversation] = useState<Conversation | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [uploadSuccess, setUploadSuccess] = useState(false);
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set([t.today]));
    const [searchQuery, setSearchQuery] = useState("");
    const [showWelcome, setShowWelcome] = useState(true);
    const [pendingFile, setPendingFile] = useState<PendingFile | null>(null);
    const [userProfile, setUserProfile] = useState<{ firstName?: string; lastName?: string; profileImage?: string }>({});

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const [conversations, setConversations] = useState<Conversation[]>(getStoredConversations());

    const quickActions = useMemo(
        () => [
            { label: t.quickOneLabel, prompt: t.quickOnePrompt, icon: QuickActionIcon1 },
            { label: t.quickTwoLabel, prompt: t.quickTwoPrompt, icon: QuickActionIcon2 },
            { label: t.quickThreeLabel, prompt: t.quickThreePrompt, icon: QuickActionIcon3 },
            { label: t.quickFourLabel, prompt: t.quickFourPrompt, icon: QuickActionIcon4 },
        ],
        [t]
    );

    const filteredConversations = useMemo(() => {
        if (!searchQuery.trim()) return conversations;
        return conversations.filter((conv) =>
            conv.title.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [conversations, searchQuery]);

    const groupedConversations = useMemo(
        () => groupByDate(filteredConversations, t),
        [filteredConversations, t]
    );

    // Charger le profil utilisateur
    useEffect(() => {
        const loadUserProfile = async () => {
            if (!userId) return;
            try {
                const data = await getUser(userId);
                setUserProfile({
                    firstName: data.first_name,
                    lastName: data.last_name,
                    profileImage: data.profile_image_url
                });
            } catch (err) {
                console.error("Failed to load user profile", err);
            }
        };
        loadUserProfile();
    }, [userId]);

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage((prev) => (prev === lang ? prev : lang));
        };

        window.addEventListener("storage", handleStorageChange);
        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage((prev) => (prev === lang ? prev : lang));
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, []);

    useEffect(() => {
        saveConversations(conversations);
    }, [conversations]);

    // Initialiser showWelcome en fonction des conversations
    useEffect(() => {
        if (conversations.length === 0) {
            setShowWelcome(true);
            setCurrentConversation(null);
            setMessages([]);
        }
    }, [conversations.length]);

    // Mettre à jour showWelcome quand currentConversation change
    useEffect(() => {
        if (currentConversation) {
            if (currentConversation.messages.length > 0) {
                setShowWelcome(false);
            } else {
                setShowWelcome(true);
            }
        }
    }, [currentConversation]);

    // Scroll management
    useEffect(() => {
        if (messagesContainerRef.current && !showWelcome) {
            const { scrollHeight, clientHeight, scrollTop } = messagesContainerRef.current;
            if (scrollTop > scrollHeight - clientHeight - 150) {
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
            }
        }
    }, [messages, isLoading, showWelcome]);

    // Reset expanded groups when language changes
    useEffect(() => {
        setExpandedGroups(new Set([t.today]));
    }, [t.today]);

    const updateConversationMessages = (conversationId: string, newMessages: Message[]) => {
        setConversations((prev) =>
            prev.map((conv) =>
                conv.id === conversationId ? { ...conv, messages: newMessages } : conv
            )
        );

        if (currentConversation?.id === conversationId) {
            setCurrentConversation((prev) => (prev ? { ...prev, messages: newMessages } : null));
        }
    };

    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        // Validation
        if (file.type !== "application/pdf") {
            setError(t.pdfOnlyError);
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            setError(t.pdfOnlyError);
            return;
        }

        // Ajouter le fichier en attente
        setPendingFile({
            file,
            name: file.name
        });
        setError(null);

        // Reset input file
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const removePendingFile = () => {
        setPendingFile(null);
    };

    const sendMessageWithFile = async () => {
        if (!pendingFile && !input.trim()) return;

        setShowWelcome(false);
        setUploading(!!pendingFile);

        // Si on a un fichier en attente, on l'upload d'abord
        if (pendingFile) {
            const file = pendingFile.file;

            const userMessage: Message = {
                role: "user",
                content: `<div class="smartdocs-upload-wrapper"><div class="smartdocs-upload-message"><svg width="30" height="30" viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg"><g clip-path="url(#clip0_544_12438)"><path d="M15 2.5L15.1462 2.50875C15.4253 2.54165 15.6851 2.6676 15.8837 2.86626C16.0824 3.06493 16.2083 3.32473 16.2413 3.60375L16.25 3.75V8.75L16.2563 8.9375C16.301 9.53271 16.5572 10.0923 16.9786 10.515C17.4 10.9378 17.9587 11.1958 18.5538 11.2425L18.75 11.25H23.75L23.8963 11.2587C24.1753 11.2917 24.4351 11.4176 24.6337 11.6163C24.8324 11.8149 24.9583 12.0747 24.9912 12.3538L25 12.5V23.75C25.0001 24.7065 24.6346 25.6269 23.9784 26.3228C23.3222 27.0188 22.4249 27.4376 21.47 27.4938L21.25 27.5H8.75C7.79349 27.5001 6.87311 27.1346 6.17717 26.4784C5.48124 25.8222 5.06237 24.9249 5.00625 23.97L5 23.75V6.25C4.99995 5.29349 5.36541 4.37311 6.0216 3.67717C6.6778 2.98124 7.57513 2.56237 8.53 2.50625L8.75 2.5H15Z" fill="#BFBFBF"/><path d="M23.7493 8.75125H18.7493L18.748 3.75L23.7493 8.75125Z" fill="#BFBFBF"/></g><defs><clipPath id="clip0_544_12438"><rect width="30" height="30" fill="white"/></clipPath></defs></svg><span class="smartdocs-upload-filename">${file.name}</span></div></div>`,
            };

            if (currentConversation) {
                const newMessages = [...currentConversation.messages, userMessage];
                updateConversationMessages(currentConversation.id, newMessages);
                setMessages(newMessages);
            } else {
                setMessages([userMessage]);
            }

            try {
                const response = await uploadDocument(file);
                if (!response.session_id) throw new Error();

                const successMessage: Message = {
                    role: "assistant",
                    content: t.uploadSuccess,
                };

                if (currentConversation) {
                    const finalMessages = [...(currentConversation.messages || []), userMessage, successMessage];
                    updateConversationMessages(currentConversation.id, finalMessages);
                    setMessages(finalMessages);

                    if (!currentConversation.sessionId) {
                        setConversations((prev) =>
                            prev.map((conv) =>
                                conv.id === currentConversation.id
                                    ? { ...conv, sessionId: response.session_id }
                                    : conv
                            )
                        );
                        setCurrentConversation((prev) =>
                            prev ? { ...prev, sessionId: response.session_id } : null
                        );
                    }
                } else {
                    const newConv: Conversation = {
                        id: Date.now().toString(),
                        sessionId: response.session_id,
                        title: file.name.replace(".pdf", "").replace(/_/g, " "),
                        date: new Date().toLocaleDateString("fr-FR", { month: "short", day: "numeric" }),
                        preview: file.name,
                        messages: [userMessage, successMessage],
                    };

                    setConversations((prev) => [newConv, ...prev]);
                    setCurrentConversation(newConv);
                    setMessages([userMessage, successMessage]);
                }

                setUploadSuccess(true);
                setPendingFile(null);
            } catch {
                const errorMessage: Message = {
                    role: "assistant",
                    content: t.uploadError,
                };

                if (currentConversation) {
                    const errorMessages = [...(currentConversation.messages || []), userMessage, errorMessage];
                    updateConversationMessages(currentConversation.id, errorMessages);
                    setMessages(errorMessages);
                } else {
                    setMessages([userMessage, errorMessage]);
                }
            } finally {
                setUploading(false);
            }
        }

        // Si on a du texte à envoyer et une session active
        if (input.trim() && currentConversation?.sessionId && !uploading) {
            const userMsg: Message = {
                role: "user",
                content: input,
            };

            const updatedMessages = [...messages, userMsg];
            updateConversationMessages(currentConversation.id, updatedMessages);
            setMessages(updatedMessages);
            setInput("");
            setIsLoading(true);

            // Ajouter un message assistant vide pour le loader
            const loadingMsg: Message = {
                role: "assistant",
                content: "", // Message vide pour afficher le loader
            };

            setMessages(prev => [...prev, loadingMsg]);

            if (textareaRef.current) {
                textareaRef.current.style.height = "auto";
            }

            try {
                const res = await askQuestion(currentConversation.sessionId, input);

                // Remplacer le message de chargement par la vraie réponse
                setMessages(prev => {
                    const newMessages = [...prev];
                    // Remplacer le dernier message (loader) par la vraie réponse
                    newMessages[newMessages.length - 1] = {
                        role: "assistant",
                        content: res.result,
                    };
                    return newMessages;
                });

                // Mettre à jour la conversation
                const finalMessages = [...updatedMessages, {
                    role: "assistant",
                    content: res.result,
                }];
                updateConversationMessages(currentConversation.id, finalMessages);

            } catch {
                // Remplacer le loader par un message d'erreur
                setMessages(prev => {
                    const newMessages = [...prev];
                    newMessages[newMessages.length - 1] = {
                        role: "assistant",
                        content: t.serverError,
                    };
                    return newMessages;
                });

                const errorMessages = [...updatedMessages, {
                    role: "assistant",
                    content: t.serverError,
                }];
                updateConversationMessages(currentConversation.id, errorMessages);

            } finally {
                setIsLoading(false);
            }
        }
    };

    const startNewConversation = () => {
        const newConv: Conversation = {
            id: Date.now().toString(),
            sessionId: "",
            title: t.newConversation,
            date: new Date().toLocaleDateString("fr-FR", { month: "short", day: "numeric" }),
            preview: t.pendingDocument,
            messages: [],
        };

        setConversations((prev) => [newConv, ...prev]);
        setCurrentConversation(newConv);
        setMessages([]);
        setShowWelcome(true);
        setSidebarOpen(false);
        setError(null);
        setUploadSuccess(false);
        setPendingFile(null);
    };

    const loadConversation = (conv: Conversation) => {
        setCurrentConversation(conv);
        setMessages(conv.messages);
        setShowWelcome(false);
        setSidebarOpen(false);
        setUploadSuccess(!!conv.sessionId);
        setPendingFile(null);
    };

    const handleDeleteConversation = (convId: string, e: React.MouseEvent) => {
        e.stopPropagation();

        if (window.confirm(t.deleteConfirm)) {
            const updatedConversations = deleteConversation(convId);
            setConversations(updatedConversations);

            if (currentConversation?.id === convId) {
                if (updatedConversations.length > 0) {
                    loadConversation(updatedConversations[0]);
                } else {
                    startNewConversation();
                }
            }
        }
    };

    const quickActionClick = (prompt: string) => {
        setInput(prompt);
        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                textareaRef.current.selectionStart = prompt.length;
                textareaRef.current.selectionEnd = prompt.length;
            }
        }, 40);
    };

    const isChatActive = currentConversation?.sessionId && uploadSuccess;

    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
            textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
        }
    }, [input]);

    const getInitials = () => {
        const first = userProfile.firstName?.charAt(0) || '';
        const last = userProfile.lastName?.charAt(0) || '';
        return (first + last).toUpperCase() || 'U';
    };

    return (
        <div className="smartdocs-root-frame">
            {error && (
                <div className="smartdocs-toast smartdocs-toast-error">
                    <span className="smartdocs-toast-text">{error}</span>
                    <button onClick={() => setError(null)} className="smartdocs-toast-close">
                        <X size={18} />
                    </button>
                </div>
            )}

            <div className="smartdocs-dialog-orbit">
                {sidebarOpen && (
                    <div
                        className="smartdocs-drawer-dim smartdocs-state-open"
                        onClick={() => setSidebarOpen(false)}
                        aria-hidden={!sidebarOpen}
                    />
                )}

                <aside
                    className={`smartdocs-drawer-panel ${sidebarOpen ? "smartdocs-state-open" : ""}`}
                    role="dialog"
                    aria-modal="true"
                    aria-hidden={!sidebarOpen}
                >
                    <div className="smartdocs-drawer-panel-header">
                        <h2 className="smartdocs-drawer-panel-title">{t.history}</h2>
                        <button
                            type="button"
                            className="smartdocs-drawer-panel-close"
                            onClick={() => setSidebarOpen(false)}
                            aria-label="Close"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <div className="smartdocs-drawer-panel-body">
                        <div className="smartdocs-history-searchbar">
                            <Search size={16} className="smartdocs-history-searchbar-icon" />
                            <input
                                type="text"
                                placeholder={t.search}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="smartdocs-history-searchbar-input"
                            />
                        </div>

                        <button
                            type="button"
                            className="smartdocs-history-createbtn"
                            onClick={startNewConversation}
                        >
                            <Plus size={18} />
                            <span>{t.newConversation}</span>
                        </button>

                        <div className="smartdocs-history-list">
                            {filteredConversations.length === 0 ? (
                                <div className="smartdocs-history-empty">
                                    <div className="smartdocs-history-emptytitle">{t.noItems}</div>
                                    <div
                                        className="smartdocs-history-emptysub"
                                        dangerouslySetInnerHTML={{ __html: t.noItemsSub }}
                                    />
                                </div>
                            ) : (
                                groupedConversations.map(([groupName, groupConversations]) => {
                                    const isExpanded = expandedGroups.has(groupName);

                                    return (
                                        <div key={groupName} className="smartdocs-history-cluster">
                                            <button
                                                type="button"
                                                className="smartdocs-history-clusterhead"
                                                onClick={() =>
                                                    setExpandedGroups((prev) => {
                                                        const n = new Set(prev);
                                                        n.has(groupName) ? n.delete(groupName) : n.add(groupName);
                                                        return n;
                                                    })
                                                }
                                            >
                                                <span className="smartdocs-history-clustertitle">{groupName}</span>
                                                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                            </button>

                                            {isExpanded && (
                                                <div className="smartdocs-history-itemstack">
                                                    {groupConversations.map((conv) => (
                                                        <div
                                                            key={conv.id}
                                                            className={`smartdocs-history-entry ${
                                                                currentConversation?.id === conv.id ? "smartdocs-state-active" : ""
                                                            }`}
                                                            onClick={() => loadConversation(conv)}
                                                            role="button"
                                                            tabIndex={0}
                                                        >
                                                            <span className="smartdocs-history-entry-title">
                                                                {conv.title || t.noTitle}
                                                            </span>

                                                            <button
                                                                type="button"
                                                                className="smartdocs-history-entry-trash"
                                                                onClick={(e) => handleDeleteConversation(conv.id, e)}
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

                <div className="smartdocs-shell-hub">
                    <div className="smartdocs-main-pane">
                        <div className="smartdocs-topbar">
                            <div className="smartdocs-topbar-grid">
                                <div className="smartdocs-topbar-left">
                                    <div className="smartdocs-brand-title">Smart Docs</div>
                                </div>

                                <div className="smartdocs-session-title">
                                    {currentConversation?.title || t.newConversation}
                                </div>

                                <div className="smartdocs-topbar-actions">
                                    <button
                                        className="smartdocs-topbar-iconbtn"
                                        onClick={startNewConversation}
                                        title={t.newConversation}
                                        type="button"
                                    >
                                        <Plus size={22} color="#595959" />
                                    </button>

                                    <button
                                        className="smartdocs-topbar-iconbtn"
                                        onClick={() => setSidebarOpen((v) => !v)}
                                        title={t.history}
                                        type="button"
                                    >
                                        <History size={22} color="#595959" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div ref={messagesContainerRef} className="smartdocs-scroll-region">
                            {showWelcome ? (
                                <div className="smartdocs-welcome-canvas">
                                    <div className="smartdocs-welcome-aura" />
                                    <div className="smartdocs-welcome-emblem">
                                        <SmartDocsAvatar large />
                                    </div>

                                    <h2 className="smartdocs-welcome-headline">{t.welcomeTitle}</h2>
                                    <p className="smartdocs-welcome-subline">{t.welcomeSubtitle}</p>

                                    <div className="smartdocs-welcome-chiprow">
                                        {quickActions.map((action, index) => {
                                            const Icon = action.icon;
                                            return (
                                                <button
                                                    key={index}
                                                    className="smartdocs-welcome-chip"
                                                    onClick={() => quickActionClick(action.prompt)}
                                                    type="button"
                                                >
                                                    <Icon />
                                                    <span className="smartdocs-welcome-chiptext">{action.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="smartdocs-thread-stack">
                                    {messages.map((msg, i) => {
                                        const last = i === messages.length - 1;

                                        return (
                                            <div
                                                key={`${msg.role}-${i}`}
                                                className={`smartdocs-message-lane ${
                                                    msg.role === "user"
                                                        ? "smartdocs-message-lane-user"
                                                        : "smartdocs-message-lane-agent"
                                                }`}
                                            >
                                                <div
                                                    className={`smartdocs-message-payload ${
                                                        msg.role === "user" ? "smartdocs-message-payload-user" : ""
                                                    }`}
                                                >
                                                    <div
                                                        className={`smartdocs-avatar-shell ${
                                                            msg.role === "user" ? "smartdocs-avatar-shell-user" : ""
                                                        }`}
                                                    >
                                                        {msg.role === "user" ? (
                                                            userProfile.profileImage ? (
                                                                <img src={userProfile.profileImage} alt="Profile" className="smartdocs-avatar-image" />
                                                            ) : (
                                                                <div className="smartdocs-avatar-initials smartdocs-avatar-initials-user">
                                                                    {getInitials()}
                                                                </div>
                                                            )
                                                        ) : (
                                                            <SmartDocsAvatar />
                                                        )}
                                                    </div>

                                                    <div className="smartdocs-bubble-wrap">
                                                        {msg.role === "user" ? (
                                                            <div className="smartdocs-bubble-user-wrap">
                                                                <div className="smartdocs-bubble-user">
                                                                    <p
                                                                        className="smartdocs-bubble-usertext"
                                                                        dangerouslySetInnerHTML={{ __html: msg.content }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="smartdocs-bubble-agent-wrap">
                                                                <div className="smartdocs-markdown-core smartdocs-markdown-surface">
                                                                    {msg.content === "" && isLoading && last ? (
                                                                        <div className="smartdocs-bot-loader-container">
                                                                            <div className="smartdocs-bot-loader-content">
                                                                                <div className="smartdocs-typing-shell">
                                                                                    <div className="smartdocs-typing-dotrow">
                                                                                        <div className="smartdocs-typing-dot" />
                                                                                        <div className="smartdocs-typing-dot" />
                                                                                        <div className="smartdocs-typing-dot" />
                                                                                    </div>
                                                                                    <span className="smartdocs-bot-loader-text">{t.responseInProgress}</span>
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    ) : (
                                                                        <div
                                                                            dangerouslySetInnerHTML={{
                                                                                __html: msg.content.replace(
                                                                                    /\*\*(.*?)\*\*/g,
                                                                                    '<strong class="font-semibold">$1</strong>'
                                                                                ),
                                                                            }}
                                                                        />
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
                            )}
                            {showWelcome && <div ref={messagesEndRef} />}
                        </div>

                        <div className="smartdocs-input-shell">
                            <div className="smartdocs-input-row">
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    className="smartdocs-hidden-input"
                                    accept=".pdf"
                                    onChange={handleFileSelect}
                                />

                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploading || isLoading}
                                    className="smartdocs-attach-btn"
                                    title="Attacher un PDF"
                                >
                                    {uploading ? (
                                        <FiLoader className="smartdocs-spinner-glyph" size={20} />
                                    ) : (
                                        <FiPaperclip size={20} />
                                    )}
                                </button>

                                <div className="smartdocs-input-fieldwrap">
                                    {pendingFile ? (
                                        <div className="smartdocs-pending-file">
                                            <svg width="30" height="30" viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                <g clipPath="url(#clip0_544_12438)">
                                                    <path d="M15 2.5L15.1462 2.50875C15.4253 2.54165 15.6851 2.6676 15.8837 2.86626C16.0824 3.06493 16.2083 3.32473 16.2413 3.60375L16.25 3.75V8.75L16.2563 8.9375C16.301 9.53271 16.5572 10.0923 16.9786 10.515C17.4 10.9378 17.9587 11.1958 18.5538 11.2425L18.75 11.25H23.75L23.8963 11.2587C24.1753 11.2917 24.4351 11.4176 24.6337 11.6163C24.8324 11.8149 24.9583 12.0747 24.9912 12.3538L25 12.5V23.75C25.0001 24.7065 24.6346 25.6269 23.9784 26.3228C23.3222 27.0188 22.4249 27.4376 21.47 27.4938L21.25 27.5H8.75C7.79349 27.5001 6.87311 27.1346 6.17717 26.4784C5.48124 25.8222 5.06237 24.9249 5.00625 23.97L5 23.75V6.25C4.99995 5.29349 5.36541 4.37311 6.0216 3.67717C6.6778 2.98124 7.57513 2.56237 8.53 2.50625L8.75 2.5H15Z" fill="#BFBFBF"/>
                                                    <path d="M23.7493 8.75125H18.7493L18.748 3.75L23.7493 8.75125Z" fill="#BFBFBF"/>
                                                </g>
                                                <defs>
                                                    <clipPath id="clip0_544_12438">
                                                        <rect width="30" height="30" fill="white"/>
                                                    </clipPath>
                                                </defs>
                                            </svg>
                                            <span className="smartdocs-pending-filename">{pendingFile.name}</span>
                                            <button
                                                className="smartdocs-pending-file-remove"
                                                onClick={removePendingFile}
                                                disabled={uploading || isLoading}
                                            >
                                                <FiX size={18} />
                                            </button>
                                        </div>
                                    ) : (
                                        <textarea
                                            ref={textareaRef}
                                            value={input}
                                            onChange={(e) => setInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" && !e.shiftKey) {
                                                    e.preventDefault();
                                                    if (isChatActive || pendingFile) sendMessageWithFile();
                                                }
                                            }}
                                            placeholder={isChatActive ? t.askQuestion : t.sendPdfPrompt}
                                            className="smartdocs-input-textarea"
                                            rows={1}
                                            disabled={!!pendingFile}
                                        />
                                    )}
                                </div>
                                <button
                                    onClick={sendMessageWithFile}
                                    disabled={(!input.trim() && !pendingFile) || isLoading || uploading || (!isChatActive && !pendingFile)}
                                    className="smartdocs-send-orb"
                                    title="Envoyer"
                                >
                                    {isLoading || uploading ? (
                                        <FiLoader className="smartdocs-send-glyph smartdocs-state-loading" />
                                    ) : (
                                        <svg
                                            className="smartdocs-send-glyph"
                                            xmlns="http://www.w3.org/2000/svg"
                                            viewBox="0 0 64 64"
                                            aria-hidden="true"
                                        >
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

export default SmartDocsChat;