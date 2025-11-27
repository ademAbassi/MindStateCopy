import React, { useState, useRef, useEffect } from "react";
import { 
  FiUpload, FiSend, FiMenu, FiX, 
  FiFileText, FiClock, FiLoader,
  FiTrash2, FiAlertCircle, FiCheckCircle,
  FiTrendingUp, FiBarChart2
} from "react-icons/fi";
import { 
  uploadFinancialFile, 
  askFinancialQuestion, 
  getStoredConversations, 
  saveConversations,
  deleteConversation,
  type Message,
  type Conversation 
} from "../../api/financeAgent";

const FinanceAgentInterface: React.FC = () => {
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
    console.log('🔧 FinanceAgent monté');
    console.log('📊 Conversations financières stockées:', conversations.length);
    testConnection();
  }, []);

  // Sauvegarder les conversations
  useEffect(() => {
    saveConversations(conversations);
    console.log('💾 Conversations financières sauvegardées:', conversations.length);
  }, [conversations]);

  const testConnection = async () => {
    try {
      const baseUrl = import.meta.env.VITE_AI_URL || 'http://localhost:8000';
      const response = await fetch(`${baseUrl}/health`);
      if (!response.ok) throw new Error('Health check failed');
      console.log('✅ Backend financier connecté');
    } catch (err) {
      console.error('❌ Backend financier non accessible:', err);
      setError("Serveur non accessible. Vérifiez que le backend est démarré sur le port 8000.");
    }
  };

  const loadConversation = (conv: Conversation) => {
    console.log('💾 Chargement conversation financière:', conv.id);
    console.log('🔑 Session ID:', conv.sessionId);
    
    setCurrentConversation(conv);
    setMessages(conv.messages);
    setSidebarOpen(false);
    setError(null);
    setUploadSuccess(!!conv.sessionId);
  };

  // Message de bienvenue
  useEffect(() => {
    if (!currentConversation && conversations.length === 0) {
      setMessages([{
        role: "assistant",
        content: "Bienvenue dans **Finance Intelligence Pro**\n\nEnvoyez-moi votre bilan, compte de résultat ou trésorerie (Excel/CSV)\n\nJe calcule instantanément tous vos ratios, détecte les risques et génère un rapport PDF pro en 1 clic"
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

    const allowedTypes = [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv',
      'application/vnd.oasis.opendocument.spreadsheet'
    ];

    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(xlsx|xls|csv)$/i)) {
      setError("Veuillez sélectionner un fichier Excel ou CSV.");
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError("Le fichier est trop volumineux (max 50MB).");
      return;
    }

    console.log('📁 Upload fichier financier:', file.name);
    setUploading(true);
    setError(null);
    setUploadSuccess(false);

    const userMessage: Message = { 
      role: "user", 
      content: `📎 **Document financier joint : ${file.name}**\n\n_Traitement en cours..._` 
    };
    
    setMessages([userMessage]);

    try {
      const response = await uploadFinancialFile(file);
      console.log('✅ Upload financier réussi:', response);
      console.log('🔑 Session ID reçu:', response.session_id);
      
      if (!response.session_id) {
        throw new Error('Aucun session_id reçu du serveur');
      }

      const successMessage: Message = { 
        role: "assistant", 
        content: `✅ **Document financier analysé avec succès !**\n\nSession active : \`${response.session_id.slice(0, 8)}...\`\n\nVous pouvez maintenant me poser toutes vos questions financières.\n\n**Exemples de questions :**\n• Calculez mes ratios de rentabilité\n• Analysez ma trésorerie\n• Détectez les risques financiers\n• Générez un rapport complet` 
      };

      const newConversation: Conversation = {
        id: Date.now().toString(),
        sessionId: response.session_id,
        title: file.name.replace(/\.[^/.]+$/, "").replace(/_/g, ' '),
        date: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
        preview: "Document financier analysé",
        messages: [userMessage, successMessage]
      };

      console.log('💾 Nouvelle conversation financière créée:', newConversation);

      const updatedConversations = [newConversation, ...conversations];
      setConversations(updatedConversations);
      setCurrentConversation(newConversation);
      setMessages([userMessage, successMessage]);
      setUploadSuccess(true);
      
      console.log('🎯 Chat financier activé');

    } catch (error: any) {
      console.error('❌ Erreur upload financier:', error);
      const errorMessage = error.response?.data?.detail || error.message || "Erreur lors de l'analyse du document";
      setError(`Échec de l'analyse: ${errorMessage}`);
      
      const errorResponse: Message = {
        role: "assistant",
        content: "❌ **Erreur d'analyse financière**\n\nImpossible de traiter le document. Vérifiez le format (Excel/CSV) et réessayez."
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
      setError("Veuillez d'abord uploader un document financier.");
      return;
    }

    console.log('💬 Envoi question financière:', input);
    console.log('🎯 Session ID utilisé:', currentConversation.sessionId);
    
    const userMessage: Message = { role: "user", content: input };
    
    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);
    setError(null);

    try {
      const response = await askFinancialQuestion(currentConversation.sessionId, input);
      console.log('✅ Réponse financière reçue:', response);

      const assistantMessage: Message = { 
        role: "assistant", 
        content: response.result.response,
        kpis: response.result.kpis,
        pdfUrl: response.result.pdf_url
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
      console.error('❌ Erreur question financière:', error);
      const errorMessage = error.response?.data?.detail || error.message || "Erreur de communication";
      setError(`Erreur: ${errorMessage}`);
      
      const errorResponse: Message = {
        role: "assistant",
        content: `❌ **Erreur de traitement financier**\n\n${errorMessage}\n\nVérifiez que la session est toujours active.`
      };
      
      setMessages(prev => [...prev, errorResponse]);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewConversation = () => {
    console.log('🆕 Nouvelle conversation financière');
    setCurrentConversation(null);
    setMessages([{
      role: "assistant",
      content: "Bienvenue dans **Finance Intelligence Pro**\n\nEnvoyez-moi votre bilan, compte de résultat ou trésorerie (Excel/CSV)\n\nJe calcule instantanément tous vos ratios, détecte les risques et génère un rapport PDF pro en 1 clic"
    }]);
    setSidebarOpen(false);
    setError(null);
    setUploadSuccess(false);
  };

  const handleDeleteConversation = (convId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (window.confirm("Supprimer cette conversation financière ?")) {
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
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-cyan-50 to-emerald-50 flex flex-col antialiased">
      {/* Header */}
      <div className="bg-white/80 backdrop-blur-lg border-b border-emerald-200 px-6 py-5 shadow-sm">
        <div className="max-w-5xl mx-auto text-center">
          <div className="flex items-center justify-center gap-3 mb-2">
            <FiTrendingUp className="text-emerald-600 text-2xl" />
            <h1 className="text-3xl font-bold bg-gradient-to-r from-emerald-600 to-cyan-600 bg-clip-text text-transparent">
              Finance Intelligence Pro
            </h1>
          </div>
          {currentConversation && (
            <div className="mt-1.5">
              <p className="text-gray-600 text-sm font-medium tracking-wide">
                {currentConversation.title}
              </p>
              {isChatActive && (
                <div className="flex items-center justify-center gap-1 mt-1">
                  <FiCheckCircle className="text-green-500 text-xs" />
                  <span className="text-green-600 text-xs">Analyse financière active</span>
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
          fixed lg:static inset-y-0 left-0 w-80 bg-white/90 backdrop-blur-lg border-r border-emerald-200 shadow-lg 
          transform transition-transform duration-300 ease-out z-20
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}>
          <div className="flex flex-col h-full">
            <div className="p-5 border-b border-emerald-200 flex items-center justify-between">
              <h2 className="font-semibold text-gray-800 text-lg">Historique financier</h2>
              <button 
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden text-gray-500 hover:text-gray-700 transition"
              >
                <FiX size={22} />
              </button>
            </div>
            
            <div className="p-4 border-b border-emerald-100">
              <button
                onClick={startNewConversation}
                className="w-full py-3 px-4 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-600 hover:to-cyan-600 text-white font-semibold rounded-lg shadow-md hover:shadow-xl transition-all duration-300"
              >
                + Nouvelle analyse
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {conversations.map(conv => (
                <div
                  key={conv.id}
                  onClick={() => loadConversation(conv)}
                  className={`p-4 rounded-2xl cursor-pointer transition-all duration-200 hover:bg-emerald-50 hover:shadow-sm group relative ${
                    currentConversation?.id === conv.id 
                      ? "bg-emerald-100 border border-emerald-300 shadow-sm" 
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
                        <FiBarChart2 className="text-emerald-500 mt-0.5" size={17} />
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
                  <FiBarChart2 size={32} className="mx-auto mb-2 opacity-50" />
                  <p>Aucune analyse financière</p>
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
            className="absolute left-4 top-6 z-20 p-3 bg-white/90 backdrop-blur-lg border border-emerald-300 rounded-r-xl shadow-md hover:shadow-lg transition-all hover:scale-105 lg:hidden"
          >
            <FiMenu size={23} className="text-emerald-700" />
          </button>
        )}

        {/* Zone de messages */}
        <div className={`flex-1 overflow-y-auto px-6 py-8 transition-all duration-300 ${sidebarOpen ? "lg:ml-80" : "ml-0"}`}>
          <div className="max-w-4xl mx-auto space-y-6">
            {messages.map((msg, index) => (
              <div key={index} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-2xl rounded-3xl px-6 py-4 shadow-sm transition-all ${
                  msg.role === "user"
                    ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white"
                    : "bg-white/80 backdrop-blur-lg border border-emerald-200 text-gray-800"
                }`}>
                  <div 
                    className="whitespace-pre-wrap text-sm leading-relaxed"
                    dangerouslySetInnerHTML={{
                      __html: msg.content
                        .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
                        .replace(/\n/g, "<br>")
                    }} 
                  />
                  
                  {/* Affichage des KPIs */}
                  {msg.kpis && (
                    <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3">
                      {Object.entries(msg.kpis).map(([key, value]) => (
                        <div key={key} className="bg-emerald-50 rounded-lg p-3 border border-emerald-200">
                          <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
                            {key.replace(/_/g, " ")}
                          </p>
                          <p className="text-lg font-bold text-gray-900 mt-1">
                            {typeof value === "number" 
                              ? (key.includes("percent") || key.includes("margin") 
                                  ? `${value.toFixed(1)}%` 
                                  : value.toLocaleString("fr-FR"))
                              : value
                            }
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Lien PDF */}
                  {msg.pdfUrl && (
                    <div className="mt-4">
                      <a
                        href={msg.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-sm font-semibold transition-colors"
                      >
                        <FiFileText size={16} />
                        Télécharger le rapport PDF
                      </a>
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex justify-start">
                <div className="max-w-2xl rounded-3xl px-6 py-4 bg-white/80 backdrop-blur-lg border border-emerald-200">
                  <div className="flex items-center gap-2 text-emerald-600">
                    <FiLoader className="animate-spin" />
                    <span className="text-sm">Analyse financière en cours...</span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        </div>
      </div>

      {/* Zone de saisie */}
      <div className="border-t border-emerald-200 bg-white/80 backdrop-blur-lg p-6">
        <div className="max-w-4xl mx-auto">
          <div className="flex gap-4 items-end">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || isLoading}
              className={`p-4 rounded-2xl transition hover:scale-105 flex-shrink-0 ${
                uploading || isLoading
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                  : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-600'
              }`}
              title="Uploader un document financier"
            >
              {uploading ? <FiLoader className="animate-spin" size={25} /> : <FiUpload size={25} />}
            </button>
            
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept=".xlsx,.xls,.csv,.ods" 
              onChange={handleFileUpload}
            />

            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder={
                  isChatActive 
                    ? "Posez votre question financière..." 
                    : "Envoyez un document Excel/CSV pour commencer l'analyse..."
                }
                disabled={isLoading || uploading || !isChatActive}
                className="w-full p-4 pr-16 bg-white border border-emerald-300 rounded-3xl resize-none focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-gray-900 placeholder-gray-500 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                rows={2}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || isLoading || uploading || !isChatActive}
                className={`absolute right-3 bottom-3 p-3 rounded-2xl transition-all hover:scale-110 shadow-lg ${
                  !input.trim() || isLoading || uploading || !isChatActive
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-600 hover:to-cyan-600 text-white'
                }`}
              >
                {isLoading ? <FiLoader className="animate-spin" size={21} /> : <FiSend size={21} />}
              </button>
            </div>
          </div>
          
          <div className="mt-2 text-xs text-gray-500 text-center">
            {isChatActive 
              ? "Appuyez sur Entrée pour envoyer, Maj+Entrée pour un saut de ligne"
              : "Formats supportés: Excel (.xlsx, .xls), CSV (max 50MB)"
            }
          </div>
          
          {!isChatActive && currentConversation && (
            <div className="mt-2 text-center">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-emerald-600 hover:text-emerald-800 text-sm font-medium"
              >
                📎 Re-uploader le document financier pour activer l'analyse
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FinanceAgentInterface;