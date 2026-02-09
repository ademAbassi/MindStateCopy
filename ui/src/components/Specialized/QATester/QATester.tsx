import React, {useEffect, useRef, useState} from "react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Cpu,
  Edit,
  Eye,
  EyeOff,
  Folder,
  History,
  Loader2,
  Menu,
  MessageSquare,
  Play,
  Save,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
  X as XIcon,
  Zap,
} from "lucide-react";
import {useKeycloakUser} from "../../../auth/KeycloakProvider";
import {Conversation, Message, qaAgentService, qaAgentServiceV2, TestCase, TestResult,} from "../../../api/qaAgent";

type Tab = "chat" | "testcases" | "selenium" | "history" | "results";

export default function QAAgentInterface() {
    const {userId, isAuthenticated} = useKeycloakUser();

    const [started, setStarted] = useState(true);
    const [activeTab, setActiveTab] = useState<Tab>("chat");
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "assistant",
            content: "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium."
        }
    ]);
    const [input, setInput] = useState("");
    const [isThinking, setIsThinking] = useState(false);
    const [testCases, setTestCases] = useState<TestCase[]>([]);
    const [seleniumCode, setSeleniumCode] = useState("");
    const [testResults, setTestResults] = useState<TestResult[]>([]);
    const [copied, setCopied] = useState(false);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [isEditingCode, setIsEditingCode] = useState(false);
    const [editedCode, setEditedCode] = useState("");
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
    const [expandedResult, setExpandedResult] = useState<number | null>(null);
    const [useV2, setUseV2] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const codeEditorRef = useRef<HTMLTextAreaElement>(null);

    // Détection responsive avec debounce
    useEffect(() => {
        const handleResize = () => {
            setWindowWidth(window.innerWidth);

            // Fermer le menu mobile automatiquement sur desktop
            if (window.innerWidth >= 1024) {
                setIsMobileMenuOpen(false);
                setIsSidebarOpen(true);
            }

            // Sur tablette, gérer l'état de la sidebar
            if (window.innerWidth >= 768 && window.innerWidth < 1024) {
                setIsSidebarOpen(false); // Sidebar fermée par défaut sur tablette
            }

            // Sur mobile, tout fermer
            if (window.innerWidth < 768) {
                setIsSidebarOpen(false);
            }
        };

        handleResize();
        window.addEventListener('resize', handleResize);

        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Déterminer le type d'appareil
    const isMobile = windowWidth < 768;
    const isTablet = windowWidth >= 768 && windowWidth < 1024;
    const isDesktop = windowWidth >= 1024;

    const getService = () => {
        return useV2 ? qaAgentServiceV2 : qaAgentService;
    };

    const formatDate = (dateString: string) => {
        try {
            const date = new Date(dateString);
            const now = new Date();
            const diffMs = now.getTime() - date.getTime();
            const diffMins = Math.floor(diffMs / 60000);
            const diffHours = Math.floor(diffMs / 3600000);
            const diffDays = Math.floor(diffMs / (3600000 * 24));

            if (diffMins < 1) return "À l'instant";
            if (diffMins < 60) return `Il y a ${diffMins} min`;
            if (diffHours < 24) return `Il y a ${diffHours} h`;
            if (diffDays === 1) return "Hier";
            if (diffDays < 7) return `Il y a ${diffDays} j`;
            return date.toLocaleDateString("fr-FR", {day: "numeric", month: "short"});
        } catch {
            return dateString;
        }
    };

    const loadConversations = async () => {
        if (!userId) return;

        setIsLoadingHistory(true);
        try {
            const service = getService();
            const response = await service.getConversations(userId);
            setConversations(response.conversations);
        } catch (error) {
            console.error("Error loading conversations:", error);
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const loadConversation = async (conversation: Conversation) => {
        if (!userId) return;

        try {
            const service = getService();
            const history = await service.getMessages(conversation.id, userId);

            setConversationId(conversation.id);
            setMessages(history.messages.length > 0 ? history.messages : [{
                role: "assistant",
                content: getWelcomeMessage(useV2),
            }]);
            setSelectedConversation(conversation);
            setActiveTab("chat");
            setTestCases([]);
            setSeleniumCode("");
            setEditedCode("");
            setTestResults([]);
            setIsEditingCode(false);
            setStarted(true);

            if (isMobile || isTablet) {
                setIsSidebarOpen(false);
            }

            setIsMobileMenuOpen(false);
            scrollToBottom();
        } catch (error) {
            console.error("Error loading conversation:", error);
            setError("Erreur lors du chargement de la conversation");
        }
    };

    const getWelcomeMessage = (isV2: boolean): string => {
        if (isV2) {
            return "Salut ! Je suis l'assistant QA v2 avec MCP. Envoie-moi une URL ou décris une fonctionnalité → je génère les tests et exécute directement dans le navigateur.";
        }
        return "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.";
    };

    const deleteConversation = async (convId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!userId) return;

        if (window.confirm("Supprimer cette conversation ? Cette action est irréversible.")) {
            try {
                const service = getService();
                await service.deleteConversation(convId, userId);
                await loadConversations();

                if (convId === conversationId) {
                    setConversationId(null);
                    setMessages([]);
                    setStarted(true);
                }
            } catch (error) {
                console.error("Error deleting conversation:", error);
                setError("Erreur lors de la suppression");
            }
        }
    };

    const startNewChat = async () => {
        if (!userId || !input.trim()) return;

        setIsThinking(true);
        setError(null);
        const userMsg = input.trim();
        setInput("");

        try {
            const service = getService();

            setMessages([
                {role: "assistant", content: getWelcomeMessage(useV2)},
                {role: "user", content: userMsg}
            ]);
            setStarted(true);

            const res = await service.startChat(userId, userMsg);

            setConversationId(res.conversation_id);
            setMessages(prev => [...prev, {role: "assistant", content: res.response}]);

            if (res.test_cases && res.test_cases.length > 0) {
                setTestCases(res.test_cases.map(tc => ({...tc, checked: false})));
            }
            if (res.selenium_code) {
                setSeleniumCode(res.selenium_code);
                setEditedCode(res.selenium_code);
            }
            if (res.test_results && res.test_results.length > 0) {
                setTestResults(res.test_results);
                setActiveTab("results");
            }

            await loadConversations();
            setTimeout(() => inputRef.current?.focus(), 100);
            scrollToBottom();

        } catch (err: any) {
            console.error("Start chat error:", err);
            setError(`Erreur: ${err.message || 'Vérifiez la connexion au serveur'}`);
            setMessages(prev => [...prev, {
                role: "assistant",
                content: "Désolé, une erreur s'est produite. Vérifiez que le serveur backend est démarré."
            }]);
        } finally {
            setIsThinking(false);
        }
    };

    const sendMessage = async () => {
        if (!input.trim() || isThinking || !userId) return;

        if (!conversationId) {
            await startNewChat();
            return;
        }

        const userMsg = input.trim();
        setInput("");
        setMessages(prev => [...prev, {role: "user", content: userMsg}]);
        setIsThinking(true);
        setError(null);

        try {
            const service = getService();
            const res = await service.continueChat(conversationId, userId, userMsg);

            setMessages(prev => [...prev, {role: "assistant", content: res.response}]);

            if (res.test_cases && res.test_cases.length > 0) {
                setTestCases(res.test_cases.map(tc => ({...tc, checked: false})));
            }
            if (res.selenium_code) {
                setSeleniumCode(res.selenium_code);
                setEditedCode(res.selenium_code);
            }
            if (res.test_results && res.test_results.length > 0) {
                setTestResults(res.test_results);
                setActiveTab("results");
            }

            await loadConversations();
        } catch (err: any) {
            console.error("Continue chat error:", err);
            setError(`Erreur: ${err.message || 'Vérifiez la connexion au serveur'}`);
            setMessages(prev => [...prev, {
                role: "assistant",
                content: "Désolé, une erreur s'est produite."
            }]);
        } finally {
            setIsThinking(false);
            inputRef.current?.focus();
            scrollToBottom();
        }
    };

    const scrollToBottom = () => {
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
        }, 100);
    };

    const toggleTestCase = (index: number) => {
        setTestCases(prev =>
            prev.map((tc, i) => (i === index ? {...tc, checked: !tc.checked} : tc))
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
        setTimeout(() => {
            codeEditorRef.current?.focus();
            codeEditorRef.current?.select();
        }, 100);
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

        setIsThinking(true);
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
            await loadConversations();
            scrollToBottom();
        } catch (error) {
            console.error("Rerun error:", error);
            setMessages(prev => [...prev, {
                role: "assistant",
                content: "Erreur lors de l'exécution du code modifié."
            }]);
        } finally {
            setIsThinking(false);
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

            return {...result, normalizedStatus};
        });

        const successCount = normalizedResults.filter(r => r.normalizedStatus === 'success').length;
        const failureCount = normalizedResults.filter(r => r.normalizedStatus === 'failure').length;
        const errorCount = normalizedResults.filter(r => r.normalizedStatus === 'error').length;
        const totalCount = testResults.length;
        const successRate = totalCount > 0 ? (successCount / totalCount) * 100 : 0;

        return {successCount, failureCount, errorCount, totalCount, successRate};
    };

    const switchVersion = async (newUseV2: boolean) => {
        if (newUseV2 === useV2) return;

        if (conversationId && messages.length > 1) {
            if (!window.confirm("Changer de version créera une nouvelle session. Voulez-vous continuer ?")) {
                return;
            }
        }

        setUseV2(newUseV2);
        setConversationId(null);
        setMessages([{role: "assistant", content: getWelcomeMessage(newUseV2)}]);
        setTestCases([]);
        setSeleniumCode("");
        setTestResults([]);
        await loadConversations();
    };

    const startNewSession = () => {
        setConversationId(null);
        setMessages([{role: "assistant", content: getWelcomeMessage(useV2)}]);
        setTestCases([]);
        setSeleniumCode("");
        setEditedCode("");
        setTestResults([]);
        setSelectedConversation(null);

        if (isMobile || isTablet) {
            setIsSidebarOpen(false);
        }

        setTimeout(() => inputRef.current?.focus(), 100);
    };

    useEffect(() => {
        if (userId && isAuthenticated) {
            loadConversations();
        }
    }, [userId, isAuthenticated, useV2]);

    // Auth check
    if (!isAuthenticated) {
        return (
            <div
                className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 flex items-center justify-center p-4">
                <div className="text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto mb-4"/>
                    <p className="text-gray-600">Authentification requise...</p>
                </div>
            </div>
        );
    }

    const stats = getResultsStats();

    return (
        <div className="min-h-screen p-0 sm:p-2 md:p-4 lg:p-6">
            <div className="w-full h-screen max-h-screen mx-auto">
                <div
                    className="bg-white rounded-none sm:rounded-xl md:rounded-2xl shadow-lg md:shadow-xl overflow-hidden flex flex-col h-full border border-gray-200">
                    {/* Header - Toujours visible */}
                    <div
                        className="border-b border-gray-200 bg-gradient-to-r from-indigo-50 to-white px-3 sm:px-4 md:px-6 py-2 sm:py-3 md:py-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 sm:gap-3 md:gap-4 flex-1 min-w-0">
                                {/* Bouton menu mobile/tablette */}
                                {(isMobile || isTablet) && (
                                    <button
                                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                                        className="p-1.5 sm:p-2 rounded-lg hover:bg-gray-200 transition flex-shrink-0"
                                        aria-label="Menu"
                                    >
                                        <Menu className="w-5 h-5 sm:w-6 sm:h-6"/>
                                    </button>
                                )}

                                {/* Logo/Titre */}
                                <div className="flex flex-col min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <h1 className="text-base sm:text-lg md:text-xl font-bold text-gray-900 truncate">
                                            QA Automation
                                        </h1>
                                        <span
                                            className={`px-1.5 sm:px-2 py-0.5 rounded text-xs sm:text-sm ${useV2 ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
                      v{useV2 ? '2' : '1'}
                    </span>
                                    </div>
                                    <p className="text-gray-600 text-xs truncate">
                                        {selectedConversation
                                            ? `Conversation: ${selectedConversation.title}`
                                            : "Nouvelle conversation"}
                                    </p>
                                </div>
                            </div>

                            {/* Actions Header */}
                            <div className="flex items-center gap-1 sm:gap-2 md:gap-4 flex-shrink-0">
                                {/* Version switcher - visible sur desktop et tablette */}
                                {(isTablet || isDesktop) && (
                                    <button
                                        onClick={() => switchVersion(!useV2)}
                                        className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg flex items-center gap-1 sm:gap-2 text-xs sm:text-sm font-medium transition ${useV2
                                            ? 'bg-green-100 text-green-800 border border-green-200 hover:bg-green-200'
                                            : 'bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-200'
                                        }`}
                                    >
                                        {useV2 ? (
                                            <>
                                                <Sparkles className="w-3 h-3 sm:w-4 sm:h-4"/>
                                                <span className="hidden sm:inline">Version 2</span>
                                            </>
                                        ) : (
                                            <>
                                                <Cpu className="w-3 h-3 sm:w-4 sm:h-4"/>
                                                <span className="hidden sm:inline">Version 1</span>
                                            </>
                                        )}
                                    </button>
                                )}

                                {/* Bouton Nouvelle conversation */}
                                <button
                                    onClick={startNewSession}
                                    className="px-2 sm:px-3 md:px-4 py-1.5 sm:py-2 bg-indigo-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-indigo-700 transition shadow-sm flex items-center gap-1 sm:gap-2"
                                >
                                    <Zap className="w-3 h-3 sm:w-4 sm:h-4"/>
                                    <span className="hidden sm:inline">Nouvelle</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Main Layout - Sidebar + Content */}
                    <div className="flex flex-1 overflow-hidden">
                        {/* Sidebar avec historique - Responsive */}
                        {(isSidebarOpen || isDesktop) && (
                            <div className={`
                ${isMobile ? 'absolute inset-0 z-50 bg-white w-full' : ''}
                ${isTablet ? 'absolute inset-y-0 left-0 z-50 bg-white w-64 md:w-72 shadow-xl' : ''}
                ${isDesktop ? 'w-64 lg:w-72 border-r border-gray-200 flex-shrink-0' : ''}
                flex flex-col
              `}>
                                {/* Header Sidebar */}
                                <div className="border-b border-gray-200 p-3 sm:p-4">
                                    <div className="flex items-center justify-between">
                                        <h2 className="text-sm sm:text-base font-semibold text-gray-900 flex items-center gap-2">
                                            <History className="w-4 h-4 sm:w-5 sm:h-5"/>
                                            Historique
                                        </h2>
                                        <div className="flex items-center gap-2">
                                            {(isMobile || isTablet) && (
                                                <button
                                                    onClick={() => setIsSidebarOpen(false)}
                                                    className="p-1 hover:bg-gray-200 rounded"
                                                    aria-label="Fermer"
                                                >
                                                    <XIcon className="w-4 h-4"/>
                                                </button>
                                            )}
                                            <button
                                                onClick={loadConversations}
                                                className="p-1.5 hover:bg-gray-200 rounded"
                                                aria-label="Actualiser"
                                            >
                                                <Clock className="w-4 h-4"/>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Version switcher mobile */}
                                    {isMobile && (
                                        <div className="mt-3">
                                            <button
                                                onClick={() => switchVersion(!useV2)}
                                                className={`w-full px-3 py-2 rounded-lg flex items-center justify-center gap-2 text-sm font-medium transition ${useV2
                                                    ? 'bg-green-100 text-green-800 border border-green-200'
                                                    : 'bg-blue-100 text-blue-800 border border-blue-200'
                                                }`}
                                            >
                                                {useV2 ? (
                                                    <>
                                                        <Sparkles className="w-4 h-4"/>
                                                        <span>Version 2 (MCP)</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Cpu className="w-4 h-4"/>
                                                        <span>Version 1 (Selenium)</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Liste des conversations */}
                                <div className="flex-1 overflow-y-auto p-2 sm:p-3">
                                    {isLoadingHistory ? (
                                        <div className="flex items-center justify-center h-32">
                                            <Loader2 className="w-6 h-6 animate-spin text-indigo-600"/>
                                        </div>
                                    ) : conversations.length === 0 ? (
                                        <div className="text-center py-8 text-gray-500">
                                            <History className="w-8 h-8 mx-auto mb-2 opacity-50"/>
                                            <p className="text-sm">Aucune conversation</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-1 sm:space-y-2">
                                            {conversations.map((conv) => (
                                                <div
                                                    key={conv.id}
                                                    className={`p-2 sm:p-3 rounded-lg cursor-pointer transition group ${
                                                        conv.id === conversationId
                                                            ? 'bg-indigo-50 border border-indigo-200'
                                                            : 'hover:bg-gray-100 border border-transparent'
                                                    }`}
                                                    onClick={() => loadConversation(conv)}
                                                >
                                                    <div className="flex items-start justify-between">
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <Folder
                                                                    className={`w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0 ${
                                                                        conv.id === conversationId ? 'text-indigo-600' : 'text-gray-400'
                                                                    }`}/>
                                                                <h3 className="text-xs sm:text-sm font-medium text-gray-900 truncate">
                                                                    {conv.title || 'Sans titre'}
                                                                </h3>
                                                            </div>
                                                            <p className="text-xs text-gray-500">
                                                                {formatDate(conv.updated_at)}
                                                            </p>
                                                        </div>
                                                        <button
                                                            onClick={(e) => deleteConversation(conv.id, e)}
                                                            className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-100 hover:text-red-600 rounded transition ml-2"
                                                        >
                                                            <Trash2 className="w-3 h-3 sm:w-4 sm:h-4"/>
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Overlay pour fermer la sidebar sur mobile/tablette */}
                        {((isMobile || isTablet) && isSidebarOpen) && (
                            <div
                                className="absolute inset-0 bg-black/50 z-40"
                                onClick={() => setIsSidebarOpen(false)}
                            />
                        )}

                        {/* Contenu principal */}
                        <div className="flex-1 flex flex-col min-w-0">
                            {/* Tabs Navigation - Responsive */}
                            <div className="border-b border-gray-200 bg-gray-50 px-2 sm:px-4 py-1 sm:py-2">
                                <div className="flex overflow-x-auto scrollbar-hide -mx-2 sm:-mx-4 px-2 sm:px-4">
                                    <div className="flex space-x-1 sm:space-x-2 pb-1">
                                        <TabButton
                                            active={activeTab === "chat"}
                                            onClick={() => setActiveTab("chat")}
                                            icon={MessageSquare}
                                            label="Chat"
                                            isMobile={isMobile}
                                        />
                                        <TabButton
                                            active={activeTab === "testcases"}
                                            onClick={() => setActiveTab("testcases")}
                                            icon={CheckSquare}
                                            label="Test Cases"
                                            count={testCases.length}
                                            isMobile={isMobile}
                                        />
                                        {!useV2 && (
                                            <TabButton
                                                active={activeTab === "selenium"}
                                                onClick={() => setActiveTab("selenium")}
                                                icon={Code2}
                                                label="Selenium"
                                                hasContent={!!seleniumCode}
                                                isMobile={isMobile}
                                            />
                                        )}
                                        <TabButton
                                            active={activeTab === "results"}
                                            onClick={() => setActiveTab("results")}
                                            icon={BarChart3}
                                            label="Résultats"
                                            count={testResults.length}
                                            isMobile={isMobile}
                                        />
                                    </div>
                                </div>

                                {/* Bouton ouvrir sidebar sur mobile/tablette */}
                                {(isMobile || isTablet) && !isSidebarOpen && (
                                    <button
                                        onClick={() => setIsSidebarOpen(true)}
                                        className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1.5 hover:bg-gray-200 rounded"
                                        aria-label="Ouvrir l'historique"
                                    >
                                        <ChevronRight className="w-4 h-4"/>
                                    </button>
                                )}
                            </div>

                            {/* Main Content Area */}
                            <div className="flex-1 overflow-hidden min-h-0">
                                {/* Chat Tab */}
                                {activeTab === "chat" && (
                                    <div className="h-full flex flex-col">
                                        <div
                                            className="flex-1 overflow-y-auto px-3 sm:px-4 md:px-6 py-3 sm:py-4 space-y-3 bg-gradient-to-b from-white to-gray-50">
                                            {messages.map((msg, i) => (
                                                <div key={i}
                                                     className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                                    <div
                                                        className={`max-w-[85%] sm:max-w-[75%] md:max-w-[65%] px-3 sm:px-4 py-2 sm:py-3 rounded-lg sm:rounded-xl ${
                                                            msg.role === "user"
                                                                ? "bg-gradient-to-r from-indigo-600 to-indigo-500 text-white"
                                                                : "bg-white border border-gray-200 text-gray-900"
                                                        } shadow-sm`}
                                                    >
                                                        <p className="whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                                                            {msg.content}
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                            {isThinking && (
                                                <div className="flex justify-start">
                                                    <div
                                                        className="bg-white border border-gray-200 px-4 py-3 rounded-xl flex items-center gap-3 shadow-sm">
                                                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600"/>
                                                        <span
                                                            className="text-gray-700 text-sm">Analyse en cours...</span>
                                                    </div>
                                                </div>
                                            )}
                                            <div ref={messagesEndRef}/>
                                        </div>

                                        {/* Input Area */}
                                        <div className="border-t border-gray-200 bg-white px-3 sm:px-4 md:px-6 py-3">
                                            <div className="flex gap-2">
                                                <input
                                                    ref={inputRef}
                                                    type="text"
                                                    value={input}
                                                    onChange={(e) => setInput(e.target.value)}
                                                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                                                    disabled={isThinking}
                                                    placeholder={
                                                        isMobile
                                                            ? useV2 ? "Teste une URL..." : "Génère des tests..."
                                                            : useV2
                                                                ? "Exemple: Teste le login sur https://practice.expandtesting.com/login"
                                                                : "Exemple: Génère des tests pour https://practice.expandtesting.com/login"
                                                    }
                                                    className="flex-1 px-3 sm:px-4 py-2 sm:py-3 bg-gray-100 border border-gray-300 rounded-lg sm:rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition text-sm placeholder-gray-500 disabled:bg-gray-200"
                                                />
                                                <button
                                                    onClick={sendMessage}
                                                    disabled={isThinking || !input.trim()}
                                                    className="px-3 sm:px-4 py-2 sm:py-3 bg-indigo-600 text-white rounded-lg sm:rounded-xl hover:bg-indigo-700 disabled:bg-gray-400 transition flex items-center justify-center min-w-[44px] sm:min-w-[100px]"
                                                >
                                                    {isMobile ? (
                                                        <Send className="w-4 h-4"/>
                                                    ) : (
                                                        <>
                                                            {isThinking ? <Loader2 className="w-4 h-4 animate-spin"/> :
                                                                <Send className="w-4 h-4"/>}
                                                            <span className="ml-2">Envoyer</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                            <div className="mt-2 text-xs text-gray-500 flex items-center gap-2">
                                                {useV2 ? (
                                                    <>
                                                        <Sparkles className="w-3 h-3 text-green-600"/>
                                                        <span>Mode v2: Exécution directe via MCP</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Cpu className="w-3 h-3 text-blue-600"/>
                                                        <span>Mode v1: Génération de code Selenium</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Test Cases Tab */}
                                {activeTab === "testcases" && (
                                    <div className="h-full overflow-y-auto p-3 sm:p-4 md:p-6">
                                        {testCases.length === 0 ? (
                                            <EmptyState
                                                icon={CheckSquare}
                                                title="Aucun cas de test généré"
                                                action={() => setActiveTab("chat")}
                                                actionText="Aller au Chat"
                                            />
                                        ) : (
                                            <>
                                                <div className="mb-4 sm:mb-6">
                                                    <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-2">
                                                        {testCases.length} cas de test générés
                                                    </h2>
                                                    <div className="flex items-center gap-4 text-sm text-gray-600">
                                                        <span>{testCases.filter(tc => tc.checked).length} sélectionnés</span>
                                                    </div>
                                                </div>
                                                <div className="space-y-3 sm:space-y-4">
                                                    {testCases.map((tc, i) => (
                                                        <div key={i}
                                                             className="bg-white border border-gray-200 rounded-lg sm:rounded-xl p-3 sm:p-4">
                                                            <div className="flex items-start gap-3">
                                                                <button
                                                                    onClick={() => toggleTestCase(i)}
                                                                    className="mt-0.5 sm:mt-1 flex-shrink-0"
                                                                    aria-label={tc.checked ? "Désélectionner" : "Sélectionner"}
                                                                >
                                                                    {tc.checked ? (
                                                                        <CheckSquare
                                                                            className="w-5 h-5 text-indigo-600"/>
                                                                    ) : (
                                                                        <Square className="w-5 h-5 text-gray-400"/>
                                                                    )}
                                                                </button>
                                                                <div className="flex-1 min-w-0">
                                                                    <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2">
                                                                        {tc.title}
                                                                    </h3>
                                                                    {tc.steps && tc.steps.length > 0 && (
                                                                        <div className="mb-3">
                                                                            <h4 className="text-sm font-medium text-gray-700 mb-2">Étapes
                                                                                :</h4>
                                                                            <ol className="list-decimal list-inside space-y-1 text-gray-600 text-sm">
                                                                                {tc.steps.map((step, j) => (
                                                                                    <li key={j}
                                                                                        className="break-words">{step}</li>
                                                                                ))}
                                                                            </ol>
                                                                        </div>
                                                                    )}
                                                                    {tc.expected_result && (
                                                                        <div
                                                                            className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                                                                            <h4 className="text-sm font-medium text-blue-700 mb-1">Résultat
                                                                                attendu :</h4>
                                                                            <p className="text-sm text-blue-800">{tc.expected_result}</p>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* Selenium Tab (v1 only) */}
                                {activeTab === "selenium" && !useV2 && (
                                    <div className="h-full flex flex-col">
                                        {seleniumCode ? (
                                            <>
                                                <div
                                                    className="bg-gray-900 px-3 sm:px-4 py-2 sm:py-3 border-b border-gray-800">
                                                    <div
                                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <Code2 className="w-4 h-4 text-green-400"/>
                                                            <span
                                                                className="text-gray-300 font-mono text-xs sm:text-sm">
                                selenium_test.py
                              </span>
                                                        </div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            {!isEditingCode ? (
                                                                <>
                                                                    <ActionButton
                                                                        onClick={startEditingCode}
                                                                        icon={Edit}
                                                                        label="Modifier"
                                                                        color="yellow"
                                                                        isMobile={isMobile}
                                                                    />
                                                                    <ActionButton
                                                                        onClick={copyCode}
                                                                        icon={copied ? Check : Copy}
                                                                        label={copied ? "Copié" : "Copier"}
                                                                        color="gray"
                                                                        isMobile={isMobile}
                                                                    />
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <ActionButton
                                                                        onClick={runEditedCode}
                                                                        icon={isThinking ? Loader2 : Play}
                                                                        label={isThinking ? "Exécution..." : "Exécuter"}
                                                                        color="green"
                                                                        disabled={isThinking}
                                                                        isMobile={isMobile}
                                                                    />
                                                                    <ActionButton
                                                                        onClick={saveEditedCode}
                                                                        icon={Save}
                                                                        label="Sauvegarder"
                                                                        color="blue"
                                                                        isMobile={isMobile}
                                                                    />
                                                                    <ActionButton
                                                                        onClick={cancelEditing}
                                                                        icon={X}
                                                                        label="Annuler"
                                                                        color="red"
                                                                        isMobile={isMobile}
                                                                    />
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex-1 overflow-auto bg-gray-900">
                                                    {isEditingCode ? (
                                                        <textarea
                                                            ref={codeEditorRef}
                                                            value={editedCode}
                                                            onChange={(e) => setEditedCode(e.target.value)}
                                                            className="w-full h-full bg-gray-900 text-green-400 p-3 sm:p-4 font-mono text-xs sm:text-sm outline-none resize-none"
                                                            spellCheck="false"
                                                            rows={isMobile ? 15 : 20}
                                                        />
                                                    ) : (
                                                        <pre
                                                            className="p-3 sm:p-4 text-green-400 overflow-auto text-xs sm:text-sm font-mono whitespace-pre-wrap">
                              <code>{seleniumCode}</code>
                            </pre>
                                                    )}
                                                </div>
                                            </>
                                        ) : (
                                            <EmptyState
                                                icon={Code2}
                                                title="Aucun code généré"
                                                action={() => setActiveTab("chat")}
                                                actionText="Aller au Chat"
                                            />
                                        )}
                                    </div>
                                )}

                                {/* Results Tab */}
                                {activeTab === "results" && (
                                    <div className="h-full overflow-y-auto p-3 sm:p-4 md:p-6">
                                        {testResults.length === 0 ? (
                                            <EmptyState
                                                icon={BarChart3}
                                                title="Aucun résultat de test"
                                                action={() => setActiveTab("chat")}
                                                actionText="Aller au Chat"
                                            />
                                        ) : (
                                            <>
                                                {/* Stats Grid */}
                                                <div
                                                    className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
                                                    <StatCard
                                                        label="Total"
                                                        value={stats.totalCount}
                                                        color="blue"
                                                    />
                                                    <StatCard
                                                        label="Succès"
                                                        value={stats.successCount}
                                                        color="green"
                                                    />
                                                    <StatCard
                                                        label="Échecs"
                                                        value={stats.failureCount}
                                                        color="red"
                                                    />
                                                    <StatCard
                                                        label="Erreurs"
                                                        value={stats.errorCount}
                                                        color="yellow"
                                                    />
                                                </div>

                                                {/* Results List */}
                                                <div className="space-y-3 sm:space-y-4">
                                                    {testResults.map((result, index) => {
                                                        const status = (result.status || '').toLowerCase();
                                                        const isSuccess = status.includes('success') || status.includes('pass');
                                                        const isFailure = status.includes('fail');

                                                        return (
                                                            <div
                                                                key={index}
                                                                className={`border rounded-lg sm:rounded-xl p-3 sm:p-4 ${
                                                                    isSuccess
                                                                        ? 'bg-green-50 border-green-200'
                                                                        : isFailure
                                                                            ? 'bg-red-50 border-red-200'
                                                                            : 'bg-yellow-50 border-yellow-200'
                                                                }`}
                                                            >
                                                                <div className="flex items-start justify-between gap-3">
                                                                    <div
                                                                        className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                                                                        {isSuccess ? (
                                                                            <CheckCircle
                                                                                className="w-5 h-5 sm:w-6 sm:h-6 text-green-600 flex-shrink-0"/>
                                                                        ) : isFailure ? (
                                                                            <AlertCircle
                                                                                className="w-5 h-5 sm:w-6 sm:h-6 text-red-600 flex-shrink-0"/>
                                                                        ) : (
                                                                            <AlertTriangle
                                                                                className="w-5 h-5 sm:w-6 sm:h-6 text-yellow-600 flex-shrink-0"/>
                                                                        )}
                                                                        <div className="flex-1 min-w-0">
                                                                            <h3 className="text-sm sm:text-base font-semibold text-gray-900 mb-1">
                                                                                Test
                                                                                #{index + 1} - {result.status || 'Non spécifié'}
                                                                            </h3>
                                                                            <p className="text-sm text-gray-700 break-words">
                                                                                {result.message}
                                                                            </p>
                                                                        </div>
                                                                    </div>
                                                                    {result.details && (
                                                                        <button
                                                                            onClick={() => setExpandedResult(expandedResult === index ? null : index)}
                                                                            className="p-2 hover:bg-white/50 rounded-lg transition flex-shrink-0"
                                                                            aria-label={expandedResult === index ? "Masquer les détails" : "Voir les détails"}
                                                                        >
                                                                            {expandedResult === index ? (
                                                                                <EyeOff
                                                                                    className="w-4 h-4 text-gray-600"/>
                                                                            ) : (
                                                                                <Eye className="w-4 h-4 text-gray-600"/>
                                                                            )}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                {expandedResult === index && result.details && (
                                                                    <div className="mt-3 pt-3 border-t border-gray-200">
                                                                        <h4 className="text-sm font-medium text-gray-700 mb-2">Détails
                                                                            techniques :</h4>
                                                                        <pre
                                                                            className="text-xs bg-white p-3 rounded-lg border overflow-x-auto">
                                      {JSON.stringify(result.details, null, 2)}
                                    </pre>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="border-t border-gray-200 bg-gray-50 px-3 sm:px-4 py-2">
                        <div className="flex items-center justify-between text-xs text-gray-500">
                            <div className="flex items-center gap-2">
                <span
                    className={`px-1.5 py-0.5 rounded ${useV2 ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
                  Version {useV2 ? '2' : '1'}
                </span>
                                {selectedConversation && (
                                    <span className="hidden sm:inline text-gray-600 truncate">
                    {selectedConversation.title}
                  </span>
                                )}
                            </div>
                            <button
                                onClick={scrollToBottom}
                                className="p-1 hover:bg-gray-200 rounded"
                                aria-label="Descendre"
                            >
                                <ChevronDown className="w-4 h-4"/>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Composants helper pour la lisibilité

interface TabButtonProps {
    active: boolean;
    onClick: () => void;
    icon: React.ElementType;
    label: string;
    count?: number;
    hasContent?: boolean;
    isMobile: boolean;
}

const TabButton: React.FC<TabButtonProps> = ({
                                                 active,
                                                 onClick,
                                                 icon: Icon,
                                                 label,
                                                 count,
                                                 hasContent,
                                                 isMobile
                                             }) => {
    return (
        <button
            onClick={onClick}
            className={`
        flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg transition whitespace-nowrap
        ${active
                ? 'bg-white shadow-sm border border-gray-200 text-indigo-700'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }
      `}
        >
            <Icon className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0"/>
            {!isMobile && <span>{label}</span>}
            {count !== undefined && count > 0 && (
                <span className="bg-indigo-100 text-indigo-700 text-xs px-1.5 py-0.5 rounded-full">
          {count}
        </span>
            )}
            {hasContent && !isMobile && (
                <span className="bg-green-100 text-green-700 text-xs px-1.5 py-0.5 rounded-full">
          ✓
        </span>
            )}
        </button>
    );
};

interface EmptyStateProps {
    icon: React.ElementType;
    title: string;
    action: () => void;
    actionText: string;
}

const EmptyState: React.FC<EmptyStateProps> = ({icon: Icon, title, action, actionText}) => {
    return (
        <div className="flex flex-col items-center justify-center h-full text-gray-400 p-4">
            <Icon className="w-12 h-12 sm:w-16 sm:h-16 mb-3 sm:mb-4 opacity-30"/>
            <p className="text-base sm:text-lg font-medium text-center mb-4">{title}</p>
            <button
                onClick={action}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
            >
                {actionText}
            </button>
        </div>
    );
};

interface StatCardProps {
    label: string;
    value: number;
    color: 'blue' | 'green' | 'red' | 'yellow';
}

const StatCard: React.FC<StatCardProps> = ({label, value, color}) => {
    const colorClasses = {
        blue: 'bg-blue-50 border-blue-200 text-blue-800',
        green: 'bg-green-50 border-green-200 text-green-800',
        red: 'bg-red-50 border-red-200 text-red-800',
        yellow: 'bg-yellow-50 border-yellow-200 text-yellow-800',
    };

    return (
        <div className={`border rounded-xl p-3 sm:p-4 ${colorClasses[color]}`}>
            <p className="text-xs sm:text-sm font-medium mb-1">{label}</p>
            <p className="text-xl sm:text-2xl font-bold">{value}</p>
        </div>
    );
};

interface ActionButtonProps {
    onClick: () => void;
    icon: React.ElementType;
    label: string;
    color: 'yellow' | 'green' | 'blue' | 'red' | 'gray';
    disabled?: boolean;
    isMobile: boolean;
}

const ActionButton: React.FC<ActionButtonProps> = ({
                                                       onClick,
                                                       icon: Icon,
                                                       label,
                                                       color,
                                                       disabled = false,
                                                       isMobile
                                                   }) => {
    const colorClasses = {
        yellow: 'bg-yellow-600 hover:bg-yellow-700',
        green: 'bg-green-600 hover:bg-green-700',
        blue: 'bg-blue-600 hover:bg-blue-700',
        red: 'bg-red-600 hover:bg-red-700',
        gray: 'bg-gray-800 hover:bg-gray-700 border border-gray-700',
    };

    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`px-2 sm:px-3 py-1.5 sm:py-2 text-white rounded text-xs font-medium transition flex items-center gap-1 ${colorClasses[color]} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
            {Icon.displayName === 'Loader2' && disabled ? (
                <Loader2 className="w-3 h-3 sm:w-4 sm:h-4 animate-spin"/>
            ) : (
                <Icon className="w-3 h-3 sm:w-4 sm:h-4"/>
            )}
            {!isMobile && <span>{label}</span>}
        </button>
    );
};