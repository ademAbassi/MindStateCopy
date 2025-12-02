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
  Trash2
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
  documents?: { name: string; url: string }[];
}

// Nouvelle fonction pour détecter les fichiers
const extractAllFilesFromMessage = (content: string): Array<{ name: string; url: string }> => {
  const files: Array<{ name: string; url: string }> = [];

  if (!content) return files;

  // Détecter les fichiers .docx dans le texte
  const fileNameRegex = /([A-Za-z0-9À-ÿ_\-.()\s]+\.docx)/gi;
  const matches = content.match(fileNameRegex) || [];

  matches.forEach(fileName => {
    const cleanName = fileName.trim();
    const encodedName = encodeURIComponent(cleanName);
    const url = `/api/legal-agent/download/${encodedName}`;

    if (!files.some(f => f.name === cleanName)) {
      files.push({ name: cleanName, url });
    }
  });

  // Détecter les URLs de fichiers
  const urlRegex = /(https?:\/\/[^\s]+\.docx)/gi;
  const urlMatches = content.match(urlRegex) || [];

  urlMatches.forEach(url => {
    const cleanUrl = url.trim();
    const fileName = decodeURIComponent(cleanUrl.split('/').pop() || `document_${Date.now()}.docx`);
    
    if (!files.some(f => f.url === cleanUrl)) {
      files.push({ name: fileName, url: cleanUrl });
    }
  });

  return files;
};

// Nettoyer le message (garder seulement le texte utile)
const cleanMessageContent = (content: string): string => {
  if (!content) return "";

  let cleaned = content;

  // Supprimer les URLs de fichiers
  cleaned = cleaned.replace(/https?:\/\/[^\s"']+\.docx/gi, "");
  
  // Supprimer les références Markdown de fichiers
  cleaned = cleaned.replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\.docx\)/gi, "");
  
  // Supprimer les noms de fichiers .docx
  cleaned = cleaned.replace(/([A-Za-z0-9À-ÿ_\-.()\s]+\.docx)/gi, "");

  // Phrases spécifiques à supprimer
  const phrasesToRemove = [
    /Vous pouvez télécharger le document au format DOCX ici\s*:/gi,
    /Télécharger le document\s*:/gi,
    /Document disponible\s*:/gi,
    /Cliquez sur le lien pour télécharger\s*:/gi,
    /Voici votre document\s*:/gi,
    /Le document est prêt\s*:/gi,
    /Génération de document\s*:/gi,
    /Document généré\s*:/gi,
    /Fichier généré\s*:/gi,
  ];
  
  phrasesToRemove.forEach(regex => {
    cleaned = cleaned.replace(regex, "");
  });

  // Nettoyer les espaces
  cleaned = cleaned
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .replace(/^\s+|\s+$/g, '')
    .trim();

  // Message par défaut si vide
  if (!cleaned || cleaned.length < 10) {
    return "Votre document juridique a été généré avec succès. Vous pouvez le télécharger ci-dessous.";
  }

  return cleaned;
};

// Fonction pour extraire le titre de la conversation
const extractConversationTitle = (message: string): string => {
  if (!message) return "Nouvelle consultation";
  
  // Prendre les premiers mots du premier message
  const words = message.split(/\s+/).filter(word => word.length > 0);
  if (words.length === 0) return "Nouvelle consultation";
  
  const firstWords = words.slice(0, 4).join(' ');
  return firstWords.length > 30 ? firstWords.substring(0, 30) + '...' : firstWords;
};

