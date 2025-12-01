import React, { useState, useEffect, useRef } from "react";
import { 
  Send, 
  FileText, 
  Loader2, 
  Upload, 
  Plus, 
  MessageSquare, 
  History, 
  X, 
  FileSpreadsheet,
  File,
  Download,
  ExternalLink
} from "lucide-react";
import { legalAgentService } from "../../../api/legalAgent";

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  files?: { name: string; url: string }[];
}

interface SessionInfo {
  id: string;
  title: string;
  preview: string;
  lastActivity: string;
  messageCount: number;
}

// Helper function pour extraire les fichiers DOCX du message
const extractDocxFilesFromMessage = (content: string): Array<{ name: string; url: string }> => {
  const files: Array<{ name: string; url: string }> = [];
  
  // Pattern pour trouver les URLs de documents DOCX
  const urlRegex = /(https?:\/\/[^\s]+\.docx)/gi;
  const urlMatches = content.match(urlRegex);
  
  // Pattern pour trouver les noms de fichiers dans les liens Markdown
  const markdownLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s]+\.docx)\)/gi;
  let match;
  
  while ((match = markdownLinkRegex.exec(content)) !== null) {
    const fileName = match[1];
    const fileUrl = match[2];
    files.push({ name: fileName, url: fileUrl });
  }
  
  // Si pas de liens Markdown, chercher les URLs directes
  if (files.length === 0 && urlMatches) {
    urlMatches.forEach(url => {
      // Extraire le nom de fichier de l'URL
      const fileName = url.split('/').pop() || `document_${Date.now()}.docx`;
      files.push({ name: fileName, url });
    });
  }
  
  // Chercher aussi les fichiers mentionnés dans le texte
  const fileMentionRegex = /(Contrat.*?\.docx|document.*?\.docx|contrat.*?\.docx)/gi;
  const fileMentions = content.match(fileMentionRegex);
  
  if (fileMentions) {
    fileMentions.forEach(mention => {
      // Vérifier si ce fichier n'est pas déjà dans la liste
      if (!files.some(f => f.name === mention)) {
        files.push({ 
          name: mention, 
          url: `/api/legal-agent/download/${encodeURIComponent(mention)}`
        });
      }
    });
  }
  
  return files;
};

// Helper function pour nettoyer le contenu (enlever les URLs brutes)
const cleanMessageContent = (content: string): string => {
  // Supprimer les URLs brutes de DOCX
  let cleaned = content.replace(/(https?:\/\/[^\s]+\.docx)/gi, '');
  
  // Supprimer les liens Markdown mais garder le texte
  cleaned = cleaned.replace(/\[([^\]]+)\]\((https?:\/\/[^\s]+\.docx)\)/gi, '$1');
  
  // Nettoyer les doubles sauts de ligne
  cleaned = cleaned.replace(/\n\s*\n\s*\n/g, '\n\n');
  
  return cleaned.trim();
};

// Helper pour obtenir l'icône appropriée
const getFileIcon = (filename: string) => {
  const extension = filename.toLowerCase().split('.').pop();
  
  switch (extension) {
    case 'doc':
    case 'docx':
      return <FileText className="w-4 h-4 text-blue-600" />;
    case 'pdf':
      return <File className="w-4 h-4 text-red-600" />;
    case 'xlsx':
    case 'xls':
    case 'csv':
      return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
    default:
      return <File className="w-4 h-4 text-gray-600" />;
  }
};

