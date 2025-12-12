import React, { useEffect, useRef, useState } from "react";
import {
    FileText,
    History,
    Loader2,
    MessageSquare,
    Paperclip,
    Send,
    X,
    Zap
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
    initializeBankSession,
    talkToBankAgent,
    getBankAgentHistory,
    deleteBankAgentHistory
} from "../../../api/bankAgent/bankAgentApi";

interface BankAgentSession {
    id: string;
    createdAt?: string;
}

interface Message {
    role: "user" | "assistant";
    content: string;
    file?: File;
    downloadUrl?: string;  // 🔥 ajout
    filename?: string;     // 🔥 ajout
    timestamp?: Date;
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

const BankAgentChat: React.FC = () => {
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "assistant",
            content: "🏦 Bienvenue dans Bank Agent AI\n\nJe suis votre assistant bancaire intelligent. Je peux vous aider avec :\n\n• 💳 Analyse de documents bancaires\n• 📊 Informations sur vos comptes\n• 📝 Assistance administrative\n• 💡 Conseils financiers personnalisés\n\n*Envoyez-moi vos questions ou documents pour commencer*",
            timestamp: new Date(),
        },
    ]);
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [thinking, setThinking] = useState(false);

    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [showHistory, setShowHistory] = useState(true);
    const [loadingHistory, setLoadingHistory] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        // Load sessions from localStorage on mount
        loadSessionsFromStorage();
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, uploading]);

    const loadSessionsFromStorage = () => {
        try {
            const stored = localStorage.getItem("bankAgentSessions");
            if (stored) {
                const parsed = JSON.parse(stored);
                setSessions(parsed);
            }
        } catch (error) {
            console.log("Erreur chargement sessions:", error);
        }
    };

    const saveSessionToStorage = (session: SessionInfo) => {
        try {
            const stored = localStorage.getItem("bankAgentSessions");
            let sessions: SessionInfo[] = stored ? JSON.parse(stored) : [];
            
            // Check if session exists
            const existingIndex = sessions.findIndex(s => s.id === session.id);
            if (existingIndex >= 0) {
                sessions[existingIndex] = session;
            } else {
                sessions.unshift(session);
            }
            
            localStorage.setItem("bankAgentSessions", JSON.stringify(sessions));
            loadSessionsFromStorage();
        } catch (error) {
            console.log("Erreur sauvegarde session:", error);
        }
    };

    const formatDate = (date: Date) => {
        return new Intl.DateTimeFormat('fr-FR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        }).format(date);
    };

    const formatDateShort = (date: string) => {
        return new Intl.DateTimeFormat('fr-FR', {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        }).format(new Date(date));
    };

    const createNewSession = async () => {
        setShowHistory(false);
        setLoadingHistory(true);

        try {
            const response = await initializeBankSession();
            const newSessionId = response.session_id;
            
            setSessionId(newSessionId);
            setMessages([{
                role: "assistant",
                content: "📝 Nouvelle session créée\n\nJe suis prêt à vous assister. Comment puis-je vous aider aujourd'hui ?",
                timestamp: new Date(),
            }]);

            const newSession: SessionInfo = {
                id: newSessionId,
                title: "💬 Nouvelle conversation",
                preview: "Session créée",
                lastActivity: new Date().toISOString(),
                messageCount: 1
            };

            saveSessionToStorage(newSession);
        } catch (error: any) {
            setMessages([{
                role: "assistant",
                content: `❌ Erreur de connexion\n\n${error.message || "Impossible de créer une nouvelle session"}`,
                timestamp: new Date(),
            }]);
        } finally {
            setLoadingHistory(false);
        }
    };

    const loadSession = async (sessionId: string) => {
        if (sessionId === "new") {
            await createNewSession();
            return;
        }

        setShowHistory(false);
        setLoadingHistory(true);

        try {
            const history = await getBankAgentHistory(sessionId);
            
            if (history.messages && history.messages.length > 0) {
                const formattedMessages: Message[] = history.messages.map((msg: any) => ({
                    role: msg.role as "user" | "assistant",
                    content: msg.content,
                    timestamp: new Date(),
                }));
                setMessages(formattedMessages);
            } else {
                setMessages([{
                    role: "assistant",
                    content: `📁 Session ${sessionId.slice(0, 8)}... chargée\n\nReprenons où nous en étions.`,
                    timestamp: new Date(),
                }]);
            }

            setSessionId(sessionId);
        } catch (error: any) {
            console.log("Erreur chargement historique:", error);
            setMessages([{
                role: "assistant",
                content: `⚠️ Session introuvable\n\nCréons une nouvelle session pour commencer.`,
                timestamp: new Date(),
            }]);
            await createNewSession();
        } finally {
            setLoadingHistory(false);
        }
    };

    const deleteSession = async (sessionIdToDelete: string, e: React.MouseEvent) => {
        e.stopPropagation();
        
        if (!confirm("Voulez-vous vraiment supprimer cette session ?")) {
            return;
        }

        try {
    await deleteBankAgentHistory(sessionIdToDelete);
} catch (e) {
    console.warn("Backend deletion failed, removing locally anyway");
}

// ALWAYS remove locally
const stored = localStorage.getItem("bankAgentSessions");
if (stored) {
    const sessions: BankAgentSession[] = JSON.parse(stored);
    const filtered = sessions.filter((s: BankAgentSession) => s.id !== sessionIdToDelete);

    localStorage.setItem("bankAgentSessions", JSON.stringify(filtered));
    loadSessionsFromStorage();
}

// If the deleted one was active:
if (sessionId === sessionIdToDelete) {
    setSessionId(null);
    setMessages([]);
}
    };

    const sendMessage = async () => {
    if ((!input.trim() && !file) || uploading || thinking) return;

    if (!sessionId) {
        await createNewSession();
        await new Promise(resolve => setTimeout(resolve, 500));
        if (!sessionId) return;
    }

    const userMsg = input.trim();
    const userMessage: Message = {
        role: "user",
        content: userMsg,
        file: file || undefined,
        timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setThinking(true);

    const fileToSend = file;
    setFile(null);

    try {
        const result = await talkToBankAgent(sessionId!, userMsg, fileToSend);

        /** ---------------------------------------------
         * CASE 1 ➜ BACKEND RETURNED AN EDITED DOCX FILE
         * --------------------------------------------- */
        if (result.file) {

    // Create a blob URL instead of downloading automatically
    const url = window.URL.createObjectURL(result.file);

    setMessages(prev => [
        ...prev,
        {
            role: "assistant",
            content: result.response || "Votre document modifié est prêt.",
            downloadUrl: url,                          // 🔥 Add URL to the message
            filename: result.filename || "document.docx", // 🔥 keep filename
            timestamp: new Date(),
        }
    ]);
}

        /** ---------------------------------------------
         * CASE 2 ➜ STANDARD JSON RESPONSE
         * --------------------------------------------- */
        else {
            setMessages(prev => [
                ...prev,
                {
                    role: "assistant",
                    content: result.response || "Message reçu avec succès.",
                    timestamp: new Date(),
                }
            ]);
        }

        // Update session info
        const session = sessions.find(s => s.id === sessionId);
        if (session) {
            session.lastActivity = new Date().toISOString();
            session.messageCount += 2;
            session.preview =
                userMsg.substring(0, 50) +
                (userMsg.length > 50 ? "..." : "");
            saveSessionToStorage(session);
        }

    } catch (error: any) {
        const errorMsg = error.message || "Service temporairement indisponible. Veuillez réessayer.";

        setMessages(prev => [
            ...prev,
            {
                role: "assistant",
                content: `❌ Erreur\n\n${errorMsg}`,
                timestamp: new Date(),
            }
        ]);
    } finally {
        setThinking(false);
    }
};


    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
        const selectedFile = e.target.files[0];

        // 🔥 Vérifier le type du fichier
        const allowed = [
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ];

        if (!allowed.includes(selectedFile.type)) {
            alert("❌ Seuls les fichiers .doc et .docx sont acceptés.");
            e.target.value = "";
            return;
        }

        setFile(selectedFile);
        e.target.value = "";
    }
};

    const resetFileInput = () => {
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setFile(null);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value);

        // Auto-resize textarea
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
        }
    };

    return (
        <div className="h-[calc(100vh-80px)] bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/30 text-gray-900 overflow-hidden">
            <div className="h-full mx-auto px-2 sm:px-3 lg:px-4 xl:px-6 2xl:px-8 flex flex-col lg:flex-row gap-3 lg:gap-4 max-w-none py-4">

                {/* SIDEBAR HISTORIQUE */}
                <div className={`
                    w-full lg:w-80 xl:w-96 bg-white/95 backdrop-blur-2xl 
                    border border-gray-200/30 rounded-2xl flex flex-col 
                    shadow-xl lg:shadow-2xl lg:h-full transition-all duration-300 
                    overflow-hidden 
                    ${showHistory ? 'block lg:flex' : 'hidden lg:flex'}
                    lg:basis-80 xl:basis-96
                `}>
                    <div className="p-4 border-b border-gray-200/30 bg-gradient-to-r from-slate-50 to-gray-50/80">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <History className="w-4 h-4 text-blue-600" />
                                Conversations
                            </h2>
                        </div>
                        <p className="text-xs text-gray-600 font-medium">Historique des sessions</p>
                    </div>

                    <div
                        className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar"
                        style={{
                            scrollbarWidth: 'thin',
                            scrollbarColor: 'rgb(17 24 39 / 0.8) rgb(243 244 246 / 0.5)'
                        }}
                    >
                        <style>{`
                            .custom-scrollbar::-webkit-scrollbar {
                                width: 6px;
                            }
                            .custom-scrollbar::-webkit-scrollbar-track {
                                background: rgb(243 244 246 / 0.5);
                                border-radius: 3px;
                            }
                            .custom-scrollbar::-webkit-scrollbar-thumb {
                                background: rgb(17 24 39 / 0.8);
                                border-radius: 3px;
                            }
                            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                                background: rgb(17 24 39);
                            }
                        `}</style>

                        <button
                            onClick={() => loadSession("new")}
                            className="w-full p-3 bg-gradient-to-r from-blue-500/90 to-indigo-500/90 hover:from-blue-600 hover:to-indigo-600 text-white rounded-xl font-semibold text-sm transition-all duration-200 shadow-sm hover:shadow-md hover:-translate-y-0.5 flex items-center justify-center gap-2 group"
                        >
                            <Zap className="w-3 h-3 group-hover:scale-110 transition-transform" />
                            Nouvelle conversation
                        </button>

                        {sessions.length === 0 ? (
                            <div className="text-center text-gray-500 py-6">
                                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                                <p className="text-xs font-medium">Aucune conversation</p>
                            </div>
                        ) : (
                            sessions.map((session) => (
                                <div
                                    key={session.id}
                                    className={`relative group w-full p-3 text-left rounded-xl border text-sm transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 ${
                                        sessionId === session.id
                                            ? "bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-300 shadow-sm"
                                            : "bg-white/70 border-gray-200/30 hover:bg-gray-50/80"
                                    }`}
                                >
                                    <button
                                        onClick={() => loadSession(session.id)}
                                        className="w-full text-left"
                                    >
                                        <div className="flex items-start justify-between mb-1">
                                            <div className="font-semibold text-gray-800 truncate flex-1 pr-2 text-xs">
                                                {session.title}
                                            </div>
                                            <div className={`w-1.5 h-1.5 rounded-full ml-1 flex-shrink-0 ${
                                                sessionId === session.id ? 'bg-blue-500' : 'bg-gray-300'
                                            }`} />
                                        </div>
                                        <div className="text-gray-600 text-xs line-clamp-1 mb-2">
                                            {session.preview}
                                        </div>
                                        <div className="flex justify-between items-center text-xs text-gray-500">
                                            <span className="flex items-center gap-1">
                                                <MessageSquare className="w-2.5 h-2.5" />
                                                {session.messageCount}
                                            </span>
                                            <span className="font-mono text-[10px]">
                                                {formatDateShort(session.lastActivity)}
                                            </span>
                                        </div>
                                    </button>
                                    
                                    {/* Delete Button */}
                                    <button
                                        onClick={(e) => deleteSession(session.id, e)}
                                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-100 text-red-600 opacity-0 group-hover:opacity-100 hover:bg-red-200 transition-all duration-200"
                                        title="Supprimer la session"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* ZONE CHAT PRINCIPALE */}
                <div className="flex-1 lg:min-w-0 flex flex-col bg-white/95 backdrop-blur-2xl rounded-2xl border border-gray-200/30 shadow-2xl overflow-hidden lg:flex-1">

                    {/* HEADER */}
                    <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xl border-b border-gray-200/30 px-4 sm:px-6 lg:px-6 xl:px-8 py-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-lg flex-shrink-0">
                                    <MessageSquare className="w-5 h-5 text-white" />
                                </div>

                                <div className="min-w-0 flex-1">
                                    <h1 className="text-xl font-bold bg-gradient-to-r from-gray-900 to-gray-700 bg-clip-text text-transparent truncate">
                                        Agent Bancaire IA
                                    </h1>
                                    <div className="text-sm text-gray-600 mt-1 flex items-center gap-1.5">
                                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                                        {sessionId ? 'Session active' : 'Prêt à discuter'}
                                    </div>
                                </div>
                            </div>
                            <div className="text-sm text-gray-500 font-medium flex-shrink-0">
                                {formatDate(new Date())}
                            </div>
                        </div>
                    </div>

                    {/* ZONE MESSAGES */}
                    <div
                        className="flex-1 relative overflow-y-auto p-4 sm:p-6 lg:p-6 xl:p-8 pb-20 space-y-6 chat-scrollbar"
                        style={{
                            scrollbarWidth: 'thin',
                            scrollbarColor: 'rgb(17 24 39 / 0.8) rgb(243 244 246 / 0.5)'
                        }}
                        ref={messagesEndRef}
                    >
                        <style>{`
                            .chat-scrollbar::-webkit-scrollbar {
                                width: 6px;
                            }
                            .chat-scrollbar::-webkit-scrollbar-track {
                                background: rgb(243 244 246 / 0.5);
                                border-radius: 3px;
                            }
                            .chat-scrollbar::-webkit-scrollbar-thumb {
                                background: rgb(17 24 39 / 0.8);
                                border-radius: 3px;
                            }
                            .chat-scrollbar::-webkit-scrollbar-thumb:hover {
                                background: rgb(17 24 39);
                            }

                            /* Markdown styles */
                            .markdown-content ul {
                                list-style-type: disc;
                                list-style-position: outside;
                                margin: 0.5rem 0;
                                padding-left: 2rem;
                            }
                            .markdown-content ol {
                                list-style-type: decimal;
                                list-style-position: outside;
                                margin: 0.5rem 0;
                                padding-left: 2rem;
                            }
                            .markdown-content li {
                                margin: 0.3rem 0;
                                display: list-item;
                                line-height: 1.6;
                                padding-left: 0.5rem;
                            }
                            .markdown-content li p {
                                margin: 0;
                                display: inline;
                            }
                            .markdown-content strong {
                                font-weight: 700;
                                color: #1f2937;
                            }
                            .markdown-content p {
                                margin: 0.5rem 0;
                            }
                            .markdown-content code {
                                background: #e5e7eb;
                                padding: 0.2rem 0.5rem;
                                border-radius: 4px;
                                font-family: monospace;
                                font-size: 0.9em;
                            }
                            .markdown-content pre {
                                background: #1f2937;
                                color: #f9fafb;
                                padding: 1rem;
                                border-radius: 8px;
                                overflow-x: auto;
                                margin: 0.75rem 0;
                            }
                            .markdown-content pre code {
                                background: transparent;
                                color: inherit;
                                padding: 0;
                            }
                        `}</style>

                        {loadingHistory ? (
                            <div className="flex justify-center items-center h-full">
                                <div className="flex flex-col items-center gap-4 text-gray-600">
                                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                                    <span className="text-sm font-medium">Chargement...</span>
                                </div>
                            </div>
                        ) : (
                            <>
                                {messages.map((msg, i) => (
                                    <div
                                        key={i}
                                        className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"} animate-in slide-in-from-bottom-2 duration-300`}
                                    >
                                        <div className={`max-w-4xl w-full ${msg.role === "user" ? "max-w-2xl lg:max-w-3xl" : "max-w-4xl"}`}>

                                            {/* MESSAGE UTILISATEUR */}
                                            {msg.role === "user" && (
                                                <div className="flex justify-end">
                                                    <div className="space-y-2">
                                                        {msg.content && (
                                                            <div className="bg-gray-900 text-white px-4 sm:px-6 py-3 rounded-2xl rounded-tr-sm max-w-2xl lg:max-w-3xl">
                                                                <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                                                            </div>
                                                        )}
                                                        
                                                        {msg.file && (
                                                            <div className="bg-gray-100 rounded-2xl p-4 border border-gray-200/30 max-w-2xl lg:max-w-3xl">
                                                                <div className="flex items-center gap-3">
                                                                    <FileText className="w-5 h-5 text-gray-600 flex-shrink-0" />
                                                                    <div className="flex-1 min-w-0">
                                                                        <p className="font-medium text-sm text-gray-900 truncate">{msg.file.name}</p>
                                                                        <p className="text-xs text-gray-500 mt-0.5">
                                                                            {(msg.file.size / 1024).toFixed(1)} KB
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {/* MESSAGE ASSISTANT */}
                                            {msg.role === "assistant" && (
    <div className="flex justify-start">
        <div className="bg-gray-50 border border-gray-200/30 rounded-2xl rounded-tl-sm px-4 sm:px-6 py-5 max-w-4xl w-full shadow-sm">

            {/* Texte assistant with Markdown */}
            <div className="text-sm leading-relaxed text-gray-800 markdown-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {msg.content}
                </ReactMarkdown>
            </div>

            {/* 🔥 SI FICHIER DISPONIBLE, afficher un bouton de téléchargement */}
            {msg.downloadUrl && (
                <div className="mt-4">
                    <a
                        href={msg.downloadUrl}
                        download={msg.filename}
                        className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 transition"
                    >
                        📥 Télécharger le fichier généré
                    </a>
                </div>
            )}

        </div>
    </div>
)}

                                        </div>
                                    </div>
                                ))}

                                {(thinking || uploading) && (
                                    <div className="flex justify-start">
                                        <div className="bg-gray-50 border border-gray-200/30 rounded-2xl rounded-tl-sm px-4 sm:px-6 py-5 max-w-4xl w-full shadow-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="flex items-center justify-center w-8 h-8 bg-blue-100 rounded-full">
                                                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-gray-800">
                                                        {uploading ? "Traitement en cours..." : "Analyse de votre demande..."}
                                                    </p>
                                                    <p className="text-sm text-gray-500 mt-1">
                                                        {uploading ? "Votre fichier est en cours de traitement" : "Je prépare ma réponse"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* INPUT */}
                    <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur-xl border-t border-gray-200/30 px-4 sm:px-6 lg:px-6 xl:px-8 py-6">
                        {file && (
                            <div className="mb-6 p-4 bg-gray-50 rounded-2xl border border-gray-200/30 flex items-center justify-between">
                                <div className="flex items-center gap-3 flex-1">
                                    <FileText className="w-5 h-5 text-gray-600" />
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium text-sm text-gray-900 truncate">{file.name}</p>
                                        <p className="text-xs text-gray-500">Prêt à envoyer</p>
                                    </div>
                                </div>
                                <button
                                    onClick={resetFileInput}
                                    className="p-2 hover:bg-red-100 rounded-xl transition-all duration-200"
                                >
                                    <X className="w-4 h-4 text-red-500" />
                                </button>
                            </div>
                        )}

                        <div className="flex items-end gap-3 max-w-5xl mx-auto w-full">
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="p-3 rounded-2xl bg-gray-100 hover:bg-gray-200 border border-gray-300/30 transition-all duration-200 hover:scale-105 disabled:opacity-50 flex-shrink-0"
                            >
                                <Paperclip className="w-5 h-5 text-gray-600" />
                            </button>

                            <input
                                ref={fileInputRef}
                                type="file"
                                className="hidden"
                                accept=".doc,.docx"
                                onChange={handleFileChange}
                            />

                            <div className="flex-1 relative min-w-0">
                                <textarea
                                    ref={textareaRef}
                                    value={input}
                                    onChange={handleInputChange}
                                    onKeyPress={handleKeyPress}
                                    placeholder="Posez votre question bancaire..."
                                    className="w-full bg-gray-100 border border-gray-300/30 rounded-2xl px-5 py-4 pr-12 text-sm focus:outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100/50 focus:bg-white transition-all duration-200 placeholder-gray-500 resize-none min-h-[52px] max-h-[200px] overflow-y-auto"
                                    rows={1}
                                />
                            </div>

                            <button
                                onClick={sendMessage}
                                disabled={uploading || thinking || (!input.trim() && !file)}
                                className="p-3 rounded-2xl bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 disabled:hover:bg-gray-300 text-white transition-all duration-200 hover:scale-105 disabled:scale-100 flex-shrink-0 group"
                            >
                                {uploading || thinking ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <Send className="w-5 h-5 group-hover:rotate-12 transition-transform duration-200" />
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BankAgentChat;