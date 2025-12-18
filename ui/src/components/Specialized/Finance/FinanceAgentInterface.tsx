import React, { useEffect, useRef, useState } from "react";
import {
    Download,
    FileSpreadsheet,
    Loader2,
    Plus,
    X,
    Send,
    Trash2,
    Clock,
    TrendingUp,
    Paperclip
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { financeAgentService } from "../../../api/finance";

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

const extractPdfUrlFromContent = (content?: string): string | null => {
    if (!content) return null;
    const match = content.match(/\((https?:\/\/[^\s)]+\.pdf[^\s)]*)\)/i);
    if (match) return match[1];
    const plain = content.match(/(https?:\/\/[^\s]+\.pdf[^\s]*)/i);
    if (plain) return plain[1];
    return null;
};

export default function FinanceAgentInterface() {
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "assistant",
            content: "Bienvenue dans **Finance Intelligence Pro**\n\nJe suis votre assistant IA spécialisé dans l'analyse financière. Envoyez-moi vos documents et je vous fournirai :\n\n• Analyse complète des ratios financiers\n• Détection des risques en temps réel\n• Recommandations stratégiques personnalisées\n• Rapport PDF professionnel généré automatiquement\n\n*Formats acceptés : Excel (.xlsx, .xls), CSV*",
            timestamp: new Date(),
        },
    ]);
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [thinking, setThinking] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, uploading]);

    useEffect(() => {
        loadSessions();
    }, []);

    const loadSessions = async () => {
        try {
            const sessionList = await financeAgentService.getSessions();
            setSessions(sessionList);
        } catch (error) {
            console.log("Erreur chargement sessions:", error);
        }
    };

    const formatDateShort = (date: string) => {
        return new Intl.DateTimeFormat('fr-FR', {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        }).format(new Date(date));
    };

    const loadSession = async (sessionIdToLoad: string) => {
        if (sessionIdToLoad === "new") {
            setSessionId(null);
            setMessages([{
                role: "assistant",
                content: "Prêt à analyser vos données financières ! Importez votre premier fichier pour commencer.",
                timestamp: new Date(),
            }]);
            return;
        }

        try {
            const history = await financeAgentService.getHistory(sessionIdToLoad);
            const formattedMessages: Message[] = history.messages.map(msg => ({
                role: msg.role as "user" | "assistant",
                content: msg.content,
                kpis: msg.kpis,
                pdfUrl: msg.pdf_url,
                timestamp: new Date(),
            }));
            setMessages(formattedMessages.length > 0 ? formattedMessages : [{ role: "assistant", content: "Session chargée", timestamp: new Date() }]);
            setSessionId(sessionIdToLoad);
        } catch {
            setMessages([{ role: "assistant", content: "Session introuvable.", timestamp: new Date() }]);
            setSessionId(null);
        }
    };

    const downloadPDF = async (pdfUrl?: string | null) => {
        if (!pdfUrl) return;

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
            const { session_id } = response;

            setSessionId(session_id);

            const newSession: SessionInfo = {
                id: session_id,
                title: `${file.name.split('.')[0]}`,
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
                    const { result } = chatResponse;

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
                            content: `Erreur lors de l'analyse: ${chatError.message}`,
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
                        content: `${file.name} chargé avec succès !\n\nJe peux maintenant analyser vos données. Posez-moi vos questions ou demandez un rapport complet.`,
                        timestamp: new Date(),
                    },
                ]);
            }
        } catch (error: any) {
            const errorMsg = error.message || "Format de fichier non supporté. Utilisez Excel (.xlsx, .xls) ou CSV.";
            setMessages(prev => [...prev, {
                role: "assistant",
                content: `Erreur d'upload\n\n${errorMsg}`,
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
                content: "Importez d'abord un fichier\n\nPour commencer l'analyse, veuillez uploader un document financier (Excel ou CSV).",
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
            const { result } = response;

            let content = result.response || "Analyse complétée avec succès.";
            if (result.pdf_url) {
                content = "Rapport PDF généré !\n\nVotre analyse détaillée est prête au téléchargement.";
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
                content: `Erreur de connexion\n\n${errorMsg}`,
                timestamp: new Date(),
            }]);
        } finally {
            setThinking(false);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            e.target.value = '';
        }
    };

    const resetFileInput = () => {
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const createNewConversation = () => {
        setSessionId(null);
        setMessages([{
            role: "assistant",
            content: "Prêt à analyser vos données financières ! Importez votre premier fichier pour commencer.",
            timestamp: new Date(),
        }]);
    };

    const confirmDelete = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setDeleteCandidate(id);
    };

    const performDelete = async () => {
        if (!deleteCandidate) return;
        try {
            const updated = sessions.filter(s => s.id !== deleteCandidate);
            localStorage.setItem("finance_sessions", JSON.stringify(updated));
            setSessions(updated);
            if (sessionId === deleteCandidate) createNewConversation();
        } catch (error) {
            console.error("Erreur suppression:", error);
        } finally {
            setDeleteCandidate(null);
        }
    };

    return (
        <>
            <style jsx global>{`
                * { scrollbar-width: thin; scrollbar-color: rgba(0,0,0,0.4) transparent; }
                *::-webkit-scrollbar { width: 8px; }
                *::-webkit-scrollbar-track { background: transparent; }
                *::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.4); border-radius: 4px; }
                *::-webkit-scrollbar-thumb:hover { background: rgba(0,0,0,0.6); }
            `}</style>

            <div className="h-screen bg-gray-100 p-6 flex gap-8">
                {/* CARD HISTORIQUE - MODIFIÉ */}
                <div className={`w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-6 left-6 z-30 transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
                    <div className="p-5 border-b border-gray-200">
                        <button onClick={createNewConversation} className="w-full py-3 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-700 hover:to-cyan-700 text-white font-medium rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-md">
                            <Plus size={18} /> Nouvelle analyse
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {sessions.map(s => (
                            <div key={s.id} onClick={() => loadSession(s.id)}
                                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${sessionId === s.id ? "bg-emerald-50 border-emerald-300 shadow-sm" : "bg-gray-50 border-transparent hover:bg-gray-100 hover:border-gray-300"}`}>
                                <button onClick={(e) => confirmDelete(s.id, e)}
                                    className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-100 rounded-lg transition">
                                    <Trash2 size={15} className="text-gray-500" />
                                </button>
                                <div className="flex items-start gap-3 pr-10">
                                    <TrendingUp className="text-emerald-600 mt-1 flex-shrink-0" size={18} />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-medium text-gray-900 truncate">{s.title}</p>
                                        <p className="text-xs text-gray-500 mt-1 truncate">{s.preview}</p>
                                        <p className="text-xs text-gray-400 mt-1 flex items-center gap-1"><Clock size={11} /> {formatDateShort(s.lastActivity)}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {sessions.length === 0 && <p className="text-center text-gray-400 py-10 text-sm">Aucune analyse</p>}
                    </div>
                </div>

                {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}

                {/* CARD CHAT - MODIFIÉ */}
                <div className="flex-1 bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-6 md:p-8">
                        <div className="max-w-3xl mx-auto space-y-6 w-full">
                            {messages.map((msg, i) => {
                                const pdfLink = msg.pdfUrl || extractPdfUrlFromContent(msg.content);
                                return (
                                    <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                        <div className={`max-w-full md:max-w-2xl px-4 md:px-6 py-4 rounded-2xl shadow-md ${msg.role === "user" ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white" : "bg-gray-50 border border-gray-200 text-gray-800"}`}>
                                            {msg.content && (
                                                <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                        {msg.content.replace(/\[.*\]\(https?:\/\/[^\s)]+\.pdf[^\s)]*\)/gi, '')}
                                                    </ReactMarkdown>
                                                </div>
                                            )}

                                            {msg.file && (
                                                <div className="mt-3 flex items-center gap-2 text-white">
                                                    <FileSpreadsheet size={16} className="flex-shrink-0" />
                                                    <span className="font-medium truncate">{msg.file.name}</span>
                                                </div>
                                            )}

                                            {msg.kpis && (
                                                <div className="mt-4 pt-4 border-t border-white/30">
                                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                                        {Object.entries(msg.kpis).map(([k, v]) => (
                                                            <div key={k} className="bg-white/10 rounded-xl p-3 text-center">
                                                                <p className="text-xs opacity-80 truncate">{k.replace(/_/g, " ")}</p>
                                                                <p className="text-lg font-bold text-white">
                                                                    {typeof v === "number" ? (k.includes("percent") ? `${v.toFixed(1)}%` : v.toLocaleString()) : v}
                                                                </p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {pdfLink && (
                                                <div className="mt-4 pt-4 border-t border-white/30 text-center">
                                                    <button onClick={() => downloadPDF(pdfLink)}
                                                        className="inline-flex items-center gap-2 px-4 md:px-5 py-2.5 bg-white text-emerald-600 rounded-xl font-medium hover:bg-gray-100 transition">
                                                        <Download size={18} /> Télécharger le rapport PDF
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {(thinking || uploading) && (
                                <div className="flex justify-start">
                                    <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                                        <div className="flex items-center gap-4">
                                            <div className="flex space-x-2">
                                                {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                                            </div>
                                            <span className="text-gray-600">
                                                {uploading ? "Traitement du fichier..." : "Analyse en cours..."}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                    </div>

                    {/* INPUT - MODIFIÉ */}
                    <div className="border-t border-gray-200 p-6 bg-gray-50/50">
                        <div className="max-w-3xl mx-auto w-full">
                            <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} accept=".xlsx,.xls,.csv" />

                            {file && (
                                <div className="mb-4 p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between shadow-sm">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <FileSpreadsheet className="text-emerald-600 flex-shrink-0" size={20} />
                                        <div className="min-w-0">
                                            <p className="font-medium text-gray-900 truncate">{file.name}</p>
                                            <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(1)} Mo</p>
                                        </div>
                                    </div>
                                    <button onClick={resetFileInput} className="p-2 hover:bg-red-50 rounded-lg transition flex-shrink-0">
                                        <X className="w-5 h-5 text-red-500" />
                                    </button>
                                </div>
                            )}

                            <div className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-emerald-500 focus-within:shadow-emerald-200 transition-all flex items-center min-w-0">
                                <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                                    className="mx-4 p-3 text-gray-600 hover:bg-gray-100 rounded-xl transition flex-shrink-0">
                                    {uploading ? <Loader2 className="animate-spin" size={22} /> : <Paperclip size={22} />}
                                </button>

                                <textarea
                                    ref={textareaRef}
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                            e.preventDefault();
                                            sendMessage();
                                        }
                                    }}
                                    placeholder={sessionId ? "Posez votre question sur vos finances..." : "Commencez par importer un fichier Excel ou CSV"}
                                    className="flex-1 py-5 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 min-w-0"
                                    rows={1}
                                    style={{ minHeight: "60px", maxHeight: "160px" }}
                                />

                                <button onClick={sendMessage} disabled={uploading || thinking || (!input.trim() && !file)}
                                    className={`mx-4 p-3 rounded-xl transition-all flex-shrink-0 ${input.trim() || file ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white hover:from-emerald-700 hover:to-cyan-700 shadow-lg" : "bg-gray-300 text-gray-500"}`}>
                                    <Send size={22} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* MODALE SUPPRESSION */}
            {deleteCandidate && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
                        <div className="flex items-center gap-3 mb-4">
                            <Trash2 className="w-6 h-6 text-red-500" />
                            <h3 className="text-lg font-semibold">Supprimer cette analyse ?</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-6">Cette action est irréversible.</p>
                        <div className="flex justify-end gap-3">
                            <button onClick={() => setDeleteCandidate(null)} className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition">
                                Annuler
                            </button>
                            <button onClick={performDelete} className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition">
                                Supprimer
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}