const getFileIcon = (filename: string) => {
  const ext = filename.toLowerCase().split('.').pop();
  switch (ext) {
    case 'docx': case 'doc': return <FileText className="w-4 h-4 text-blue-600" />;
    case 'pdf': return <File className="w-4 h-4 text-red-600" />;
    case 'xlsx': case 'xls': case 'csv': return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
    default: return <File className="w-4 h-4 text-gray-600" />;
  }
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export default function LegalAgentChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Bonjour, je suis votre **Assistant Juridique**.\n\nComment puis-je vous aider aujourd'hui ?",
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
  const [documentHistory, setDocumentHistory] = useState<{[key: string]: { name: string; url: string }[]}>({});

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

  const formatDateShort = (date: string) => {
    return new Intl.DateTimeFormat('fr-FR', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(date));
  };

  const createSession = async (userMessage?: string): Promise<string> => {
    try {
      setIsLoading(true);
      const response = await legalAgentService.createSession();
      const newSessionId = response.session_id;
      setSessionId(newSessionId);

      // Créer la session dans l'historique local
      const newSession: SessionInfo = {
        id: newSessionId,
        title: extractConversationTitle(userMessage || "Nouvelle consultation"),
        preview: "Nouvelle session",
        lastActivity: new Date().toISOString(),
        messageCount: 1,
        documents: []
      };

      await legalAgentService.saveSession(newSession);
      await loadSessions();
      
      return newSessionId;
    } catch (error) {
      console.error("Failed to create session:", error);
      // Session locale en cas d'erreur
      const localId = `local_${Date.now()}`;
      setSessionId(localId);
      
      const localSession: SessionInfo = {
        id: localId,
        title: "Session locale",
        preview: "Enregistré localement",
        lastActivity: new Date().toISOString(),
        messageCount: 1,
        documents: []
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
        content: "Bonjour, je suis votre **Assistant Juridique**.\n\nComment puis-je vous aider aujourd'hui ?",
        timestamp: new Date(),
      }]);
      setSelectedSession("new");
      return;
    }

    setLoadingHistory(true);
    setSelectedSession(sessionIdToLoad);

    try {
      const history = await legalAgentService.getHistory(sessionIdToLoad);
      
      // Traiter chaque message pour extraire les fichiers
      const formattedMessages: Message[] = history.messages.map(msg => {
        const extractedFiles = extractAllFilesFromMessage(msg.content);
        const combinedFiles = [...(msg.files || []), ...extractedFiles];
        
        // Éliminer les doublons
        const uniqueFiles = combinedFiles.filter((file, index, self) =>
          index === self.findIndex(f => f.name === file.name && f.url === file.url)
        );

        return {
          role: msg.role as "user" | "assistant",
          content: cleanMessageContent(msg.content),
          timestamp: new Date(),
          files: uniqueFiles.length > 0 ? uniqueFiles : undefined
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

  const saveDocumentsToSession = async (sessionId: string, files: { name: string; url: string }[]) => {
    try {
      const sessions = await legalAgentService.getSessions();
      const sessionIndex = sessions.findIndex(s => s.id === sessionId);
      
      if (sessionIndex !== -1) {
        const session = sessions[sessionIndex];
        const existingDocs = session.documents || [];
        
        // Fusionner et éliminer les doublons
        const allDocs = [...existingDocs, ...files];
        const uniqueDocs = allDocs.filter((doc, index, self) =>
          index === self.findIndex(d => d.name === doc.name && d.url === doc.url)
        );
        
        const updatedSession: SessionInfo = {
          ...session,
          documents: uniqueDocs,
          preview: `${uniqueDocs.length} document(s) généré(s)`,
          lastActivity: new Date().toISOString()
        };
        
        await legalAgentService.saveSession(updatedSession);
        await loadSessions();
      }
    } catch (error) {
      console.error("Erreur sauvegarde documents:", error);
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

      // Envoyer le message
      const response = await legalAgentService.sendMessage(currentInput, currentSessionId!);
      
      // Extraire les fichiers de la réponse
      const extractedFiles = extractAllFilesFromMessage(response.content);
      const allFiles = [...(response.files || []), ...extractedFiles];
      const uniqueFiles = allFiles.filter((file, index, self) =>
        index === self.findIndex(f => f.name === file.name && f.url === file.url)
      );

      const assistantMsg: Message = {
        role: "assistant",
        content: cleanMessageContent(response.content),
        timestamp: new Date(),
        files: uniqueFiles.length > 0 ? uniqueFiles : undefined
      };

      setMessages(prev => [...prev, assistantMsg]);

      // Sauvegarder les documents dans la session
      if (uniqueFiles.length > 0) {
        await saveDocumentsToSession(currentSessionId, uniqueFiles);
      }

      // Mettre à jour la session dans la liste
      const sessionToUpdate = sessions.find(s => s.id === currentSessionId);
      if (sessionToUpdate) {
        const updated: SessionInfo = {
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

  const downloadDocument = async (filename: string) => {
    try {
      const blob = await legalAgentService.downloadDocument(filename);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Erreur téléchargement:", error);
      alert(`Impossible de télécharger "${filename}". Le document est peut-être en cours de génération.`);
    }
  };

  const handleFileUpload = async () => {
    if (!file) return;
    
    setUploading(true);
    try {
      const result = await legalAgentService.uploadFile(file);
      console.log("Fichier uploadé:", result);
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
      content: "Bonjour, je suis votre **Assistant Juridique**.\n\nComment puis-je vous aider aujourd'hui ?",
      timestamp: new Date(),
    }]);
    setSelectedSession("new");
    setSessionId(null);
  };

  const deleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (confirm("Voulez-vous vraiment supprimer cette session ?")) {
      try {
        const updatedSessions = sessions.filter(s => s.id !== sessionId);
        
        // Simuler la suppression du localStorage
        if (typeof window !== 'undefined') {
          const storedSessions = localStorage.getItem("legal_sessions");
          if (storedSessions) {
            const sessionsArray = JSON.parse(storedSessions);
            const filtered = sessionsArray.filter((s: SessionInfo) => s.id !== sessionId);
            localStorage.setItem("legal_sessions", JSON.stringify(filtered));
          }
        }
        
        setSessions(updatedSessions);
        
        // Si la session actuelle est supprimée, créer une nouvelle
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

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">

          {/* SIDEBAR */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full flex flex-col">
              <div className="p-5 border-b border-gray-200">
                <h3 className="font-medium text-gray-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600"/> Historique des sessions
                </h3>
              </div>
              
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <button 
                  onClick={createNewConversation} 
                  className="w-full p-3 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
                >
                  <Plus className="w-4 h-4"/> Nouvelle consultation
                </button>
                
                {loadingHistory && (
                  <div className="flex justify-center p-4">
                    <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                  </div>
                )}
                
                {sessions.map(session => (
                  <div key={session.id} className="relative group">
                    <button 
                      onClick={() => loadSession(session.id)}
                      className={`w-full p-3 text-left rounded-xl border text-sm transition-all ${selectedSession === session.id ? "bg-blue-50 border-blue-300" : "border-gray-200 hover:bg-gray-50"}`}
                    >
                      <div className="font-semibold text-gray-800 truncate">{session.title}</div>
                      <div className="text-xs text-gray-600 truncate">{session.preview}</div>
                      {session.documents && session.documents.length > 0 && (
                        <div className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                          <FileText className="w-3 h-3" />
                          {session.documents.length} document(s)
                        </div>
                      )}
                      <div className="text-xs text-gray-500 mt-1">{formatDateShort(session.lastActivity)}</div>
                    </button>
                    
                    <button
                      onClick={(e) => deleteSession(session.id, e)}
                      className="absolute right-2 top-2 p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-100 rounded"
                      title="Supprimer la session"
                    >
                      <Trash2 className="w-3 h-3 text-red-500" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CHAT */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full flex flex-col max-h-[calc(100vh-4rem)]">
              <div className="p-5 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Assistant Juridique</h2>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-2xl rounded-lg px-4 py-3 ${msg.role === "user" ? "bg-gray-800 text-white" : "bg-gray-50 text-gray-900 border border-gray-200"}`}>
                      <div className="text-sm whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: msg.content.replace(/\n/g, "<br>") }} />

                      {msg.files && msg.files.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-gray-300">
                          <div className="flex items-center gap-2 mb-3">
                            <FileText className="w-4 h-4 text-blue-600" />
                            <span className="text-sm font-medium">Documents générés ({msg.files.length})</span>
                          </div>
                          <div className="space-y-2">
                            {msg.files.map((f, idx) => (
                              <div key={idx} className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-400 transition-all group">
                                <div className="flex items-center gap-3">
                                  {getFileIcon(f.name)}
                                  <div>
                                    <div className="font-medium text-gray-900 text-sm">{f.name}</div>
                                    <div className="text-xs text-gray-500">Document Word • Cliquez pour télécharger</div>
                                  </div>
                                </div>
                                <button
                                  onClick={() => downloadDocument(f.name)}
                                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all flex items-center gap-1"
                                  title={`Télécharger ${f.name}`}
                                >
                                  <Download className="w-4 h-4" />
                                  <span className="text-xs font-medium hidden group-hover:inline">Télécharger</span>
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
                    <div className="bg-gray-50 rounded-lg px-4 py-3 border border-gray-200 flex items-center gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
                      <span className="text-sm text-gray-500">Génération du document en cours...</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* INPUT */}
              <div className="p-5 border-t border-gray-200">
                {file && (
                  <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {getFileIcon(file.name)}
                      <span className="text-sm font-medium text-blue-900">{file.name}</span>
                      <span className="text-xs text-blue-600">({formatFileSize(file.size)})</span>
                    </div>
                    <button onClick={resetFileInput} className="p-1 hover:bg-red-100 rounded">
                      <X className="w-4 h-4 text-red-500"/>
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-3">
                  <button 
                    onClick={triggerFileUpload} 
                    className="p-3 rounded-xl border border-gray-300 hover:bg-gray-50 transition-colors"
                    title="Joindre un fichier"
                  >
                    <Upload className="w-5 h-5" />
                  </button>
                  <input 
                    ref={fileInputRef} 
                    type="file" 
                    className="hidden" 
                    onChange={handleFileChange} 
                    accept=".pdf,.docx,.txt,.jpg,.png" 
                  />

                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => { setInput(e.target.value); adjustTextareaHeight(); }}
                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), sendMessage())}
                    onInput={adjustTextareaHeight}
                    placeholder="Posez votre question juridique ou demandez la génération d'un document..."
                    className="flex-1 resize-none rounded-xl px-4 py-3 border-2 border-gray-200 focus:border-blue-500 focus:outline-none min-h-12 max-h-32 transition-colors"
                    rows={1}
                  />

                  <button
                    onClick={sendMessage}
                    disabled={!input.trim() || isLoading}
                    className={`p-3 rounded-xl transition-all ${input.trim() && !isLoading ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-gray-200 text-gray-400"}`}
                    title={input.trim() ? "Envoyer le message" : "Écrivez un message"}
                  >
                    {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  </button>
                </div>
                
                <div className="mt-3 text-xs text-gray-500 text-center">
                  <p>💡 Vous pouvez demander la génération de contrats, lettres juridiques, et autres documents légaux.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}