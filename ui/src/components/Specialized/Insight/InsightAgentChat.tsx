import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageSquare, Plus, Trash2, Send, Loader2, Bot, User,
  Clock, FileText, Search, Sparkles, Download, ChevronRight,
  AlertCircle, FileDown, Zap, BarChart3, Menu, X, ExternalLink
} from 'lucide-react';
import { insightAgentService } from '../../../api/insight';
import ReactMarkdown from 'react-markdown';
import { useKeycloakUser } from '../../../auth/KeycloakProvider';

// Types
interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  user_id: string;
}

// Helper Functions
const formatDateShort = (dateString: string) => {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('fr-FR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return dateString;
  }
};

const InsightAgentInterface: React.FC = () => {
  // 🔥 AUTHENTIFICATION
  const { userId, isAuthenticated } = useKeycloakUser();

  // États
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: "**👋 Bonjour ! Je suis votre assistant en analyse stratégique.**",
      timestamp: new Date()
    }
  ]);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [reportAvailable, setReportAvailable] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth >= 1024);
  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Références
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 🔥 Effects
  useEffect(() => {
    if (isAuthenticated && userId) {
      loadConversations();
    }

    const handleResize = () => {
      const isLargeScreen = window.innerWidth >= 1024;
      setSidebarOpen(isLargeScreen);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isAuthenticated, userId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, isTyping]);

  useEffect(() => {
    adjustTextareaHeight();
  }, [input]);

  // 🔥 Helper Functions
  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const adjustTextareaHeight = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  };

  const resetToNewConversation = () => {
    setCurrentConversationId(null);
    setReportAvailable(null);
    setMessages([{
      id: 'welcome-new',
      role: 'assistant',
      content: "**Nouvelle session commencée** \n\nPosez-moi votre question ou demandez une analyse complète.",
      timestamp: new Date()
    }]);
    setInput('');
    setError(null);
    setSidebarOpen(false);
  };

  // 🔥 API Functions
  const loadConversations = useCallback(async () => {
    if (!userId || !isAuthenticated) {
      setError("Veuillez vous connecter pour accéder à vos conversations");
      return;
    }

    try {
      console.log("📥 Chargement des conversations...");
      const loadedConversations = await insightAgentService.getConversations(userId, 20);
      setConversations(loadedConversations);
      setError(null);
    } catch (error: any) {
      console.warn("⚠️ Impossible de charger les conversations:", error);
      setError("Impossible de charger l'historique");
    }
  }, [userId, isAuthenticated]);

  const loadConversation = async (id: string) => {
    if (!userId || !isAuthenticated) {
      setError("Veuillez vous connecter pour accéder à cette conversation");
      return;
    }

    if (id === "new") {
      resetToNewConversation();
      return;
    }

    setCurrentConversationId(id);
    setSidebarOpen(false);
    setError(null);

    try {
      setMessages([
        {
          id: 'loading',
          role: 'assistant',
          content: "⏳ Chargement de la session...",
          timestamp: new Date()
        }
      ]);

      // 🔥 Vérifier si le rapport existe
      const hasReport = await insightAgentService.checkReportAvailable(id);
      setReportAvailable(hasReport ? id : null);

      // Charger messages
      const conversationMessages = await insightAgentService.getConversationMessages(id, userId);

      if (conversationMessages.length > 0) {
        const formattedMessages: ChatMessage[] = conversationMessages.map(msg => ({
          id: `msg-${Date.now()}-${Math.random()}`,
          role: msg.role,
          content: msg.content,
          timestamp: new Date(msg.timestamp)
        }));
        setMessages(formattedMessages);
      } else {
        setMessages([
          {
            id: 'loaded',
            role: 'assistant',
            content: "✅ **Session chargée**\n\nVous pouvez continuer votre analyse. Demandez-moi un rapport PDF pour obtenir une analyse détaillée.",
            timestamp: new Date()
          }
        ]);
      }

    } catch (error: any) {
      console.error('❌ Erreur chargement conversation:', error);
      setError("Impossible de charger cette conversation");
      setMessages([
        {
          id: 'error',
          role: 'assistant',
          content: "❌ **Session introuvable**\n\nCette session n'existe pas ou a été supprimée.",
          timestamp: new Date()
        },
      ]);
    }
  };

  const sendMessage = async () => {
    if (!userId || !isAuthenticated) {
      setError("Veuillez vous connecter pour envoyer un message");
      return;
    }

    const messageText = input.trim();
    if (!messageText || isLoading || downloading) return;

    // Message utilisateur
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: messageText,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);
    setIsStreaming(false);
    setError(null);

    // Add placeholder message for streaming
    const placeholderMsg: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: new Date()
    };
    setMessages(prev => [...prev, placeholderMsg]);

    let streamedText = '';
    let receivedAnyChunk = false;

    try {
      let response;

      // Streaming callback that updates the last message progressively
      const onStreamChunk = (chunk: string) => {
        streamedText += chunk;
        if (!receivedAnyChunk) {
          receivedAnyChunk = true;
          setIsStreaming(true);
        }
        setMessages(prev => {
          const updated = [...prev];
          if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: streamedText,
            };
          }
          return updated;
        });
      };

      if (currentConversationId) {
        response = await insightAgentService.continueConversation(
          userId, messageText, currentConversationId, true, onStreamChunk
        );
      } else {
        response = await insightAgentService.createConversation(
          userId, messageText, true, onStreamChunk
        );
        if (response.conversation_id) {
          setCurrentConversationId(response.conversation_id);
        }
      }

      // Vérifier si un rapport est disponible après la réponse
      const convId = response.conversation_id || currentConversationId;
      if (convId) {
        const hasReport = await insightAgentService.checkReportAvailable(convId);
        setReportAvailable(hasReport ? convId : null);
      }

      await loadConversations();

    } catch (error: any) {
      console.error('❌ Erreur:', error);
      setError(error.message || "Une erreur s'est produite");

      // Replace placeholder with error message
      setMessages(prev => {
        const updated = [...prev];
        if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            content: `❌ **Erreur**\n\n${error.message || "Veuillez réessayer."}`,
          };
        }
        return updated;
      });
    } finally {
      setIsTyping(false);
      setIsStreaming(false);
    }
  };

  const viewReportHtml = async () => {
    if (!reportAvailable) return;

    setError(null);

    try {
      const html = await insightAgentService.getReportHtml(reportAvailable);

      const newWindow = window.open('', '_blank');
      if (newWindow) {
        newWindow.document.open();
        newWindow.document.write(html);
        newWindow.document.close();
      } else {
        setError("Impossible d'ouvrir une nouvelle fenêtre. Vérifiez vos paramètres de bloqueur de pop-up.");
      }
    } catch (error: any) {
      console.error("❌ Erreur vue HTML:", error);
      setError(error.message || "Impossible de charger la vue HTML");
    }
  };

  const downloadReport = async () => {
    if (!currentConversationId) {
      setError("Aucune conversation active");
      return;
    }

    setDownloading(true);
    setError(null);

    try {
      console.log(`📥 Tentative de téléchargement pour: ${currentConversationId}`);
      await insightAgentService.downloadReport(currentConversationId);
    } catch (error: any) {
      console.error("❌ Erreur téléchargement:", error);

      if (error.message.includes("401") || error.message.includes("non autorisé")) {
        setError("L'agent a rencontré une erreur d'authentification interne. Le rapport peut ne pas être accessible.");
      } else {
        setError(error.message || "Impossible de télécharger");
      }
    } finally {
      setDownloading(false);
    }
  };

  const deleteConversation = async () => {
    if (!deleteCandidate || !userId || !isAuthenticated) return;

    try {
      const success = await insightAgentService.deleteConversation(deleteCandidate, userId);

      if (success) {
        setConversations(prev => prev.filter(c => c.id !== deleteCandidate));

        if (currentConversationId === deleteCandidate) {
          resetToNewConversation();
        }
      }
    } catch (error: any) {
      console.error("❌ Erreur suppression:", error);
      setError(error.message || "Impossible de supprimer");
    } finally {
      setDeleteCandidate(null);
    }
  };

  // 🔥 Event Handlers
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const confirmDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteCandidate(id);
  };

  // 🔥 Vérification d'authentification
  if (!isAuthenticated) {
    return (
      <div className="h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
          <BarChart3 className="w-16 h-16 text-blue-600 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Insight Agent
          </h2>
          <p className="text-gray-600">Veuillez vous connecter pour accéder à l'analyse stratégique.</p>
        </div>
      </div>
    );
  }

  // 🔥 Render
  return (
    <>
      <style>{`
        .insight-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .insight-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .insight-scrollbar::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 3px;
        }
        .insight-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }
        .markdown-content {
          line-height: 1.7;
        }
        .markdown-content h1 { 
          font-size: 1.5rem; 
          font-weight: 700; 
          margin-top: 1rem; 
          margin-bottom: 0.75rem; 
        }
        .markdown-content h2 { 
          font-size: 1.25rem; 
          font-weight: 600; 
          margin-top: 1rem; 
          margin-bottom: 0.5rem; 
        }
        .markdown-content h3 { 
          font-size: 1.125rem; 
          font-weight: 600; 
          margin-top: 0.75rem; 
          margin-bottom: 0.5rem; 
        }
        .markdown-content p { 
          margin-bottom: 1rem; 
        }
        .markdown-content ul, .markdown-content ol { 
          margin-bottom: 1rem; 
          padding-left: 1.5rem; 
        }
        .markdown-content li { 
          margin-bottom: 0.25rem; 
        }
        .markdown-content code { 
          background-color: rgba(0, 0, 0, 0.05); 
          padding: 0.2em 0.4em; 
          border-radius: 3px; 
          font-family: 'Courier New', monospace; 
          font-size: 0.875em; 
        }
        .markdown-content pre { 
          background-color: rgba(0, 0, 0, 0.05); 
          padding: 1rem; 
          border-radius: 0.5rem; 
          overflow-x: auto; 
          margin: 1rem 0; 
        }
        .markdown-content a { 
          color: #3b82f6; 
          text-decoration: underline; 
        }
        .markdown-content a:hover { 
          color: #2563eb; 
        }
      `}</style>

      <div className="h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-6 flex gap-4 md:gap-8">
        {/* SIDEBAR */}
        <div className={`${sidebarOpen ? 'w-80' : 'w-0'} transition-all duration-300 lg:w-80 lg:block flex-shrink-0`}>
          <div className={`${sidebarOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-full lg:opacity-100 lg:translate-x-0'} transition-all duration-300 h-full bg-white rounded-2xl lg:rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden`}>
            {/* Header */}
            <div className="p-5 border-b border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-blue-600" />
                  Mes Analyses
                </h2>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="lg:hidden p-2 hover:bg-gray-100 rounded-lg"
                >
                  <X className="h-5 w-5 text-gray-600" />
                </button>
              </div>
              <button
                onClick={() => loadConversation("new")}
                className="w-full py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all"
              >
                <Plus size={18} /> Nouvelle analyse
              </button>
            </div>

            {/* Conversations */}
            <div className="flex-1 overflow-y-auto insight-scrollbar p-4">
              <div className="space-y-3">
                {conversations.map((conv) => (
                  <div
                    key={conv.id}
                    onClick={() => loadConversation(conv.id)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${currentConversationId === conv.id
                      ? "bg-gradient-to-r from-blue-50 to-blue-100 border-blue-300 shadow-sm"
                      : "bg-gray-50 hover:bg-gray-100 border-gray-200"
                      }`}
                  >
                    <button
                      onClick={(e) => confirmDelete(conv.id, e)}
                      className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-200 rounded-lg transition-opacity"
                      title="Supprimer"
                    >
                      <Trash2 size={14} className="text-gray-500 hover:text-red-500" />
                    </button>

                    <div className="flex items-start gap-3 pr-8">
                      <div className={`p-2 rounded-lg ${currentConversationId === conv.id
                        ? 'bg-blue-100 text-blue-600'
                        : 'bg-gray-100 text-gray-600'
                        }`}>
                        <FileText size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-gray-900 truncate">
                          {insightAgentService.truncateTitle(conv.title)}
                        </p>
                        <p className="text-xs text-gray-500 mt-1 truncate">
                          Dernière mise à jour
                        </p>
                        <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                          <Clock size={10} /> {formatDateShort(conv.updated_at)}
                        </p>
                      </div>
                    </div>

                    {currentConversationId === conv.id && (
                      <div className="mt-3 pt-3 border-t border-blue-200">
                        <div className="flex items-center text-xs text-blue-600 font-medium">
                          <ChevronRight className="h-3 w-3 mr-1" />
                          Session active
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {conversations.length === 0 && (
                  <div className="text-center py-12">
                    <div className="p-4 bg-gray-100 rounded-2xl inline-block mb-4">
                      <Search className="h-8 w-8 text-gray-400" />
                    </div>
                    <p className="text-gray-500 font-medium mb-1">Aucune analyse</p>
                    <p className="text-gray-400 text-sm">Commencez une nouvelle analyse</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Overlay mobile */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/40 z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* MAIN CHAT */}
        <div className="flex-1 bg-white rounded-2xl lg:rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="border-b border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className="lg:hidden p-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl"
                >
                  <Menu className="h-5 w-5 text-gray-600" />
                </button>
                <div className="p-3 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl shadow-lg">
                  <Sparkles className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Insight Agent</h1>
                  <p className="text-gray-600">Assistant d'analyse stratégique</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* 🔥 Affiche les boutons seulement si rapport disponible */}
                {reportAvailable && (
                  <>
                    <button
                      onClick={viewReportHtml}
                      disabled={downloading || isLoading}
                      className="px-4 py-2.5 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl font-medium flex items-center gap-2 hover:shadow-lg transition-all disabled:opacity-50"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span className="hidden md:inline">Voir le rapport</span>
                    </button>
                    <button
                      onClick={downloadReport}
                      disabled={downloading || isLoading}
                      className="px-4 py-2.5 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-medium flex items-center gap-2 hover:shadow-lg transition-all disabled:opacity-50"
                    >
                      {downloading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          <span className="hidden md:inline">Télécharger PDF</span>
                        </>
                      )}
                    </button>
                  </>
                )}

                {!sidebarOpen && (
                  <button
                    onClick={() => setSidebarOpen(true)}
                    className="lg:hidden p-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl"
                    title="Voir les conversations"
                  >
                    <MessageSquare className="h-5 w-5 text-gray-600" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto insight-scrollbar p-8">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Error */}
              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                  <div className="flex items-center gap-2 text-red-600">
                    <AlertCircle size={18} />
                    <span className="font-medium">Erreur</span>
                  </div>
                  <p className="text-red-600 text-sm mt-1">{error}</p>
                </div>
              )}

              {/* Messages */}
              {messages.map((msg, idx) => (
                <div
                  key={msg.id || idx}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-2xl px-6 py-4 rounded-2xl shadow-sm ${msg.role === "user" ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white" : "bg-gray-50 border border-gray-200"}`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className={`p-2 rounded-full ${msg.role === "user" ? "bg-white/20" : "bg-white border border-gray-300"}`}>
                        {msg.role === "user" ? (
                          <User className="h-4 w-4 text-blue-600" />
                        ) : (
                          <Bot className="h-4 w-4 text-gray-600" />
                        )}
                      </div>
                      <div className={`text-sm ${msg.role === "user" ? "text-white/80" : "text-gray-500"}`}>
                        {msg.timestamp && !isNaN(msg.timestamp.getTime()) 
                          ? insightAgentService.formatTime(msg.timestamp)
                          : ""}
                      </div>
                    </div>

                    <div className={`markdown-content ${msg.role === "user" ? "text-white" : "text-gray-800"}`}>
                      <ReactMarkdown components={{
                        a: (props) => {
                          if (props.href?.includes('generated_report.pdf')) {
                            const url = new URL(props.href, window.location.href);
                            const isDownload = url.searchParams.get('download') === 'true';
                            return (
                              <span
                                className="text-blue-600 underline cursor-pointer hover:text-blue-800"
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (isDownload) {
                                    downloadReport();
                                  } else {
                                    viewReportHtml();
                                  }
                                }}
                              >
                                {props.children}
                              </span>
                            );
                          }
                          return <a {...props} target="_blank" rel="noopener noreferrer" />;
                        }
                      }}>
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              ))}

              {/* Loading - show only when typing (before streaming starts) */}
             {/* {isTyping && !isStreaming && (
                <div className="flex justify-start">
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4 max-w-2xl">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-full bg-white border border-gray-300">
                        <Bot className="h-4 w-4 text-gray-600" />
                      </div>
                      <div className="font-medium">Assistant Insight</div>
                      <Loader2 className="h-4 w-4 text-gray-400 animate-spin" />
                    </div>
                    <div className="mt-3 text-gray-600 text-sm">
                      Analyse en cours...
                    </div>
                  </div>
                </div>
              )}*/}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 p-6 bg-gray-50/50">
            <div className="max-w-3xl mx-auto">
              <div className="bg-white border-2 border-gray-300 rounded-3xl focus-within:border-blue-500 transition-all flex items-center">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyPress}
                  placeholder={currentConversationId ? "Posez votre question..." : "Décrivez votre demande..."}
                  className="flex-1 py-5 pl-6 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500"
                  rows={1}
                  style={{ minHeight: "60px", maxHeight: "160px" }}
                  disabled={isTyping || downloading}
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || isTyping || downloading}
                  className={`mx-4 p-3 rounded-xl transition-all ${input.trim() && !isTyping && !downloading ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 shadow-lg" : "bg-gray-300 text-gray-500"}`}
                >
                  {isTyping ? <Loader2 size={22} className="animate-spin" /> : <Send size={22} />}
                </button>
              </div>
              <div className="mt-3 text-xs text-gray-500">
                Appuyez sur <kbd className="px-1.5 py-0.5 bg-gray-100 rounded text-xs border">Entrée</kbd> pour envoyer
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Modal */}
      {deleteCandidate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full">
            <div className="flex items-center gap-3 mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-semibold text-gray-900">Supprimer l'analyse ?</h3>
            </div>
            <p className="text-sm text-gray-600 mb-6">Cette action est irréversible.</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteCandidate(null)}
                className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Annuler
              </button>
              <button
                onClick={deleteConversation}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default InsightAgentInterface;