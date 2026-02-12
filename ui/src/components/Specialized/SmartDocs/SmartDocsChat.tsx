import React, {useEffect, useMemo, useRef, useState} from "react";
import {FiCheckCircle, FiFileText, FiLoader, FiPaperclip, FiPlus, FiSend, FiTrash2} from "react-icons/fi";
import {
    askQuestion,
    type Conversation,
    deleteConversation,
    getStoredConversations,
    type Message,
    saveConversations,
    uploadDocument
} from "../../../api/smartdocs";

const SmartDocsChat: React.FC = () => {
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const translations = {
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
            enterToSend: "Entrée pour envoyer • Shift + Entrée pour sauter une ligne",
            messageCount: (count: number) =>
                count === 0 ? "Aucun message" : `${count} message${count > 1 ? "s" : ""}`,
        },
        English: {
            welcomeMessage: "Hello! I’m **Smart Docs**.\n\nSend me a PDF document to get started.",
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
            enterToSend: "Enter to send • Shift + Enter for a new line",
            messageCount: (count: number) =>
                count === 0 ? "No messages" : `${count} message${count > 1 ? "s" : ""}`,
        },
        Espagnol: {
            welcomeMessage: "¡Hola! Soy **Smart Docs**.\n\nEnvíame un documento PDF para comenzar.",
            pdfOnlyError: "Solo PDF • máx 10 MB",
            uploadSuccess: "¡Documento analizado con éxito!\n\nAhora puedo responder a todas tus preguntas.",
            uploadError: "Error al procesar el documento. Inténtalo de nuevo.",
            serverError: "Error de respuesta del servidor.",
            newConversation: "Nueva conversación",
            pendingDocument: "Esperando un documento...",
            deleteConfirm: "¿Realmente desea eliminar esta conversación?",
            noMessages: "Ningún mensaje",
            noConversations: "No hay conversaciones",
            responseInProgress: "Respuesta en curso...",
            askQuestion: "Haz tu pregunta...",
            sendPdfPrompt: "Envía un PDF para comenzar...",
            enterToSend: "Enter para enviar • Shift + Enter para una nueva línea",
            messageCount: (count: number) =>
                count === 0 ? "Ningún mensaje" : `${count} mensaje${count !== 1 ? "s" : ""}`,
        },
        Deutsch: {
            welcomeMessage: "Hallo! Ich bin **Smart Docs**.\n\nSenden Sie mir ein PDF, um zu starten.",
            pdfOnlyError: "Nur PDF • max. 10 MB",
            uploadSuccess: "Dokument erfolgreich analysiert!\n\nIch kann jetzt alle Ihre Fragen beantworten.",
            uploadError: "Fehler beim Verarbeiten des Dokuments. Bitte erneut versuchen.",
            serverError: "Fehler bei der Serverantwort.",
            newConversation: "Neue Konversation",
            pendingDocument: "Warten auf ein Dokument...",
            deleteConfirm: "Möchten Sie diese Konversation wirklich löschen?",
            noMessages: "Keine Nachrichten",
            noConversations: "Keine Konversationen",
            responseInProgress: "Antwort wird erstellt...",
            askQuestion: "Stellen Sie Ihre Frage...",
            sendPdfPrompt: "Senden Sie ein PDF, um zu starten...",
            enterToSend: "Enter zum Senden • Shift + Enter für eine neue Zeile",
            messageCount: (count: number) =>
                count === 0 ? "Keine Nachrichten" : `${count} Nachricht${count !== 1 ? "en" : ""}`,
        },
    };

    const t = useMemo(() => {
        return translations[currentLanguage as keyof typeof translations] || translations.Français;
    }, [currentLanguage]);

    const locale = useMemo(() => {
        switch (currentLanguage) {
            case "English":
                return "en-US";
            case "Espagnol":
                return "es-ES";
            case "Deutsch":
                return "de-DE";
            default:
                return "fr-FR";
        }
    }, [currentLanguage]);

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

    // Initialiser les messages si pas de conversation
    useEffect(() => {
        if (!currentConversation && conversations.length === 0) {
            setMessages([{
                role: "assistant",
                content: t.welcomeMessage
            }]);
        }
    }, [currentConversation, conversations, t.welcomeMessage]);

    // Gestion du scroll
    useEffect(() => {
        if (messagesContainerRef.current) {
            const {scrollHeight, clientHeight, scrollTop} = messagesContainerRef.current;
            if (scrollTop > scrollHeight - clientHeight - 150) {
                messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
            }
        }
    }, [messages, isLoading]);

    // Fonction pour mettre à jour une conversation spécifique
    const updateConversationMessages = (conversationId: string, newMessages: Message[]) => {
        setConversations(prev => prev.map(conv =>
            conv.id === conversationId
                ? {...conv, messages: newMessages}
                : conv
        ));

        // Si c'est la conversation courante, mettre à jour aussi
        if (currentConversation?.id === conversationId) {
            setCurrentConversation(prev => prev ? {...prev, messages: newMessages} : null);
        }
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || file.type !== "application/pdf" || file.size > 10 * 1024 * 1024) {
            setError(t.pdfOnlyError);
            return;
        }

        setUploading(true);
        setError(null);

        // Message uploadé - format HTML pour affichage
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

        // Si on a une conversation en cours, on ajoute le message
        if (currentConversation) {
            const newMessages = [...currentConversation.messages, userMessage];
            updateConversationMessages(currentConversation.id, newMessages);
            setMessages(newMessages);
        } else {
            // Sinon, on démarre avec juste le message d'upload
            setMessages([userMessage]);
        }

        try {
            const response = await uploadDocument(file);
            if (!response.session_id) throw new Error();

            const successMessage: Message = {
                role: "assistant",
                content: t.uploadSuccess
            };

            if (currentConversation) {
                // Ajouter le message de succès à la conversation existante
                const finalMessages = [...(currentConversation.messages || []), userMessage, successMessage];
                updateConversationMessages(currentConversation.id, finalMessages);
                setMessages(finalMessages);

                // Mettre à jour la conversation avec le nouveau sessionId si nécessaire
                if (!currentConversation.sessionId) {
                    setConversations(prev => prev.map(conv =>
                        conv.id === currentConversation.id
                            ? {...conv, sessionId: response.session_id}
                            : conv
                    ));
                    setCurrentConversation(prev => prev ? {...prev, sessionId: response.session_id} : null);
                }
            } else {
                // Créer une nouvelle conversation
                const newConv: Conversation = {
                    id: Date.now().toString(),
                    sessionId: response.session_id,
                    title: file.name.replace(".pdf", "").replace(/_/g, " "),
                    date: new Date().toLocaleDateString(locale, {month: "short", day: "numeric"}),
                    preview: file.name,
                    messages: [userMessage, successMessage]
                };

                setConversations(prev => [newConv, ...prev]);
                setCurrentConversation(newConv);
                setMessages([userMessage, successMessage]);
            }

            setUploadSuccess(true);
        } catch {
            const errorMessage: Message = {
                role: "assistant",
                content: t.uploadError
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
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleSend = async () => {
        if (!input.trim() || isLoading || !currentConversation?.sessionId) return;

        const userMsg: Message = {
            role: "user",
            content: input
        };

        // Ajouter immédiatement le message utilisateur à la conversation
        const updatedMessages = [...messages, userMsg];
        updateConversationMessages(currentConversation.id, updatedMessages);
        setMessages(updatedMessages);
        setInput("");
        setIsLoading(true);

        try {
            const res = await askQuestion(currentConversation.sessionId, input);
            const assistantMsg: Message = {
                role: "assistant",
                content: res.result
            };

            // Ajouter la réponse de l'assistant à la conversation
            const finalMessages = [...updatedMessages, assistantMsg];
            updateConversationMessages(currentConversation.id, finalMessages);
            setMessages(finalMessages);
        } catch {
            const errorMsg: Message = {
                role: "assistant",
                content: t.serverError
            };

            const errorMessages = [...updatedMessages, errorMsg];
            updateConversationMessages(currentConversation.id, errorMessages);
            setMessages(errorMessages);
        } finally {
            setIsLoading(false);
        }
    };

    const startNewConversation = () => {
        const newConv: Conversation = {
            id: Date.now().toString(),
            sessionId: "",
            title: t.newConversation,
            date: new Date().toLocaleDateString(locale, {month: "short", day: "numeric"}),
            preview: t.pendingDocument,
            messages: [{
                role: "assistant",
                content: t.welcomeMessage
            }]
        };

        setConversations(prev => [newConv, ...prev]);
        setCurrentConversation(newConv);
        setMessages(newConv.messages);
        setSidebarOpen(false);
        setError(null);
        setUploadSuccess(false);
    };

    const loadConversation = (conv: Conversation) => {
        setCurrentConversation(conv);
        setMessages(conv.messages);
        setSidebarOpen(false);
        setUploadSuccess(!!conv.sessionId);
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

            <div className="h-screen p-6 flex gap-8">
                {/* CARD HISTORIQUE */}
                <div
                    className={`w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-6 left-6 z-30 transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
                    <div className="p-5 border-b border-gray-200">
                        <button onClick={startNewConversation}
                                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-md">
                            <FiPlus size={18}/> {t.newConversation}
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {conversations.map(conv => (
                            <div key={conv.id} onClick={() => loadConversation(conv)}
                                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${currentConversation?.id === conv.id ? "bg-indigo-50 border-indigo-300 shadow-sm" : "bg-gray-50 border-transparent hover:bg-gray-100 hover:border-gray-300"}`}>
                                <button onClick={(e) => handleDeleteConversation(conv.id, e)}
                                        className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-red-100 rounded-lg transition">
                                    <FiTrash2 size={15} className="text-red-500"/>
                                </button>
                                <div className="flex items-start gap-3 pr-10">
                                    {conv.sessionId ?
                                        <FiCheckCircle className="text-green-500 mt-1 flex-shrink-0" size={18}/> :
                                        <FiFileText className="text-gray-400 mt-1 flex-shrink-0" size={18}/>}
                                    <div className="min-w-0 flex-1">
                                        <p className="font-medium text-gray-900 truncate">{conv.title}</p>
                                        <p className="text-xs text-gray-500 mt-1">{conv.date}</p>
                                        <p className="text-xs text-gray-400 mt-1 truncate">
                                            {t.messageCount(conv.messages.length)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {conversations.length === 0 &&
                            <p className="text-center text-gray-400 py-10 text-sm">{t.noConversations}</p>}
                    </div>
                </div>

                {sidebarOpen &&
                    <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)}/>}

                {/* CARD CHAT */}
                <div
                    className="flex-1 bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
                    {error && (
                        <div
                            className="mx-6 mt-6 bg-red-50 border border-red-200 text-red-700 px-5 py-4 rounded-2xl flex items-center justify-between shadow-sm">
                            <div className="flex items-center gap-3"><span className="font-medium">{error}</span></div>
                            <button onClick={() => setError(null)} className="text-red-600 hover:text-red-800">×
                            </button>
                        </div>
                    )}

                    <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-6 md:p-8">
                        <div className="max-w-3xl mx-auto space-y-6 w-full">
                            {messages.map((msg, i) => (
                                <div key={i}
                                     className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                    <div
                                        className={`max-w-full md:max-w-2xl px-4 md:px-6 py-4 rounded-2xl shadow-md ${msg.role === "user" ? "bg-indigo-600 text-white" : "bg-gray-50 border border-gray-200 text-gray-800"}`}>
                                        <div className="text-sm leading-relaxed whitespace-pre-wrap break-words"
                                             dangerouslySetInnerHTML={{__html: msg.content.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')}}/>
                                    </div>
                                </div>
                            ))}

                            {isLoading && (
                                <div className="flex justify-start">
                                    <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                                        <div className="flex items-center gap-4">
                                            <div className="flex space-x-2">
                                                {[0, 150, 300].map(d => <div key={d}
                                                                             className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"
                                                                             style={{animationDelay: `${d}ms`}}/>)}
                                            </div>
                                            <span className="text-gray-600">{t.responseInProgress}</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef}/>
                        </div>
                    </div>

                    {/* INPUT */}
                    <div className="border-t border-gray-200 p-6 bg-gray-50/50">
                        <div className="max-w-3xl mx-auto w-full">
                            <input type="file" ref={fileInputRef} className="hidden" accept=".pdf"
                                   onChange={handleFileUpload}/>
                            <div
                                className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-indigo-500 focus-within:shadow-indigo-200 transition-all flex items-center min-w-0">
                                <button onClick={() => fileInputRef.current?.click()} disabled={uploading || isLoading}
                                        className="mx-4 p-3 text-gray-600 hover:bg-gray-100 rounded-xl transition flex-shrink-0">
                                    {uploading ? <FiLoader className="animate-spin" size={22}/> :
                                        <FiPaperclip size={24}/>}
                                </button>

                                <textarea
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSend())}
                                    placeholder={isChatActive ? t.askQuestion : t.sendPdfPrompt}
                                    className="flex-1 py-5 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 min-w-0"
                                    rows={1}
                                    style={{minHeight: "60px", maxHeight: "160px"}}
                                />

                                <button onClick={handleSend}
                                        disabled={!input.trim() || isLoading || uploading || !isChatActive}
                                        className={`mx-4 p-3 rounded-xl transition-all flex-shrink-0 ${input.trim() && isChatActive && !isLoading && !uploading ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg" : "bg-gray-300 text-gray-500"}`}>
                                    <FiSend size={22}/>
                                </button>
                            </div>
                            <p className="text-center text-xs text-gray-500 mt-4">
                                {t.enterToSend}
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default SmartDocsChat;