// Helper pour formatter la taille du fichier
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export default function LegalAgentChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hello, I am your Legal Assistant.\n\nHow can I assist you today?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>("new");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      const sessionList = await legalAgentService.getSessions();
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

  const createSession = async () => {
    try {
      setIsLoading(true);
      const response = await legalAgentService.createSession();
      const newSessionId = response.session_id;
      setSessionId(newSessionId);

      const newSession: SessionInfo = {
        id: newSessionId,
        title: "Nouvelle consultation",
        preview: "Session légale créée",
        lastActivity: new Date().toISOString(),
        messageCount: 1
      };

      await legalAgentService.saveSession(newSession);
      await loadSessions();
      
      return newSessionId;
    } catch (error) {
      console.error("Failed to create session:", error);
      const localId = `local_${Date.now()}`;
      setSessionId(localId);
      return localId;
    } finally {
      setIsLoading(false);
    }
  };

  const loadSession = async (sessionIdToLoad: string) => {
    if (sessionIdToLoad === "new") {
      setSessionId(null);
      setMessages([{
        role: "assistant",
        content: "Hello, I am your **Legal Assistant**.\n\nHow can I assist you today?",
        timestamp: new Date(),
      }]);
      setSelectedSession("new");
      return;
    }

    setLoadingHistory(true);
    setSelectedSession(sessionIdToLoad);

    try {
      const history = await legalAgentService.getHistory(sessionIdToLoad);

      if (history.messages.length === 0) {
        setMessages([{
          role: "assistant",
          content: `📁 Session ${sessionIdToLoad.slice(0, 8)}... chargée\n\nReprenez votre consultation où vous l'aviez laissée.`,
          timestamp: new Date(),
        }]);
      } else {
        const formattedMessages: Message[] = history.messages.map(msg => ({
          role: msg.role as "user" | "assistant",
          content: msg.content,
          timestamp: new Date(),
          files: msg.files || []
        }));
        setMessages(formattedMessages);
      }

      setSessionId(sessionIdToLoad);
    } catch (error: any) {
      console.log("Erreur chargement historique:", error);
      setMessages([{
        role: "assistant",
        content: `❌ Session introuvable\n\nCréons une nouvelle session pour commencer.`,
        timestamp: new Date(),
      }]);
      setSessionId(null);
      setSelectedSession("new");
    } finally {
      setLoadingHistory(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;
    
    const currentInput = input.trim();
    setInput("");
    
    // Message utilisateur
    const userMsg: Message = { 
      role: "user", 
      content: currentInput, 
      timestamp: new Date() 
    };
    
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      // Si aucune session n'existe, en créer une
      let currentSessionId = sessionId;
      if (!currentSessionId) {
        currentSessionId = await createSession();
      }

      // Envoyer au backend
      const response = await legalAgentService.sendMessage(currentInput, currentSessionId!);

      // Extraire les fichiers DOCX du contenu
      const extractedFiles = extractDocxFilesFromMessage(response.content);
      
      // Message assistant
      const assistantMsg: Message = {
        role: "assistant",
        content: cleanMessageContent(response.content),
        timestamp: new Date(),
        files: [...(response.files || []), ...extractedFiles]
      };

      setMessages(prev => [...prev, assistantMsg]);

      // Mettre à jour l'historique des sessions
      const sessionToUpdate = sessions.find(s => s.id === currentSessionId);
      if (sessionToUpdate) {
        const updatedSession: SessionInfo = {
          ...sessionToUpdate,
          title: currentInput.length > 30 
            ? currentInput.substring(0, 30) + "..."
            : currentInput,
          preview: assistantMsg.files && assistantMsg.files.length > 0 
            ? `${assistantMsg.files.length} document(s) généré(s)`
            : assistantMsg.content.length > 50 
              ? assistantMsg.content.substring(0, 50) + "..."
              : assistantMsg.content,
          lastActivity: new Date().toISOString(),
          messageCount: sessionToUpdate.messageCount + 1
        };
        
        await legalAgentService.saveSession(updatedSession);
        await loadSessions();
      }

    } catch (error: any) {
      console.error("Error sending message:", error);
      
      const errorMsg: Message = {
        role: "assistant",
        content: "I'm having trouble connecting to the server. Please try again later.",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = async () => {
    if (!file || uploading) return;

    setUploading(true);

    const userMsg: Message = {
      role: "user",
      content: `I uploaded a file: ${file.name}`,
      timestamp: new Date(),
      files: [{ name: file.name, url: "#" }]
    };
    
    setMessages(prev => [...prev, userMsg]);

    try {
      const response = await legalAgentService.uploadFile(file);
      
      const assistantMsg: Message = {
        role: "assistant",
        content: `✅ ${file.name} uploaded successfully!\n\nI can now analyze this document. Ask me questions about it.`,
        timestamp: new Date(),
        files: [{ name: file.name, url: response.file_url || "#" }]
      };
      
      setMessages(prev => [...prev, assistantMsg]);

    } catch (error) {
      console.error("Error uploading file:", error);
      
      const errorMsg: Message = {
        role: "assistant",
        content: `❌ Error uploading file\n\nPlease try again.`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setUploading(false);
      setFile(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      e.target.value = '';
    }
  };

  const triggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const resetFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFile(null);
  };

  const downloadDocument = async (filename: string, url?: string) => {
    try {
      if (url && url.startsWith('http')) {
        // Si c'est une URL complète, ouvrir dans un nouvel onglet
        window.open(url, '_blank', 'noopener,noreferrer');
      } else if (url && url.startsWith('/')) {
        // Si c'est une URL relative, utiliser le service de téléchargement
        const blob = await legalAgentService.downloadDocument(filename);
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
      } else {
        // Sinon, essayer de télécharger via le service
        const blob = await legalAgentService.downloadDocument(filename);
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('Download error:', error);
      // Fallback: ouvrir dans un nouvel onglet si c'est une URL
      if (url && url.startsWith('http')) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const createNewConversation = async () => {
    await createSession();
    setMessages([{
      role: "assistant",
      content: "Hello, I am your **Legal Assistant**.\n\nHow can I assist you today?",
      timestamp: new Date(),
    }]);
    setSelectedSession("new");
  };

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">

          {/* CARD HISTORIQUE */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full flex flex-col">
              <div className="p-5 border-b border-gray-200">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-medium text-gray-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-blue-600"/>
                    Sessions
                  </h3>
                </div>
                <p className="text-xs text-gray-600 font-medium">Vos consultations légales</p>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <button
                  onClick={createNewConversation}
                  className="w-full p-3 bg-gradient-to-r from-blue-500/90 to-indigo-500/90 hover:from-blue-600 hover:to-indigo-600 text-white rounded-xl font-semibold text-sm transition-all duration-200 shadow-sm hover:shadow-md hover:-translate-y-0.5 flex items-center justify-center gap-2 group"
                >
                  <Plus className="w-3 h-3 group-hover:scale-110 transition-transform"/>
                  Nouvelle consultation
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
                        selectedSession === session.id
                          ? "bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-300 shadow-sm"
                          : "bg-white/70 border-gray-200/30 hover:bg-gray-50/80"
                      }`}
                    >
                      <div className="flex items-start justify-between mb-1">
                        <div className="font-semibold text-gray-800 truncate flex-1 pr-2 text-xs">
                          {session.title}
                        </div>
                        <div className={`w-1.5 h-1.5 rounded-full ml-1 flex-shrink-0 ${
                          selectedSession === session.id ? 'bg-blue-500' : 'bg-gray-300'
                        }`}/>
                      </div>
                      <div className="text-gray-600 text-xs line-clamp-1 mb-2">{session.preview}</div>
                      <div className="flex justify-between items-center text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-2.5 h-2.5"/>
                          {session.messageCount}
                        </span>
                        <span className="font-mono text-[10px]">
                          {formatDateShort(session.lastActivity)}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* CARD CHATBOT */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full flex flex-col max-h-[calc(100vh-4rem)]">
              {/* Header Chat */}
              <div className="p-5 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Legal Assistant</h2>
                
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {loadingHistory ? (
                  <div className="flex justify-center items-center h-32">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600"/>
                  </div>
                ) : (
                  <>
                    {messages.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-2xl rounded-lg px-4 py-3 ${
                          msg.role === "user"
                            ? "bg-gray-800 text-white"
                            : "bg-gray-50 text-gray-900 border border-gray-200"
                        }`}>
                          <div className="text-sm leading-relaxed whitespace-pre-wrap"
                               dangerouslySetInnerHTML={{ __html: msg.content.replace(/\n/g, "<br>") }} />

                          {msg.files && msg.files.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-gray-200">
                              <div className="flex items-center gap-2 mb-3">
                                <FileText className="w-4 h-4 text-blue-600" />
                                <span className="text-sm font-medium text-gray-700">
                                  Documents générés ({msg.files.length})
                                </span>
                              </div>
                              <div className="space-y-2">
                                {msg.files.map((f, idx) => (
                                  <div 
                                    key={idx}
                                    className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all group"
                                  >
                                    <div className="flex items-center gap-3">
                                      {getFileIcon(f.name)}
                                      <div>
                                        <div className="font-medium text-gray-900 text-sm">
                                          {f.name}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                          Document juridique
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() => downloadDocument(f.name, f.url)}
                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all flex items-center gap-1 group"
                                        title="Télécharger"
                                      >
                                        <Download className="w-4 h-4" />
                                        <span className="text-xs font-medium hidden group-hover:inline">
                                          Télécharger
                                        </span>
                                      </button>
                                      {f.url.startsWith('http') && (
                                        <button
                                          onClick={() => window.open(f.url, '_blank', 'noopener,noreferrer')}
                                          className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                                          title="Ouvrir dans un nouvel onglet"
                                        >
                                          <ExternalLink className="w-4 h-4" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {(isLoading || uploading) && (
                      <div className="flex justify-start">
                        <div className="bg-gray-50 rounded-lg px-4 py-3 border border-gray-200 flex items-center gap-2">
                          <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
                          <span className="text-sm text-gray-500">
                            {uploading ? "Uploading file..." : "Thinking..."}
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="p-5 border-t border-gray-200">
                {file && (
                  <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {getFileIcon(file.name)}
                      <span className="text-sm font-medium text-blue-900">{file.name}</span>
                      <span className="text-xs text-blue-600">
                        ({formatFileSize(file.size)})
                      </span>
                    </div>
                    <button
                      onClick={resetFileInput}
                      className="p-1 hover:bg-red-100 rounded"
                    >
                      <X className="w-4 h-4 text-red-500"/>
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-3">
                  <button
                    onClick={triggerFileUpload}
                    disabled={uploading}
                    className="p-3 rounded-xl border border-gray-300 hover:bg-gray-50 hover:border-gray-400 transition-all text-gray-600 disabled:opacity-50"
                    title="Upload file"
                  >
                    {uploading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.rtf,.xls,.xlsx"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  <div className="flex-1 relative">
                    <textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => {
                        setInput(e.target.value);
                        adjustTextareaHeight();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          sendMessage();
                        }
                      }}
                      onInput={adjustTextareaHeight}
                      placeholder="Posez votre question juridique ou demandez un contrat..."
                      className="w-full resize-none rounded-xl px-4 py-3 pr-12 text-sm
                               border-2 border-gray-200 
                               focus:border-blue-500 focus:ring-4 focus:ring-blue-100 
                               focus:outline-none transition-all duration-200
                               min-h-12 max-h-32 scrollbar-thin"
                      rows={1}
                      disabled={isLoading || uploading}
                    />
                  </div>

                  <button
                    onClick={sendMessage}
                    disabled={!input.trim() || isLoading || uploading || !!(file && !input.trim())}
                    className={`p-3 rounded-xl transition-all duration-200 flex items-center justify-center ${
                      (input.trim() || file) && !isLoading && !uploading
                        ? "bg-blue-600 text-white hover:bg-blue-700 shadow-md"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                  >
                    {isLoading || uploading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : file && !input.trim() ? (
                      <span className="text-xs font-medium" onClick={handleFileUpload}>
                        Upload
                      </span>
                    ) : (
                      <Send className="w-5 h-5" />
                    )}
                  </button>
                </div>

                <div className="mt-3 text-center">
                  <p className="text-xs text-gray-500">
                    Demandez un contrat personnalisé, analysez un document ou posez vos questions juridiques.
                  </p>
                  <div className="flex items-center justify-center gap-3 mt-2 text-xs text-gray-600">
                    <div className="flex items-center gap-1">
                      <FileText className="w-3 h-3 text-blue-500" />
                      <span>Contrats DOCX</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <File className="w-3 h-3 text-red-500" />
                      <span>Analyse PDF</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <FileSpreadsheet className="w-3 h-3 text-green-500" />
                      <span>Documents Excel</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
} 