import React, { useState, useRef, useEffect } from "react";
import { 
    FiSend, FiMenu, FiPlus, FiTrash2, FiPaperclip, FiLoader, FiFileText, FiCheckCircle
} from "react-icons/fi";
import { uploadDocument, askQuestion, getStoredConversations, saveConversations, deleteConversation, type Message, type Conversation } from "../../../api/smartdocs";

const SmartDocsChat: React.FC = () => {
    const [currentConversation, setCurrentConversation] = useState<Conversation | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [uploadSuccess, setUploadSuccess] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesContainerRef = useRef<HTMLDivElement>(null);

    const [conversations, setConversations] = useState<Conversation[]>(getStoredConversations());

    useEffect(() => { saveConversations(conversations); }, [conversations]);

    useEffect(() => {
        if (!currentConversation && conversations.length === 0) {
            setMessages([{
                role: "assistant",
                content: "Bonjour ! Je suis **Smart Docs**.\n\nEnvoyez-moi un document PDF pour commencer."
            }]);
        }
    }, [currentConversation, conversations]);

    useEffect(() => {
        if (messagesContainerRef.current) {
            const { scrollHeight, clientHeight, scrollTop } = messagesContainerRef.current;
            if (scrollTop > scrollHeight - clientHeight - 150) {
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
            }
        }
    }, [messages, isLoading]);

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || file.type !== "application/pdf" || file.size > 10 * 1024 * 1024) {
            setError("PDF uniquement • max 10 Mo");
            return;
        }

        setUploading(true);
        setError(null);

        // Message uploadé → SEULEMENT le nom + petite icône PDF (pas de "Analyse en cours")
        const userMessage: Message = {
            role: "user",
            content: `<div class="flex items-center gap-2 text-white">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                </svg>
                <span class="font-medium truncate">${file.name}</span>
            </div>`
        };

        setMessages([userMessage]);

        try {
            const response = await uploadDocument(file);
            if (!response.session_id) throw new Error();

            const successMessage: Message = {
                role: "assistant",
                content: "Document analysé avec succès !\n\nJe peux maintenant répondre à toutes vos questions."
            };

            const newConv: Conversation = {
                id: Date.now().toString(),
                sessionId: response.session_id,
                title: file.name.replace(".pdf", "").replace(/_/g, " "),
                date: new Date().toLocaleDateString("fr-FR", { month: "short", day: "numeric" }),
                preview: file.name,
                messages: [userMessage, successMessage]
            };

            setConversations(prev => [newConv, ...prev]);
            setCurrentConversation(newConv);
            setMessages([userMessage, successMessage]);
            setUploadSuccess(true);
        } catch {
            setMessages([{
                role: "assistant",
                content: "Erreur lors du traitement du document. Veuillez réessayer."
            }]);
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleSend = async () => {
        if (!input.trim() || isLoading || !currentConversation?.sessionId) return;
        const userMsg: Message = { role: "user", content: input };
        setMessages(prev => [...prev, userMsg]);
        setInput(""); setIsLoading(true);

        try {
            const res = await askQuestion(currentConversation.sessionId, input);
            setMessages(prev => [...prev, { role: "assistant", content: res.result }]);
        } catch {
            setMessages(prev => [...prev, { role: "assistant", content: "Erreur de réponse du serveur." }]);
        } finally {
            setIsLoading(false);
        }
    };

    const startNewConversation = () => {
        setCurrentConversation(null);
        setMessages([{ role: "assistant", content: "Bonjour ! Je suis **Smart Docs**.\n\nEnvoyez-moi un document PDF pour commencer." }]);
        setSidebarOpen(false);
        setError(null);
        setUploadSuccess(false);
    };

    const isChatActive = currentConversation?.sessionId && uploadSuccess;

    return (
        <>
            {/* Scrollbar noire fine partout */}
            <style>{`
                * { scrollbar-width: thin; scrollbar-color: rgba(0,0,0,0.4) transparent; }
                *::-webkit-scrollbar { width: 8px; }
                *::-webkit-scrollbar-track { background: transparent; }
                *::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.4); border-radius: 4px; }
                *::-webkit-scrollbar-thumb:hover { background: rgba(0,0,0,0.6); }
            `}</style>

            <div className="h-screen bg-gray-100 p-6 flex gap-8">
                {/* CARD HISTORIQUE */}
                <div className={`w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-6 left-6 z-30 transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
                    <div className="p-5 border-b border-gray-200">
                        <button onClick={startNewConversation} className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-md">
                            <FiPlus size={18} /> Nouvelle conversation
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {conversations.map(conv => (
                            <div key={conv.id} onClick={() => { setCurrentConversation(conv); setMessages(conv.messages); setSidebarOpen(false); setUploadSuccess(!!conv.sessionId); }}
                                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${currentConversation?.id === conv.id ? "bg-indigo-50 border-indigo-300 shadow-sm" : "bg-gray-50 border-transparent hover:bg-gray-100 hover:border-gray-300"}`}>
                                <button onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id); setConversations(prev => prev.filter(c => c.id !== conv.id)); if (currentConversation?.id === conv.id) startNewConversation(); }}
                                    className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-red-100 rounded-lg transition">
                                    <FiTrash2 size={15} className="text-red-500" />
                                </button>
                                <div className="flex items-start gap-3 pr-10">
                                    {conv.sessionId ? <FiCheckCircle className="text-green-500 mt-1 flex-shrink-0" size={18} /> : <FiFileText className="text-gray-400 mt-1 flex-shrink-0" size={18} />}
                                    <div className="min-w-0 flex-1">
                                        <p className="font-medium text-gray-900 truncate">{conv.title}</p>
                                        <p className="text-xs text-gray-500 mt-1">{conv.date}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {conversations.length === 0 && <p className="text-center text-gray-400 py-10 text-sm">Aucune conversation</p>}
                    </div>
                </div>

                {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}

                {/* CARD CHAT */}
                <div className="flex-1 bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
                    {error && (
                        <div className="mx-6 mt-6 bg-red-50 border border-red-200 text-red-700 px-5 py-4 rounded-2xl flex items-center justify-between shadow-sm">
                            <div className="flex items-center gap-3"><span className="font-medium">{error}</span></div>
                            <button onClick={() => setError(null)} className="text-red-600 hover:text-red-800">×</button>
                        </div>
                    )}

                    <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-6 md:p-8">
                        <div className="max-w-3xl mx-auto space-y-6 w-full">
                            {messages.map((msg, i) => (
                                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                    <div className={`max-w-full md:max-w-2xl px-4 md:px-6 py-4 rounded-2xl shadow-md ${msg.role === "user" ? "bg-indigo-600 text-white" : "bg-gray-50 border border-gray-200 text-gray-800"}`}>
                                        <div className="text-sm leading-relaxed whitespace-pre-wrap break-words" dangerouslySetInnerHTML={{ __html: msg.content.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>') }} />
                                    </div>
                                </div>
                            ))}

                            {isLoading && (
                                <div className="flex justify-start">
                                    <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                                        <div className="flex items-center gap-4">
                                            <div className="flex space-x-2">
                                                {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                                            </div>
                                            <span className="text-gray-600">Réponse en cours...</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                    </div>

                    {/* INPUT */}
                    <div className="border-t border-gray-200 p-6 bg-gray-50/50">
                        <div className="max-w-3xl mx-auto w-full">
                            <input type="file" ref={fileInputRef} className="hidden" accept=".pdf" onChange={handleFileUpload} />
                            <div className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-indigo-500 focus-within:shadow-indigo-200 transition-all flex items-center min-w-0">
                                <button onClick={() => fileInputRef.current?.click()} disabled={uploading || isLoading} className="mx-4 p-3 text-gray-600 hover:bg-gray-100 rounded-xl transition flex-shrink-0">
                                    {uploading ? <FiLoader className="animate-spin" size={22} /> : <FiPaperclip size={24} />}
                                </button>

                                <textarea
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSend())}
                                    placeholder={isChatActive ? "Posez votre question..." : "Envoyez un PDF pour commencer..."}
                                    className="flex-1 py-5 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 min-w-0"
                                    rows={1}
                                    style={{ minHeight: "60px", maxHeight: "160px" }}
                                />

                                <button onClick={handleSend} disabled={!input.trim() || isLoading || uploading || !isChatActive}
                                    className={`mx-4 p-3 rounded-xl transition-all flex-shrink-0 ${input.trim() && isChatActive && !isLoading && !uploading ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg" : "bg-gray-300 text-gray-500"}`}>
                                    <FiSend size={22} />
                                </button>
                            </div>
                            <p className="text-center text-xs text-gray-500 mt-4">
                                Entrée pour envoyer • Shift + Entrée pour sauter une ligne
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default SmartDocsChat;