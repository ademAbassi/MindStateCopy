import React, {useEffect, useRef, useState} from "react";
import {
    Download,
    FileSpreadsheet,
    History,
    Loader2,
    MessageSquare,
    Paperclip,
    Send,
    TrendingUp,
    X,
    Zap
} from "lucide-react";
import {financeAgentService} from "../../../api/finance";

interface Message {
    role: "user" | "assistant";
    content?: string;
    file?: File;
    kpis?: Record<string, any>;
    pdfUrl?: string;
    timestamp?: Date;
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

const FinanceAgentInterface: React.FC = () => {
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "assistant",
            content: "🚀 Bienvenue dans Finance Intelligence Pro\n\nJe suis votre assistant IA spécialisé dans l'analyse financière. Envoyez-moi vos documents et je vous fournirai :\n\n• 📊 Analyse complète des ratios financiers\n• ⚠️ Détection des risques en temps réel\n• 📈 Recommandations stratégiques personnalisées\n• 📄 Rapport PDF professionnel généré automatiquement\n\n*Formats acceptés : Excel (.xlsx, .xls), CSV*",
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
    const historyScrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        loadSessions();
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
    }, [messages, thinking, uploading]);

    const loadSessions = async () => {
        try {
            const sessionList = await financeAgentService.getSessions();
            setSessions(sessionList);
        } catch (error) {
            console.log("Erreur chargement sessions:", error);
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

    const loadSession = async (sessionId: string) => {
        if (sessionId === "new") {
            setSessionId(null);
            setMessages([{
                role: "assistant",
                content: "Prêt à analyser vos données financières ! Importez votre premier fichier pour commencer.",
                timestamp: new Date(),
            }]);
            setShowHistory(true);
            return;
        }

        setShowHistory(false);
        setLoadingHistory(true);

        try {
            const history = await financeAgentService.getHistory(sessionId);

            if (history.messages.length === 0) {
                setMessages([{
                    role: "assistant",
                    content: `📁 Session ${sessionId.slice(0, 8)}... chargée\n\nReprenez votre analyse où vous l'aviez laissée.`,
                    timestamp: new Date(),
                }]);
            } else {
                const formattedMessages: Message[] = history.messages.map(msg => ({
                    role: msg.role as "user" | "assistant",
                    content: msg.content,
                    kpis: msg.kpis,
                    pdfUrl: msg.pdf_url,
                    timestamp: new Date(),
                }));
                setMessages(formattedMessages);
            }

            setSessionId(sessionId);
        } catch (error: any) {
            console.log("Erreur chargement historique:", error);
            setMessages([{
                role: "assistant",
                content: `❌ Session introuvable\n\nCréons une nouvelle session pour commencer.`,
                timestamp: new Date(),
            }]);
        } finally {
            setLoadingHistory(false);
        }
    };

    const handleFileUpload = async (userMessage?: string) => {
        if (!file || uploading) return;

        setUploading(true);

        const userMsg: Message = {
            role: "user",
            timestamp: new Date(),
        };

        if (userMessage && userMessage.trim()) {
            userMsg.content = userMessage.trim();
        }
        if (file) {
            userMsg.file = file;
        }

        setMessages(prev => [...prev, userMsg]);

        try {
            const response = await financeAgentService.uploadFile(file);
            const {session_id} = response;

            setSessionId(session_id);

            const newSession: SessionInfo = {
                id: session_id,
                title: `📊 ${file.name.split('.')[0]}`,
                preview: userMessage?.trim() || "Fichier uploadé",
                lastActivity: new Date().toISOString(),
                messageCount: 2
            };

            await financeAgentService.saveSession(newSession);
            await loadSessions();

            if (userMessage && userMessage.trim()) {
                setThinking(true);
                try {
                    const chatResponse = await financeAgentService.sendMessage(userMessage.trim(), session_id);
                    const {result} = chatResponse;

                    setMessages(prev => [
                        ...prev,
                        {
                            role: "assistant",
                            content: result.response || "Analyse effectuée avec succès.",
                            kpis: result.kpis || undefined,
                            pdfUrl: result.pdf_url || undefined,
                            timestamp: new Date(),
                        },
                    ]);
                } catch (chatError: any) {
                    setMessages(prev => [
                        ...prev,
                        {
                            role: "assistant",
                            content: `⚠️ Erreur lors de l'analyse: ${chatError.message}`,
                            timestamp: new Date(),
                        },
                    ]);
                } finally {
                    setThinking(false);
                }
            } else {
                setMessages(prev => [
                    ...prev,
                    {
                        role: "assistant",
                        content: `✅ ${file.name} chargé avec succès !\n\nJe peux maintenant analyser vos données. Posez-moi vos questions ou demandez un rapport complet.`,
                        timestamp: new Date(),
                    },
                ]);
            }
        } catch (error: any) {
            const errorMsg = error.message || "Format de fichier non supporté. Utilisez Excel (.xlsx, .xls) ou CSV.";
            setMessages(prev => [...prev, {
                role: "assistant",
                content: `❌ Erreur d'upload\n\n${errorMsg}`,
                timestamp: new Date(),
            }]);
        } finally {
            setUploading(false);
            setFile(null);
        }
    };

    const sendMessage = async () => {
        if ((!input.trim() && !file) || uploading || thinking) return;

        if (file) {
            await handleFileUpload(input.trim());
            setInput("");
            return;
        }

        if (!sessionId) {
            setMessages(prev => [...prev, {
                role: "assistant",
                content: "📁 Importez d'abord un fichier\n\nPour commencer l'analyse, veuillez uploader un document financier (Excel ou CSV).",
                timestamp: new Date(),
            }]);
            return;
        }

        const userMsg = input.trim();
        setMessages(prev => [...prev, {
            role: "user",
            content: userMsg,
            timestamp: new Date(),
        }]);
        setInput("");
        setThinking(true);

        try {
            const response = await financeAgentService.sendMessage(userMsg, sessionId);
            const {result} = response;

            let content = result.response || "Analyse complétée avec succès.";
            if (result.pdf_url) {
                content = "🎉 Rapport PDF généré !\n\nVotre analyse détaillée est prête au téléchargement.";
            }

            setMessages(prev => [
                ...prev,
                {
                    role: "assistant",
                    content: content,
                    kpis: result.kpis || undefined,
                    pdfUrl: result.pdf_url || undefined,
                    timestamp: new Date(),
                },
            ]);
        } catch (error: any) {
            const errorMsg = error.message || "Service temporairement indisponible. Veuillez réessayer.";
            setMessages(prev => [...prev, {
                role: "assistant",
                content: `❌ Erreur de connexion\n\n${errorMsg}`,
                timestamp: new Date(),
            }]);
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
            setFile(selectedFile);
            e.target.value = '';
        }
    };

    const downloadPDF = async (pdfUrl: string) => {
        try {
            const date = new Date();
            const formattedDate = date.toISOString().split('T')[0];
            const customFileName = `Rapport_Finance_Intelligence_${formattedDate}.pdf`;

            const link = document.createElement('a');
            link.href = pdfUrl;
            link.download = customFileName;
            link.target = '_blank';
            link.style.display = 'none';

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (error) {
            console.error("Erreur de téléchargement:", error);
            window.open(pdfUrl, '_blank', 'noopener,noreferrer');
        }
    };

    const resetFileInput = () => {
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setFile(null);
    };

    return (
        <div
            className="h-[calc(100vh-var(--header-height)-var(--footer-height))] bg-gradient-to-br from-slate-50 via-blue-50/30 to-emerald-50/30 text-gray-900 overflow-hidden">
            {/* CONTENEUR CENTRAL - PLUS RESPONSIVE, MOINS DE MARGE */}
            <div
                className="h-full mx-auto px-2 sm:px-3 lg:px-4 xl:px-6 2xl:px-8 flex flex-col lg:flex-row gap-3 lg:gap-4 max-w-none">

                {/* SIDEBAR HISTORIQUE - RESPONSIVE */}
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
                                <History className="w-4 h-4 text-emerald-600"/>
                                Sessions
                            </h2>
                        </div>
                        <p className="text-xs text-gray-600 font-medium">Vos analyses</p>
                    </div>

                    <div
                        ref={historyScrollRef}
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
                            className="w-full p-3 bg-gradient-to-r from-emerald-500/90 to-cyan-500/90 hover:from-emerald-600 hover:to-cyan-600 text-white rounded-xl font-semibold text-sm transition-all duration-200 shadow-sm hover:shadow-md hover:-translate-y-0.5 flex items-center justify-center gap-2 group"
                        >
                            <Zap className="w-3 h-3 group-hover:scale-110 transition-transform"/>
                            Nouvelle
                        </button>

                        {sessions.length === 0 ? (
                            <div className="text-center text-gray-500 py-6">
                                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50"/>
                                <p className="text-xs font-medium">Aucune session</p>
                            </div>
                        ) : (
                            sessions.map((session) => (
                                <button
                                    key={session.id}
                                    onClick={() => loadSession(session.id)}
                                    className={`w-full p-3 text-left rounded-xl border text-sm transition-all duration-200 group hover:shadow-md hover:-translate-y-0.5 ${
                                        sessionId === session.id
                                            ? "bg-gradient-to-r from-emerald-50 to-cyan-50 border-emerald-300 shadow-sm"
                                            : "bg-white/70 border-gray-200/30 hover:bg-gray-50/80"
                                    }`}
                                >
                                    <div className="flex items-start justify-between mb-1">
                                        <div
                                            className="font-semibold text-gray-800 truncate flex-1 pr-2 text-xs">{session.title}</div>
                                        <div className={`w-1.5 h-1.5 rounded-full ml-1 flex-shrink-0 ${
                                            sessionId === session.id ? 'bg-emerald-500' : 'bg-gray-300'
                                        }`}/>
                                    </div>
                                    <div className="text-gray-600 text-xs line-clamp-1 mb-2">{session.preview}</div>
                                    <div className="flex justify-between items-center text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <MessageSquare className="w-2.5 h-2.5"/>
                        {session.messageCount}
                    </span>
                                        <span
                                            className="font-mono text-[10px]">{formatDateShort(session.lastActivity)}</span>
                                    </div>
                                </button>
                            ))
                        )}
                    </div>
                </div>

                {/* ZONE CHAT PRINCIPALE - PLUS RESPONSIVE */}
                <div
                    className="flex-1 lg:min-w-0 flex flex-col bg-white/95 backdrop-blur-2xl rounded-2xl border border-gray-200/30 shadow-2xl overflow-hidden lg:flex-1">

                    {/* HEADER SIMPLIFIÉ SANS BOUTON RETOUR */}
                    <div
                        className="sticky top-0 z-10 bg-white/95 backdrop-blur-xl border-b border-gray-200/30 px-4 sm:px-6 lg:px-6 xl:px-8 py-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div
                                    className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-cyan-600 rounded-full flex items-center justify-center shadow-lg flex-shrink-0">
                                    <TrendingUp className="w-5 h-5 text-white"/>
                                </div>

                                <div className="min-w-0 flex-1">
                                    <h1 className="text-xl font-bold bg-gradient-to-r from-gray-900 to-gray-700 bg-clip-text text-transparent truncate">
                                        FinanceBot🤖
                                    </h1>
                                    <div className="text-sm text-gray-600 mt-1 flex items-center gap-1.5">
                                        <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                                        {showHistory ? 'Gestion des sessions' : (sessionId ? 'Session active' : 'Prêt à analyser')}
                                    </div>
                                </div>
                            </div>
                            <div className="text-sm text-gray-500 font-medium flex-shrink-0">
                                {formatDate(new Date())}
                            </div>
                        </div>
                    </div>

                    {/* Zone des messages */}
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
                        `}</style>

                        {loadingHistory ? (
                            <div className="flex justify-center items-center h-full">
                                <div className="flex flex-col items-center gap-4 text-gray-600">
                                    <Loader2 className="w-8 h-8 animate-spin text-emerald-600"/>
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
                                        <div
                                            className={`max-w-4xl w-full ${msg.role === "user" ? "max-w-2xl lg:max-w-3xl" : "max-w-4xl"}`}>

                                            {/* Messages utilisateur */}
                                            {msg.role === "user" && msg.content && !msg.file && (
                                                <div className="flex justify-end">
                                                    <div
                                                        className="bg-gray-900 text-white px-4 sm:px-6 py-3 rounded-2xl rounded-tr-sm max-w-2xl lg:max-w-3xl">
                                                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Fichier uploadé */}
                                            {msg.file && (
                                                <div className="flex justify-end max-w-2xl lg:max-w-3xl">
                                                    <div
                                                        className="bg-gray-100 rounded-2xl p-4 border border-gray-200/30 w-full max-w-2xl lg:max-w-3xl">
                                                        <div className="flex items-center gap-3">
                                                            <FileSpreadsheet
                                                                className="w-5 h-5 text-gray-600 flex-shrink-0"/>
                                                            <div className="flex-1 min-w-0">
                                                                <p className="font-medium text-sm text-gray-900 truncate">{msg.file.name}</p>
                                                                <p className="text-xs text-gray-500 mt-0.5">
                                                                    {(msg.file.size / 1024 / 1024).toFixed(1)} MB
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Messages assistant */}
                                            {msg.role === "assistant" && (
                                                <div className="flex justify-start">
                                                    <div
                                                        className="bg-gray-50 border border-gray-200/30 rounded-2xl rounded-tl-sm px-4 sm:px-6 py-5 max-w-4xl w-full shadow-sm relative overflow-hidden group">
                                                        {msg.content && (
                                                            <div
                                                                className="text-sm leading-relaxed whitespace-pre-wrap text-gray-800">
                                                                {msg.content.split('\n').map((line, idx) => (
                                                                    <div key={idx} className="mb-2 last:mb-0">
                                                                        {line}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}

                                                        {/* KPIs */}
                                                        {msg.kpis && (
                                                            <div className="mt-6 pt-6 border-t border-gray-200/30">
                                                                <div
                                                                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                                                    {Object.entries(msg.kpis).map(([key, value]) => (
                                                                        <div
                                                                            key={key}
                                                                            className="group relative p-4 bg-white rounded-xl border border-gray-200/30 hover:border-emerald-300/50 hover:shadow-sm transition-all duration-200"
                                                                        >
                                                                            <div
                                                                                className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-cyan-500/5 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-200"></div>
                                                                            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">
                                                                                {key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                                                            </p>
                                                                            <p className="text-2xl font-bold text-gray-900">
                                                                                {typeof value === "number"
                                                                                    ? key.includes("percent") || key.includes("margin")
                                                                                        ? `${value.toFixed(1)}%`
                                                                                        : `$${value.toLocaleString("fr-FR")}`
                                                                                    : value}
                                                                            </p>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Bouton PDF */}
                                                        {msg.pdfUrl && (
                                                            <div className="mt-6 flex justify-center">
                                                                <button
                                                                    onClick={() => downloadPDF(msg.pdfUrl!)}
                                                                    className="group inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-cyan-600 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all duration-200"
                                                                >
                                                                    <Download
                                                                        className="w-4 h-4 group-hover:-translate-y-0.5 transition-transform"/>
                                                                    <span>Télécharger le rapport PDF</span>
                                                                </button>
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
                                        <div
                                            className="bg-gray-50 border border-gray-200/30 rounded-2xl rounded-tl-sm px-4 sm:px-6 py-5 max-w-4xl w-full shadow-sm">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className="flex items-center justify-center w-8 h-8 bg-emerald-100 rounded-full">
                                                    <Loader2 className="w-5 h-5 text-emerald-600 animate-spin"/>
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-gray-800">
                                                        {uploading ? "Traitement de votre fichier..." : "Analyse en cours..."}
                                                    </p>
                                                    <p className="text-sm text-gray-500 mt-1">
                                                        {uploading ? "Votre fichier est en cours d'upload" : "Je prépare votre analyse financière"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Input - PLUS RESPONSIVE */}
                    <div
                        className="sticky bottom-0 z-20 bg-white/95 backdrop-blur-xl border-t border-gray-200/30 px-4 sm:px-6 lg:px-6 xl:px-8 py-6">
                        {file && (
                            <div
                                className="mb-6 p-4 bg-gray-50 rounded-2xl border border-gray-200/30 flex items-center justify-between">
                                <div className="flex items-center gap-3 flex-1">
                                    <FileSpreadsheet className="w-5 h-5 text-gray-600"/>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium text-sm text-gray-900 truncate">{file.name}</p>
                                        <p className="text-xs text-gray-500">Prêt à analyser</p>
                                    </div>
                                </div>
                                <button
                                    onClick={resetFileInput}
                                    className="p-2 hover:bg-red-100 rounded-xl transition-all duration-200"
                                >
                                    <X className="w-4 h-4 text-red-500"/>
                                </button>
                            </div>
                        )}

                        <div className="flex items-end gap-3 max-w-5xl mx-auto w-full">
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="p-3 rounded-2xl bg-gray-100 hover:bg-gray-200 border border-gray-300/30 transition-all duration-200 hover:scale-105 disabled:opacity-50 flex-shrink-0"
                            >
                                <Paperclip className="w-5 h-5 text-gray-600"/>
                            </button>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                className="hidden"
                                onChange={handleFileChange}
                            />

                            <div className="flex-1 relative min-w-0">
                                <input
                                    type="text"
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyPress={handleKeyPress}
                                    placeholder={sessionId ?
                                        "Posez votre question sur vos finances..." :
                                        "Commencez par importer un fichier Excel ou CSV"
                                    }
                                    className="w-full bg-gray-100 border border-gray-300/30 rounded-2xl px-5 py-4 pr-12 text-sm focus:outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100/50 focus:bg-white transition-all duration-200 placeholder-gray-500 resize-none"
                                />
                            </div>

                            <button
                                onClick={sendMessage}
                                disabled={uploading || thinking || (!input.trim() && !file)}
                                className="p-3 rounded-2xl bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 disabled:hover:bg-gray-300 text-white transition-all duration-200 hover:scale-105 disabled:scale-100 flex-shrink-0 group"
                            >
                                {uploading || thinking ? (
                                    <Loader2 className="w-5 h-5 animate-spin"/>
                                ) : (
                                    <Send className="w-5 h-5 group-hover:rotate-12 transition-transform duration-200"/>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FinanceAgentInterface;