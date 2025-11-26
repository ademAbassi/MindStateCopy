import React, { useState, useRef, useEffect } from "react";
import { 
    FiUpload, FiSend, FiMenu, FiX, 
    FiFileText, FiClock, FiLoader,
    FiTrash2, FiAlertCircle, FiCheckCircle
} from "react-icons/fi";
import { 
    uploadDocument, 
    askQuestion, 
    getStoredConversations, 
    saveConversations,
    deleteConversation,
    type Message,
    type Conversation 
} from "../../api/documentService";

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

    const [conversations, setConversations] = useState<Conversation[]>(getStoredConversations());

    // Charger au démarrage
    useEffect(() => {
        console.log('🔧 SmartDocsChat monté');
        console.log('📊 Conversations stockées:', conversations.length);
        testConnection();
    }, []);

    // Sauvegarder les conversations
    useEffect(() => {
        saveConversations(conversations);
        console.log('💾 Conversations sauvegardées:', conversations.length);
    }, [conversations]);

    const testConnection = async () => {
        try {
            const baseUrl = import.meta.env.VITE_AI_URL || 'http://localhost:8000';
            const response = await fetch(`${baseUrl}/api/health`);
            if (!response.ok) throw new Error('Health check failed');
            console.log('✅ Backend connecté');
        } catch (err) {
            console.error('❌ Backend non accessible:', err);
            setError("Serveur non accessible. Vérifiez que le backend est démarré sur le port 8000.");
        }
    };

    const loadConversation = (conv: Conversation) => {
        console.log('💾 Chargement conversation:', conv.id);
        console.log('🔑 Session ID:', conv.sessionId);
        console.log('💬 Messages:', conv.messages.length);
        
        setCurrentConversation(conv);
        setMessages(conv.messages);
        setSidebarOpen(false);
        setError(null);
        setUploadSuccess(!!conv.sessionId);
        
        // Debug
        if (!conv.sessionId) {
            console.error('❌ Conversation sans sessionId:', conv);
            setError("Cette conversation n'a pas de session active. Veuillez re-uploader le document.");
        }
    };

    // Message de bienvenue
    useEffect(() => {
        if (!currentConversation && conversations.length === 0) {
            setMessages([{
                role: "assistant",
                content: "Bonjour ! Je suis **Smart Docs**.\n\nEnvoyez-moi un document PDF pour commencer."
            }]);
        }
    }, [currentConversation, conversations]);

    // Scroll automatique
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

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

        console.log('📁 Upload fichier:', file.name);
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
            console.log('✅ Upload réussi:', response);
            console.log('🔑 Session ID reçu:', response.session_id);
            
            if (!response.session_id) {
                throw new Error('Aucun session_id reçu du serveur');
            }

            const successMessage: Message = { 
                role: "assistant", 
                content: "✅ **Document analysé avec succès !**\n\nJe peux maintenant répondre à vos questions sur ce document.\n\n**Exemples de questions :**\n• Résumez ce document\n• Quelles sont les compétences principales ?\n• Expliquez la section sur l'expérience professionnelle" 
            };

            const newConversation: Conversation = {
                id: Date.now().toString(),
                sessionId: response.session_id,
                title: file.name.replace('.pdf', '').replace(/_/g, ' '),
                date: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
                preview: "Document analysé - Prêt pour les questions",
                messages: [userMessage, successMessage]
            };

            console.log('💾 Nouvelle conversation créée:', newConversation);

            const updatedConversations = [newConversation, ...conversations];
            setConversations(updatedConversations);
            setCurrentConversation(newConversation);
            setMessages([userMessage, successMessage]);
            setUploadSuccess(true);
            
            console.log('🎯 Chat activé pour la nouvelle conversation');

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
        if (!input.trim()) {
            setError("Veuillez saisir un message.");
            return;
        }

        if (!currentConversation?.sessionId) {
            setError("Veuillez d'abord uploader un document.");
            return;
        }

        console.log('💬 Envoi message:', input);
        console.log('🎯 Session ID utilisé:', currentConversation.sessionId);
        
        const userMessage: Message = { role: "user", content: input };
        
        setMessages(prev => [...prev, userMessage]);
        setInput("");
        setIsLoading(true);
        setError(null);

        try {
            const response = await askQuestion(currentConversation.sessionId, input);
            console.log('✅ Réponse reçue:', response);

            const assistantMessage: Message = { 
                role: "assistant", 
                content: response.result 
            };

            setMessages(prev => [...prev, assistantMessage]);

            // Mettre à jour la conversation dans l'historique
            const updatedConversation = {
                ...currentConversation,
                messages: [...currentConversation.messages, userMessage, assistantMessage],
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
                content: `❌ **Erreur de traitement**\n\n${errorMessage}\n\nVérifiez que la session est toujours active.`
            };
            
            setMessages(prev => [...prev, errorResponse]);
        } finally {
            setIsLoading(false);
        }
    };

    const startNewConversation = () => {
        console.log('🆕 Nouvelle conversation');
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

    // Vérifier si le chat est actif
    const isChatActive = currentConversation?.sessionId && uploadSuccess;

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col antialiased">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 px-6 py-5">
                <div className="max-w-5xl mx-auto text-center">
                    <h1 className="text-3xl font-bold text-gray-900">Smart Docs</h1>
                    {currentConversation && (
                        <div className="mt-1.5">
                            <p className="text-gray-600 text-sm font-medium tracking-wide">
                                {currentConversation.title}
                            </p>
                            {isChatActive && (
                                <div className="flex items-center justify-center gap-1 mt-1">
                                    <FiCheckCircle className="text-green-500 text-xs" />
                                    <span className="text-green-600 text-xs">Chat actif</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Message d'erreur */}
            {error && (
                <div className="bg-red-50 border-l-4 border-red-400 p-4 mx-6 mt-4 rounded">
                    <div className="flex items-center">
                        <FiAlertCircle className="text-red-400 mr-2" />
                        <p className="text-red-700 text-sm">{error}</p>
                    </div>
                </div>
            )}

            <div className="flex-1 flex relative overflow-hidden">
                {/* Sidebar */}
                <div className={`
                    fixed lg:static inset-y-0 left-0 w-80 bg-white border-r border-gray-200 shadow-lg 
                    transform transition-transform duration-300 ease-out z-20
                    ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
                `}>
                    <div className="flex flex-col h-full">
                        <div className="p-5 border-b border-gray-200 flex items-center justify-between">
                            <h2 className="font-semibold text-gray-800 text-lg">Historique</h2>
                            <button 
                                onClick={() => setSidebarOpen(false)}
                                className="lg:hidden text-gray-500 hover:text-gray-700 transition"
                            >
                                <FiX size={22} />
                            </button>
                        </div>
                        
                        <div className="p-4 border-b border-gray-100">
                            <button
                                onClick={startNewConversation}
                                className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow-md hover:shadow-xl transition-all duration-300"
                            >
                                + Nouvelle conversation
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            {conversations.map(conv => (
                                <div
                                    key={conv.id}
                                    onClick={() => loadConversation(conv)}
                                    className={`p-4 rounded-2xl cursor-pointer transition-all duration-200 hover:bg-gray-100 hover:shadow-sm group relative ${
                                        currentConversation?.id === conv.id 
                                            ? "bg-indigo-50 border border-indigo-300 shadow-sm" 
                                            : "border border-transparent"
                                    }`}
                                >
                                    <button
                                        onClick={(e) => handleDeleteConversation(conv.id, e)}
                                        className="absolute right-3 top-3 p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-100 rounded"
                                        title="Supprimer"
                                    >
                                        <FiTrash2 size={14} className="text-red-500" />
                                    </button>
                                    
                                    <div className="flex items-start gap-3 pr-6">
                                        <div className="flex-shrink-0">
                                            {conv.sessionId ? (
                                                <FiCheckCircle className="text-green-500 mt-0.5" size={17} />
                                            ) : (
                                                <FiFileText className="text-gray-400 mt-0.5" size={17} />
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-gray-900 text-sm truncate">
                                                {conv.title}
                                            </p>
                                            <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                                                <FiClock size={11} /> 
                                                {conv.date} • {conv.preview}
                                            </p>
                                            {!conv.sessionId && (
                                                <p className="text-xs text-red-500 mt-1">
                                                    Session inactive
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            
                            {conversations.length === 0 && (
                                <div className="text-center py-8 text-gray-500 text-sm">
                                    <FiFileText size={32} className="mx-auto mb-2 opacity-50" />
                                    <p>Aucune conversation</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Overlay mobile */}
                {sidebarOpen && (
                    <div 
                        className="fixed inset-0 bg-black/20 z-10 lg:hidden"
                        onClick={() => setSidebarOpen(false)}
                    />
                )}

                {/* Bouton sidebar mobile */}
                {!sidebarOpen && (
                    <button
                        onClick={() => setSidebarOpen(true)}
                        className="absolute left-4 top-6 z-20 p-3 bg-white border border-gray-300 rounded-r-xl shadow-md hover:shadow-lg transition-all hover:scale-105 lg:hidden"
                    >
                        <FiMenu size={23} className="text-gray-700" />
                    </button>
                )}

                {/* Zone de messages */}
                <div className={`flex-1 overflow-y-auto px-6 py-8 transition-all duration-300 ${sidebarOpen ? "lg:ml-80" : "ml-0"}`}>
                    <div className="max-w-4xl mx-auto space-y-6">
                        {messages.map((msg, index) => (
                            <div key={index} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                <div className={`max-w-2xl rounded-3xl px-6 py-4 shadow-sm transition-all ${
                                    msg.role === "user"
                                        ? "bg-indigo-600 text-white"
                                        : "bg-white border border-gray-200 text-gray-800"
                                }`}>
                                    <div 
                                        className="whitespace-pre-wrap text-sm leading-relaxed"
                                        dangerouslySetInnerHTML={{
                                            __html: (msg.role === "user" 
                                                ? msg.content
                                                    .replace(/&/g, "&amp;")
                                                    .replace(/</g, "&lt;")
                                                    .replace(/>/g, "&gt;")
                                                    .replace(/"/g, "&quot;")
                                                    .replace(/'/g, "&#039;")
                                                : msg.content)
                                                .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
                                                .replace(/\n/g, "<br>")
                                        }} 
                                    />
                                </div>
                            </div>
                        ))}
                        
                        {isLoading && (
                            <div className="flex justify-start">
                                <div className="max-w-2xl rounded-3xl px-6 py-4 bg-white border border-gray-200">
                                    <div className="flex items-center gap-2 text-gray-600">
                                        <FiLoader className="animate-spin" />
                                        <span className="text-sm">Analyse en cours...</span>
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        <div ref={messagesEndRef} />
                    </div>
                </div>
            </div>

            {/* Zone de saisie */}
            <div className="border-t border-gray-200 bg-white p-6">
                <div className="max-w-4xl mx-auto">
                    <div className="flex gap-4 items-end">
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading || isLoading}
                            className={`p-4 rounded-2xl transition hover:scale-105 flex-shrink-0 ${
                                uploading || isLoading
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                                    : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
                            }`}
                            title="Uploader un document PDF"
                        >
                            {uploading ? <FiLoader className="animate-spin" size={25} /> : <FiUpload size={25} />}
                        </button>
                        
                        <input 
                            type="file" 
                            ref={fileInputRef} 
                            className="hidden" 
                            accept=".pdf" 
                            onChange={handleFileUpload}
                        />

                        <div className="flex-1 relative">
                            <textarea
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyPress}
                                placeholder={
                                    isChatActive 
                                        ? "Posez votre question sur le document..." 
                                        : "Envoyez un document PDF pour commencer..."
                                }
                                disabled={isLoading || uploading || !isChatActive}
                                className="w-full p-4 pr-16 bg-gray-50 border border-gray-300 rounded-3xl resize-none focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 text-gray-900 placeholder-gray-500 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                rows={2}
                            />
                            <button
                                onClick={handleSend}
                                disabled={!input.trim() || isLoading || uploading || !isChatActive}
                                className={`absolute right-3 bottom-3 p-3 rounded-2xl transition-all hover:scale-110 shadow-lg ${
                                    !input.trim() || isLoading || uploading || !isChatActive
                                        ? 'bg-gray-400 cursor-not-allowed'
                                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                }`}
                            >
                                {isLoading ? <FiLoader className="animate-spin" size={21} /> : <FiSend size={21} />}
                            </button>
                        </div>
                    </div>
                    
                    <div className="mt-2 text-xs text-gray-500 text-center">
                        {isChatActive 
                            ? "Appuyez sur Entrée pour envoyer, Maj+Entrée pour un saut de ligne"
                            : "Formats supportés: PDF (max 10MB)"
                        }
                    </div>
                    
                    {!isChatActive && currentConversation && (
                        <div className="mt-2 text-center">
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                className="text-indigo-600 hover:text-indigo-800 text-sm font-medium"
                            >
                                📎 Re-uploader le document pour activer le chat
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SmartDocsChat;