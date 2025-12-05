import React, { useState, useEffect, useRef } from "react";
import { 
  Send, 
  FileText, 
  Loader2, 
  Upload, 
  Plus, 
  X, 
  FileSpreadsheet,
  File,
  Download,
  Trash2,
  FileIcon,
  Clock
} from "lucide-react";
import { legalAgentService, LegalAgentSessionInfo } from "../../../api/legalAgent";

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  files?: { name: string; url: string; type: string }[];
}

// Fonction pour extraire les fichiers
const extractAllFilesFromMessage = (content: string): Array<{ name: string; url: string; type: string }> => {
  const files: Array<{ name: string; url: string; type: string }> = [];

  if (!content) return files;

  // Chercher les patterns markdown [fichier](url)
  const markdownRegex = /\[([^\]]+)\]\((https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\)/gi;
  let markdownMatch;
  while ((markdownMatch = markdownRegex.exec(content)) !== null) {
    const fileName = markdownMatch[1].trim();
    const fileUrl = markdownMatch[2].trim();
    const fileType = markdownMatch[3].toLowerCase();
    
    if (!files.some(f => f.url === fileUrl)) {
      files.push({ 
        name: fileName, 
        url: fileUrl,
        type: fileType
      });
    }
  }

  // Chercher les URLs directes
  const rawUrlRegex = /(https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\b/gi;
  const rawMatches = content.match(rawUrlRegex) || [];
  rawMatches.forEach((url) => {
    if (!files.some((f) => f.url === url.trim())) {
      const fileName = decodeURIComponent(url.split("/").pop() || `document_${Date.now()}.docx`).replace(
        /[?#].*$/,
        ""
      );
      const fileType = fileName.split('.').pop()?.toLowerCase() || 'docx';
      files.push({ 
        name: fileName, 
        url: url.trim(),
        type: fileType
      });
    }
  });

  // Chercher les mentions de fichiers sans URL explicite
  const fileNameRegex = /([A-Za-z0-9À-ÿ_\-.()\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\b/gi;
  const fileNameMatches = content.match(fileNameRegex) || [];
  
  fileNameMatches.forEach(fileName => {
    const cleanName = fileName.trim();
    const fileType = cleanName.split('.').pop()?.toLowerCase() || 'docx';
    
    // Vérifier si le nom de fichier est déjà dans une URL
    const hasUrl = files.some(f => f.name === cleanName || f.name.includes(cleanName));
    
    if (!hasUrl) {
      const encodedName = encodeURIComponent(cleanName);
      const url = `/api/legal-agent/download/${encodedName}`;
      
      files.push({ 
        name: cleanName, 
        url,
        type: fileType
      });
    }
  });

  return files;
};

// Fonction pour nettoyer le message
const cleanMessageContent = (content: string): string => {
  if (!content) return "";

  let cleaned = content;

  // Garder les liens markdown pour l'affichage, mais pas pour le nettoyage
  // On ne supprime que les URLs brutes
  cleaned = cleaned.replace(/https?:\/\/[^\s"']+\.(docx|pdf|txt|rtf|xlsx|xls|csv)\b/gi, "");
  
  // Phrases spécifiques à supprimer
  const phrases = [
    /Souhaitez-vous que je vous fournisse un lien de téléchargement ou préférez-vous un autre type de document\s*\?/gi,
    /N’hésitez pas à me dire si vous souhaitez apporter des modifications au contenu\./gi,
    /Vous pouvez télécharger le document au format DOCX ici\s*:/gi,
    /Télécharger le document\s*:/gi,
    /Document disponible\s*:/gi,
    /Cliquez sur le lien pour télécharger\s*:/gi,
    /Voici votre document\s*:/gi,
    /Le document est prêt\s*:/gi,
    /Génération de document\s*:/gi,
    /Document généré\s*:/gi,
    /Fichier généré\s*:/gi,
    /Voici le document généré\s*:/gi,
    /Le document a été généré\s*:/gi,
    /Vous pouvez maintenant télécharger\s*:/gi,
  ];
  phrases.forEach((regex) => (cleaned = cleaned.replace(regex, "")));

  // Nettoyer les espaces
  cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, "\n\n").trim();

  // Message par défaut si vide
  if (!cleaned) {
    cleaned = "Votre document juridique a été généré avec succès.";
  }

  return cleaned;
};

// Fonction pour extraire le titre
const extractConversationTitle = (message: string): string => {
  if (!message) return "Nouvelle consultation";
  
  const words = message.split(/\s+/).filter(word => word.length > 0);
  if (words.length === 0) return "Nouvelle consultation";
  
  const firstWords = words.slice(0, 4).join(' ');
  return firstWords.length > 30 ? firstWords.substring(0, 30) + '...' : firstWords;
};

const getFileIcon = (filename: string, type?: string) => {
  const ext = type || filename.toLowerCase().split('.').pop();
  switch (ext) {
    case 'docx': case 'doc': 
      return <FileText className="w-4 h-4 text-blue-600" />;
    case 'pdf': 
      return <File className="w-4 h-4 text-red-600" />;
    case 'xlsx': case 'xls': case 'csv': 
      return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
    case 'txt': case 'rtf':
      return <FileIcon className="w-4 h-4 text-gray-600" />;
    default: 
      return <File className="w-4 h-4 text-gray-600" />;
  }
};

const getFileTypeLabel = (type: string): string => {
  switch (type) {
    case 'docx': case 'doc': return 'Document Word';
    case 'pdf': return 'PDF';
    case 'xlsx': case 'xls': case 'csv': return 'Feuille de calcul';
    case 'txt': return 'Texte brut';
    case 'rtf': return 'Texte enrichi';
    default: return 'Document';
  }
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDateShort = (dateString: string) => {
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('fr-FR', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

export default function LegalAgentChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Bonjour, je suis votre **Assistant Juridique**.\n\nJe peux vous aider à rédiger des documents juridiques (contrats, lettres, actes, etc.) et vous fournir des conseils juridiques.\n\nQue souhaitez-vous faire aujourd'hui ?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<LegalAgentSessionInfo[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>("new");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState<{[key: string]: boolean}>({});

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

  const createSession = async (userMessage?: string): Promise<string> => {
    try {
      setIsLoading(true);
      const response = await legalAgentService.createSession();
      const newSessionId = response.session_id;
      setSessionId(newSessionId);

      const newSession: LegalAgentSessionInfo = {
        id: newSessionId,
        title: extractConversationTitle(userMessage || "Nouvelle consultation"),
        preview: "Nouvelle session",
        lastActivity: new Date().toISOString(),
        messageCount: 1,
      };

      await legalAgentService.saveSession(newSession);
      await loadSessions();
      
      return newSessionId;
    } catch (error) {
      console.error("Failed to create session:", error);
      const localId = `local_${Date.now()}`;
      setSessionId(localId);
      
      const localSession: LegalAgentSessionInfo = {
        id: localId,
        title: "Session locale",
        preview: "Enregistré localement",
        lastActivity: new Date().toISOString(),
        messageCount: 1,
      };
      
      await legalAgentService.saveSession(localSession);
      await loadSessions();
      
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
        content: "Bonjour, je suis votre **Assistant Juridique**.\n\nJe peux vous aider à rédiger des documents juridiques (contrats, lettres, actes, etc.) et vous fournir des conseils juridiques.\n\nQue souhaitez-vous faire aujourd'hui ?",
        timestamp: new Date(),
      }]);
      setSelectedSession("new");
      return;
    }

    setLoadingHistory(true);
    setSelectedSession(sessionIdToLoad);

    try {
      const history = await legalAgentService.getHistory(sessionIdToLoad);
      
      const formattedMessages: Message[] = history.messages.map(msg => {
        const extractedFiles = extractAllFilesFromMessage(msg.content);
        const combinedFiles = [...(msg.files || []), ...extractedFiles];
        
        const uniqueFiles = combinedFiles.filter((file, index, self) =>
          index === self.findIndex(f => f.name === file.name && f.url === file.url)
        );

        return {
          role: msg.role,
          content: cleanMessageContent(msg.content),
          timestamp: new Date(),
          files: uniqueFiles.length > 0 ? uniqueFiles.map(f => ({
            ...f,
            type: f.name.split('.').pop()?.toLowerCase() || 'docx'
          })) : undefined
        };
      });

      setMessages(formattedMessages.length > 0 ? formattedMessages : [{
        role: "assistant",
        content: `Session ${sessionIdToLoad.slice(0, 8)}... chargée`,
        timestamp: new Date(),
      }]);
      setSessionId(sessionIdToLoad);
      
    } catch (error) {
      console.error("Erreur chargement session:", error);
      setMessages([{
        role: "assistant",
        content: "Session introuvable. Créons une nouvelle consultation.",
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

    const userMsg: Message = { 
      role: "user", 
      content: currentInput, 
      timestamp: new Date() 
    };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      let currentSessionId = sessionId;
      if (!currentSessionId) {
        currentSessionId = await createSession(currentInput);
      }

      const response = await legalAgentService.sendMessage(currentInput, currentSessionId!);
      
      // Extraire les fichiers de la réponse
      const extractedFiles = extractAllFilesFromMessage(response.content);
      const allFiles = [...(response.files || []), ...extractedFiles];
      
      const uniqueFiles = allFiles.filter((file, index, self) =>
        index === self.findIndex(f => f.name === file.name && f.url === file.url)
      ).map(f => ({
        ...f,
        type: f.name.split('.').pop()?.toLowerCase() || 'docx'
      }));

      const assistantMsg: Message = {
        role: "assistant",
        content: cleanMessageContent(response.content),
        timestamp: new Date(),
        files: uniqueFiles.length > 0 ? uniqueFiles : undefined
      };

      setMessages(prev => [...prev, assistantMsg]);

      // Mettre à jour la session
      const sessionToUpdate = sessions.find(s => s.id === currentSessionId);
      if (sessionToUpdate) {
        const updated: LegalAgentSessionInfo = {
          ...sessionToUpdate,
          title: extractConversationTitle(currentInput),
          preview: uniqueFiles.length > 0 
            ? `${uniqueFiles.length} document(s) généré(s)` 
            : assistantMsg.content.substring(0, 50) + (assistantMsg.content.length > 50 ? "..." : ""),
          lastActivity: new Date().toISOString(),
          messageCount: (sessionToUpdate.messageCount || 0) + 1
        };
        await legalAgentService.saveSession(updated);
        await loadSessions();
      }

    } catch (error: any) {
      console.error("Erreur envoi message:", error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Désolé, je rencontre un problème. Veuillez réessayer.",
        timestamp: new Date(),
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const downloadDocument = async (filename: string, url?: string, fileType?: string) => {
    try {
      setIsDownloading(prev => ({ ...prev, [filename]: true }));
      
      if (url && url.startsWith('http')) {
        await legalAgentService.downloadDocumentByUrl(url, filename);
      } else {
        const blob = await legalAgentService.downloadDocument(filename);
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(downloadUrl);
      }
      
    } catch (error) {
      console.error("Erreur téléchargement:", error);
      alert(`Impossible de télécharger "${filename}". Veuillez réessayer.`);
    } finally {
      setIsDownloading(prev => ({ ...prev, [filename]: false }));
    }
  };

  const handleFileUpload = async () => {
    if (!file) return;
    
    setUploading(true);
    try {
      const result = await legalAgentService.uploadFile(file);
      console.log("Fichier uploadé:", result);
      setMessages(prev => [...prev, {
        role: "user",
        content: `J'ai joint le fichier : ${file.name}`,
        timestamp: new Date(),
      }]);
      setFile(null);
    } catch (error) {
      console.error("Erreur upload:", error);
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setFile(e.target.files[0]);
      e.target.value = '';
    }
  };

  const triggerFileUpload = () => fileInputRef.current?.click();

  const resetFileInput = () => { 
    setFile(null); 
    if (fileInputRef.current) fileInputRef.current.value = ''; 
  };

  const createNewConversation = async () => {
    await createSession();
    setMessages([{
      role: "assistant",
      content: "Bonjour, je suis votre **Assistant Juridique**.\n\nJe peux vous aider à rédiger des documents juridiques (contrats, lettres, actes, etc.) et vous fournir des conseils juridiques.\n\nQue souhaitez-vous faire aujourd'hui ?",
      timestamp: new Date(),
    }]);
    setSelectedSession("new");
    setSessionId(null);
  };

  const deleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (confirm("Voulez-vous vraiment supprimer cette session ?")) {
      try {
        const sessionsFromStorage = await legalAgentService.getSessions();
        const updatedSessions = sessionsFromStorage.filter(s => s.id !== sessionId);
        
        localStorage.setItem("legal_sessions", JSON.stringify(updatedSessions));
        setSessions(updatedSessions);
        
        if (selectedSession === sessionId) {
          await createNewConversation();
        }
      } catch (error) {
        console.error("Erreur suppression session:", error);
      }
    }
  };

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="h-[calc(100vh-var(--header-height)-var(--footer-height))] flex bg-gray-50">
      {/* Sidebar avec scrollbar stylisée */}
      <div className="w-64 bg-white border-r border-gray-200 h-full flex flex-col">
        <div className="p-3 border-b border-gray-200 flex-shrink-0">
          <button
            onClick={createNewConversation}
            className="w-full py-2.5 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-medium rounded-lg text-sm transition flex items-center justify-center gap-2"
          >
            <Plus size={16} />
            Nouvelle consultation
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 hover:scrollbar-thumb-gray-400">
          {loadingHistory && (
            <div className="flex justify-center p-4">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            </div>
          )}
          
          {sessions.map(session => (
            <div key={session.id} className="relative group mb-2">
              <button 
                onClick={() => loadSession(session.id)}
                className={`w-full p-3 text-left rounded-lg cursor-pointer transition-all duration-150 ${
                  selectedSession === session.id 
                    ? "bg-blue-50 border border-blue-200 shadow-sm" 
                    : "hover:bg-gray-50 border border-transparent hover:border-gray-200"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 pt-0.5">
                    {session.id.includes('local') ? (
                      <FileIcon className="text-gray-400" size={14} />
                    ) : (
                      <FileText className="text-blue-500" size={14} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 text-sm truncate">
                      {session.title}
                    </p>
                    <p className="text-xs text-gray-500 mt-1 truncate">
                      {session.preview}
                    </p>
                    <div className="flex items-center gap-1 mt-1">
                      <Clock size={10} className="text-gray-400" />
                      <p className="text-xs text-gray-400">
                        {formatDateShort(session.lastActivity)}
                      </p>
                    </div>
                  </div>
                </div>
              </button>
              
              <button
                onClick={(e) => deleteSession(session.id, e)}
                className="absolute right-2 top-2 p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-100 rounded"
                title="Supprimer la session"
              >
                <Trash2 size={14} className="text-red-500" />
              </button>
            </div>
          ))}
          
          {sessions.length === 0 && !loadingHistory && (
            <div className="text-center py-4 text-gray-500 text-sm">
              <FileText className="w-8 h-8 mx-auto mb-2 text-gray-300" />
              <p>Aucune session</p>
              <p className="text-xs text-gray-400 mt-1">Commencez une nouvelle consultation</p>
            </div>
          )}
        </div>
      </div>

      {/* Zone principale - Chat */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Messages avec scrollbar stylisée */}
        <div className="flex-1 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent hover:scrollbar-thumb-gray-400">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.map((msg, i) => (
              <div 
                key={i} 
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  msg.role === "user"
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                    : "bg-white border border-gray-200 text-gray-800 shadow-sm"
                }`}>
                  <div 
                    className="whitespace-pre-wrap text-sm leading-relaxed"
                    dangerouslySetInnerHTML={{
                      __html: msg.content
                        .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
                        .replace(/\n/g, "<br>")
                        // Garder les liens markdown pour l'affichage
                        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-blue-600 hover:underline" target="_blank">$1</a>')
                    }} 
                  />

                  {msg.files && msg.files.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-gray-300">
                      <div className="flex items-center gap-2 mb-3">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <span className="text-sm font-medium">
                          Documents générés ({msg.files.length})
                        </span>
                      </div>
                      <div className="space-y-3">
                        {msg.files.map((f, idx) => (
                          <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-200 hover:border-blue-300 transition-all group">
                            <div className="flex items-center gap-3 min-w-0">
                              {getFileIcon(f.name, f.type)}
                              <div className="min-w-0">
                                <div className="font-medium text-gray-900 text-sm truncate">
                                  {f.name}
                                </div>
                                <div className="text-xs text-gray-500 mt-0.5">
                                  {getFileTypeLabel(f.type)} • Prêt à télécharger
                                </div>
                              </div>
                            </div>
                            <button
                              onClick={() => downloadDocument(f.name, f.url, f.type)}
                              disabled={isDownloading[f.name]}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                              title={`Télécharger ${f.name}`}
                            >
                              {isDownloading[f.name] ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <>
                                  <Download className="w-4 h-4" />
                                  <span className="text-xs font-medium hidden lg:inline">
                                    Télécharger
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-white border border-gray-200 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="flex space-x-1">
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" style={{ animationDelay: '150ms' }} />
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
                    </div>
                    <div className="flex-1">
                      <span className="text-sm text-gray-600 font-medium">
                        Génération en cours...
                      </span>
                      <p className="text-xs text-gray-500 mt-1">
                        L'assistant prépare votre document
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Zone de saisie */}
        <div className="border-t border-gray-200 bg-white p-4 flex-shrink-0">
          <div className="max-w-3xl mx-auto">
            {file && (
              <div className="mb-3 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {getFileIcon(file.name)}
                  <div>
                    <div className="text-sm font-medium text-blue-900">{file.name}</div>
                    <div className="text-xs text-blue-700">
                      {formatFileSize(file.size)} • Prêt à être uploadé
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {uploading && (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  )}
                  <button 
                    onClick={resetFileInput}
                    className="p-1.5 hover:bg-red-50 rounded-lg transition-colors"
                    title="Supprimer le fichier"
                  >
                    <X className="w-4 h-4 text-red-500"/>
                  </button>
                </div>
              </div>
            )}

            <div className="relative">
              <input 
                ref={fileInputRef} 
                type="file" 
                className="hidden" 
                onChange={handleFileChange} 
                accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf" 
              />

              <div className="relative bg-gradient-to-r from-gray-50 to-gray-100 border border-gray-300 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all duration-200 shadow-sm">
                <button
                  onClick={triggerFileUpload}
                  disabled={uploading || isLoading}
                  className={`absolute left-3 top-1/2 -translate-y-1/2 p-2 transition-all rounded-lg ${
                    uploading || isLoading
                      ? 'text-gray-400 cursor-not-allowed'
                      : 'text-gray-600 hover:text-blue-600 hover:bg-white hover:shadow-sm'
                  }`}
                  title="Joindre un fichier"
                >
                  {uploading ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Upload size={18} />
                  )}
                </button>

                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); adjustTextareaHeight(); }}
                  onKeyDown={handleKeyPress}
                  placeholder="Décrivez le document juridique dont vous avez besoin..."
                  disabled={isLoading || uploading}
                  className="w-full p-3 pl-12 pr-12 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  rows={1}
                  style={{ 
                    minHeight: '44px',
                    maxHeight: '120px'
                  }}
                />

                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || isLoading || uploading}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-xl transition-all ${
                    !input.trim() || isLoading || uploading
                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white hover:shadow-md active:scale-95'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Send size={18} />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Styles globaux pour les scrollbars */}
      <style >{`
        /* Scrollbar pour Webkit (Chrome, Safari, Edge) */
        .scrollbar-thin::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-track {
          background: transparent;
          border-radius: 4px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: #d1d5db; /* gray-300 */
          border-radius: 4px;
          transition: background 0.2s ease;
        }
        
        .scrollbar-thin::-webkit-scrollbar-thumb:hover {
          background: #9ca3af; /* gray-400 */
        }
        
        .scrollbar-thin::-webkit-scrollbar-track:hover {
          background: #f3f4f6; /* gray-100 */
        }
        
        .scrollbar-track-gray-100::-webkit-scrollbar-track {
          background: #f3f4f6;
        }
        
        .scrollbar-track-transparent::-webkit-scrollbar-track {
          background: transparent;
        }
        
        /* Scrollbar pour Firefox */
        .scrollbar-thin {
          scrollbar-width: thin;
          scrollbar-color: #d1d5db transparent;
        }
        
        .scrollbar-thin:hover {
          scrollbar-color: #9ca3af transparent;
        }
        
        .scrollbar-track-gray-100 {
          scrollbar-color: #d1d5db #f3f4f6;
        }
        
        /* Cache la scrollbar mais permet le scroll */
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
      `}</style>
    </div>
  );
}