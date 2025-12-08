import React, { useState, useRef, useEffect } from "react";
import { 
    FiUpload, FiSend, FiMenu, FiX, 
    FiFileText, FiClock, FiLoader,
    FiTrash2, FiAlertCircle, FiCheckCircle,
    FiMessageSquare, FiPlus, FiPaperclip
} from "react-icons/fi";
import { 
    uploadDocument, 
    askQuestion, 
    getStoredConversations, 
    saveConversations,
    deleteConversation,
    type Message,
    type Conversation 
} from "../../../api/smartdocs";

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

    useEffect(() => {
        testConnection();
    }, []);

    useEffect(() => {
        saveConversations(conversations);
    }, [conversations]);

    const testConnection = async () => {
        try {
            // Test de connexion
        } catch (err) {
            console.error('❌ Backend non accessible:', err);
            setError("Serveur non accessible.");
        }
    };

    const loadConversation = (conv: Conversation) => {
        setCurrentConversation(conv);
        setMessages(conv.messages);
        setSidebarOpen(false);
        setError(null);
        setUploadSuccess(!!conv.sessionId);
    };

    useEffect(() => {
        if (!currentConversation && conversations.length === 0) {
            setMessages([{
                role: "assistant",
                content: "Bonjour ! Je suis **Smart Docs**.\n\nEnvoyez-moi un document PDF pour commencer."
            }]);
        }
    }, [currentConversation, conversations]);

    // Scroll automatique vers le bas quand de nouveaux messages arrivent
    useEffect(() => {
        if (messagesContainerRef.current) {
            const { scrollHeight, clientHeight } = messagesContainerRef.current;
            const maxScrollTop = scrollHeight - clientHeight;
            
            // Scroll seulement si on est proche du bas (comme ChatGPT)
            const currentScrollTop = messagesContainerRef.current.scrollTop;
            const isNearBottom = currentScrollTop >= maxScrollTop - 100;
            
            if (isNearBottom) {
                setTimeout(() => {
                    messagesEndRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "end"
                    });
                }, 50);
            }
        }
    }, [messages, isLoading]);

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (file.type !== 'application/pdf') {
            setError("Veuillez sélectionner un fichier PDF.");
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            setError("Le fichier est trop volumineux (max 10MB).");
            return;
        }

        setUploading(true);
        setError(null);
        setUploadSuccess(false);

        const userMessage: Message = { 
            role: "user", 
            content: `📎 **Document joint : ${file.name}**\n\n_Traitement en cours..._` 
        };
        
        setMessages([userMessage]);

        try {
            const response = await uploadDocument(file);
            
            if (!response.session_id) {
                throw new Error('Aucun session_id reçu du serveur');
            }

            const successMessage: Message = { 
                role: "assistant", 
                content: "✅ **Document analysé avec succès !**\n\nJe peux maintenant répondre à vos questions sur ce document." 
            };

            const newConversation: Conversation = {
                id: Date.now().toString(),
                sessionId: response.session_id,
                title: file.name.replace('.pdf', '').replace(/_/g, ' '),
                date: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
                preview: "Document analysé - Prêt pour les questions",
                messages: [userMessage, successMessage]
            };

            const updatedConversations = [newConversation, ...conversations];
            setConversations(updatedConversations);
            setCurrentConversation(newConversation);
            setMessages([userMessage, successMessage]);
            setUploadSuccess(true);

        } catch (error: any) {
            console.error('❌ Erreur upload:', error);
            const errorMessage = error.response?.data?.detail || error.message || "Erreur lors de l'analyse du document";
            setError(`Échec de l'upload: ${errorMessage}`);
            
            const errorResponse: Message = {
                role: "assistant",
                content: "❌ **Erreur d'analyse**\n\nImpossible de traiter le document. Vérifiez le format et réessayez."
            };
            
            setMessages([errorResponse]);
        } finally {
            setUploading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleSend = async () => {
        if (!input.trim() || isLoading) return;

        if (!currentConversation?.sessionId) {
            setError("Veuillez d'abord uploader un document.");
            return;
        }

        const userMessage: Message = { role: "user", content: input };
        const newMessages = [...messages, userMessage];
        setMessages(newMessages);
        setInput("");
        setIsLoading(true);
        setError(null);

        // Scroll vers le bas immédiatement après l'envoi du message utilisateur
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);

        try {
            const response = await askQuestion(currentConversation.sessionId, input);

            const assistantMessage: Message = { 
                role: "assistant", 
                content: response.result 
            };

            const updatedMessages = [...newMessages, assistantMessage];
            setMessages(updatedMessages);

            const updatedConversation = {
                ...currentConversation,
                messages: updatedMessages,
                preview: input.slice(0, 30) + (input.length > 30 ? "..." : "")
            };

            setCurrentConversation(updatedConversation);
            setConversations(prev => 
                prev.map(conv => 
                    conv.id === currentConversation.id ? updatedConversation : conv
                )
            );

        } catch (error: any) {
            console.error('❌ Erreur ask:', error);
            const errorMessage = error.response?.data?.detail || error.message || "Erreur de communication";
            setError(`Erreur: ${errorMessage}`);
            
            const errorResponse: Message = {
                role: "assistant",
                content: `❌ **Erreur de traitement**\n\n${errorMessage}`
            };
            
            setMessages(prev => [...prev, errorResponse]);
        } finally {
            setIsLoading(false);
        }
    };

    const startNewConversation = () => {
        setCurrentConversation(null);
        setMessages([{
            role: "assistant",
            content: "Bonjour ! Je suis **Smart Docs**.\n\nEnvoyez-moi un document PDF pour commencer."
        }]);
        setSidebarOpen(false);
        setError(null);
        setUploadSuccess(false);
    };

    const handleDeleteConversation = (convId: string, event: React.MouseEvent) => {
        event.stopPropagation();
        if (window.confirm("Supprimer cette conversation ?")) {
            const updatedConversations = deleteConversation(convId);
            setConversations(updatedConversations);
            
            if (currentConversation?.id === convId) {
                startNewConversation();
            }
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const isChatActive = currentConversation?.sessionId && uploadSuccess;

    return (
        <div className="h-[calc(100vh-var(--header-height)-var(--footer-height))] flex bg-gray-50">
            {/* Sidebar */}
            <div className={`
                fixed lg:static inset-y-0 left-0 w-64 bg-white border-r border-gray-200
                transform transition-transform duration-200 ease-out z-20
                ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
                h-full overflow-y-auto flex flex-col
                sidebar-scrollbar
            `}>
                {/* Bouton Nouveau */}
                <div className="p-3 border-b border-gray-200">
                    <button
                        onClick={startNewConversation}
                        className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-sm transition flex items-center justify-center gap-2"
                    >
                        <FiPlus size={16} />
                        Nouvelle conversation
                    </button>
                </div>
                
                {/* Liste des conversations */}
                <div className="flex-1 overflow-y-auto p-2">
                    {conversations.map(conv => (
                        <div
                            key={conv.id}
                            onClick={() => loadConversation(conv)}
                            className={`p-2.5 rounded-lg cursor-pointer transition-all duration-150 mb-1 group relative ${
                                currentConversation?.id === conv.id 
                                    ? "bg-indigo-50 border border-indigo-200" 
                                    : "hover:bg-gray-50 border border-transparent"
                            }`}
                        >
                            <button
                                onClick={(e) => handleDeleteConversation(conv.id, e)}
                                className="absolute right-2 top-2 p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-100 rounded"
                                title="Supprimer"
                            >
                                <FiTrash2 size={14} className="text-red-500" />
                            </button>
                            
                            <div className="flex items-start gap-2 pr-6">
                                <div className="flex-shrink-0">
                                    {conv.sessionId ? (
                                        <FiCheckCircle className="text-green-500 mt-0.5" size={14} />
                                    ) : (
                                        <FiFileText className="text-gray-400 mt-0.5" size={14} />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium text-gray-900 text-sm truncate">
                                        {conv.title}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
                                        <FiClock size={10} /> 
                                        {conv.date}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}
                    
                    {conversations.length === 0 && (
                        <div className="text-center py-4 text-gray-500 text-xs">
                            <p>Aucune conversation</p>
                        </div>
                    )}
                </div>
                
                {/* Bouton fermer mobile */}
                <div className="p-3 border-t border-gray-200 lg:hidden">
                    <button 
                        onClick={() => setSidebarOpen(false)}
                        className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm flex items-center justify-center gap-2"
                    >
                        <FiX size={16} />
                        Fermer
                    </button>
                </div>
            </div>

            {/* Overlay mobile */}
            {sidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/20 z-10 lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Zone principale - Chat */}
            <div className="flex-1 flex flex-col min-h-0">
                {/* Message d'erreur */}
                {error && (
                    <div 
                        className="bg-red-50 border-l-3 border-red-400 p-3 mx-4 mt-2 rounded"
                        style={{ animation: 'fadeIn 0.2s ease-out' }}
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex items-center">
                                <FiAlertCircle className="text-red-400 mr-2" size={16} />
                                <p className="text-red-700 text-sm">{error}</p>
                            </div>
                            <button 
                                onClick={() => setError(null)}
                                className="text-red-400 hover:text-red-600 text-sm"
                            >
                                ×
                            </button>
                        </div>
                    </div>
                )}

                {/* Zone de messages avec scroll dynamique */}
                <div 
                    ref={messagesContainerRef}
                    className="flex-1 overflow-y-auto px-4 py-4"
                >
                    <div className="max-w-3xl mx-auto space-y-3">
                        {messages.map((msg, index) => (
                            <div 
                                key={index} 
                                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                                style={{ animation: 'fadeInUp 0.3s ease-out' }}
                            >
                                <div className={`max-w-[85%] rounded-xl px-4 py-3 shadow-sm ${
                                    msg.role === "user"
                                        ? "bg-indigo-600 text-white"
                                        : "bg-white border border-gray-200 text-gray-800"
                                }`}>
                                    <div 
                                        className="whitespace-pre-wrap text-sm leading-relaxed"
                                        dangerouslySetInnerHTML={{
                                            __html: msg.content
                                                .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
                                                .replace(/\n/g, "<br>")
                                        }} 
                                    />
                                </div>
                            </div>
                        ))}
                        
                        {isLoading && (
                            <div 
                                className="flex justify-start"
                                style={{ animation: 'fadeInUp 0.3s ease-out' }}
                            >
                                <div className="max-w-[85%] rounded-xl px-4 py-3 bg-white border border-gray-200">
                                    <div className="flex items-center gap-2">
                                        <div className="flex space-x-1">
                                            <div 
                                                className="w-1.5 h-1.5 bg-indigo-400 rounded-full" 
                                                style={{ 
                                                    animation: 'bounce 1.4s infinite',
                                                    animationDelay: '0ms' 
                                                }} 
                                            />
                                            <div 
                                                className="w-1.5 h-1.5 bg-indigo-400 rounded-full"
                                                style={{ 
                                                    animation: 'bounce 1.4s infinite',
                                                    animationDelay: '150ms' 
                                                }}
                                            />
                                            <div 
                                                className="w-1.5 h-1.5 bg-indigo-400 rounded-full"
                                                style={{ 
                                                    animation: 'bounce 1.4s infinite',
                                                    animationDelay: '300ms' 
                                                }}
                                            />
                                        </div>
                                        <span className="text-sm text-gray-600">Réponse en cours...</span>
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        <div ref={messagesEndRef} />
                    </div>
                </div>

                {/* Zone de saisie avec upload intégré */}
                <div className="border-t border-gray-200 bg-white p-4">
                    <div className="max-w-3xl mx-auto">
                        <div className="relative">
                            {/* Input file caché */}
                            <input 
                                type="file" 
                                ref={fileInputRef} 
                                className="hidden" 
                                accept=".pdf" 
                                onChange={handleFileUpload}
                            />

                            {/* Zone de texte avec boutons intégrés */}
                            <div className="relative bg-gray-50 border border-gray-300 rounded-lg overflow-hidden focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-100 transition-all duration-200">
                                {/* Bouton upload à gauche */}
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploading || isLoading}
                                    className={`absolute left-2 bottom-2 p-2 transition-all rounded-lg ${
                                        uploading || isLoading
                                            ? 'text-gray-400 cursor-not-allowed'
                                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200'
                                    }`}
                                    title="Uploader un PDF"
                                >
                                    {uploading ? (
                                        <FiLoader 
                                            className="animate-spin" 
                                            size={18}
                                            style={{ animation: 'spin 1s linear infinite' }}
                                        />
                                    ) : (
                                        <FiPaperclip size={18} />
                                    )}
                                </button>

                                {/* Zone de texte */}
                                <textarea
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={handleKeyPress}
                                    placeholder={
                                        isChatActive 
                                            ? "Posez votre question..." 
                                            : "Envoyez un PDF pour commencer..."
                                    }
                                    disabled={isLoading || uploading}
                                    className="w-full p-3 pl-10 pr-12 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                    rows={1}
                                    style={{ 
                                        minHeight: '44px',
                                        maxHeight: '120px'
                                    }}
                                />

                                {/* Bouton d'envoi à droite */}
                                <button
                                    onClick={handleSend}
                                    disabled={!input.trim() || isLoading || uploading || !isChatActive}
                                    className={`absolute right-2 bottom-2 p-2 rounded-lg transition-all ${
                                        !input.trim() || isLoading || uploading || !isChatActive
                                            ? 'bg-gray-300 cursor-not-allowed'
                                            : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:scale-105'
                                    }`}
                                >
                                    {isLoading ? (
                                        <FiLoader 
                                            className="animate-spin" 
                                            size={18} 
                                            style={{ animation: 'spin 1s linear infinite' }}
                                        />
                                    ) : (
                                        <FiSend size={18} />
                                    )}
                                </button>
                            </div>
                            
                            {/* Message d'information sous le champ */}
                            <div className="mt-2 text-xs text-gray-500 flex items-center gap-1">
                                <FiAlertCircle size={12} />
                                <span>
                                    {isChatActive 
                                        ? "Appuyez sur Entrée pour envoyer, Shift+Entrée pour un saut de ligne" 
                                        : "Veuillez d'abord uploader un document PDF"}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Styles d'animation inline */}
            <style>{`
                @keyframes fadeInUp {
                    from {
                        opacity: 0;
                        transform: translateY(10px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
                
                @keyframes fadeIn {
                    from {
                        opacity: 0;
                    }
                    to {
                        opacity: 1;
                    }
                }
                
                @keyframes bounce {
                    0%, 60%, 100% {
                        transform: translateY(0);
                    }
                    30% {
                        transform: translateY(-4px);
                    }
                }
                
                @keyframes spin {
                    from {
                        transform: rotate(0deg);
                    }
                    to {
                        transform: rotate(360deg);
                    }
                }

                /* Styles pour le scrollbar comme DeepSeek */
                .sidebar-scrollbar {
                    scrollbar-width: thin;
                    scrollbar-color: #888 transparent;
                }

                .sidebar-scrollbar::-webkit-scrollbar {
                    width: 6px;
                }

                .sidebar-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                }

                .sidebar-scrollbar::-webkit-scrollbar-thumb {
                    background-color: #888;
                    border-radius: 3px;
                }

                .sidebar-scrollbar::-webkit-scrollbar-thumb:hover {
                    background-color: #666;
                }

                /* Optionnel: Ajouter un effet de fondu sur les bords */
                .sidebar-scrollbar::before {
                    content: '';
                    position: absolute;
                    top: 0;
                    right: 0;
                    width: 6px;
                    height: 100%;
                    background: linear-gradient(to bottom, 
                        rgba(255,255,255,0.1) 0%,
                        transparent 20px,
                        transparent calc(100% - 20px),
                        rgba(255,255,255,0.1) 100%
                    );
                    pointer-events: none;
                }
            `}</style>
        </div>
    );
};

export default SmartDocsChat;