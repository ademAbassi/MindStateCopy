import React, { useState, useEffect, useRef } from "react";
import { 
  Send, FileText, Loader2, Plus, X, 
  FileSpreadsheet, File, Download, Trash2, FileIcon, Clock
} from "lucide-react";
import { legalAgentService, LegalAgentSessionInfo } from "../../../api/legalAgent";

// ——— TES FONCTIONS 100% INTACTES ———
const extractAllFilesFromMessage = (content: string): Array<{ name: string; url: string; type: string }> => {
  const files: Array<{ name: string; url: string; type: string }> = [];
  if (!content) return files;

  const markdownRegex = /\[([^\]]+)\]\((https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\)/gi;
  let markdownMatch;
  while ((markdownMatch = markdownRegex.exec(content)) !== null) {
    const fileName = markdownMatch[1].trim();
    const fileUrl = markdownMatch[2].trim();
    const fileType = markdownMatch[3].toLowerCase();
    if (!files.some(f => f.url === fileUrl)) files.push({ name: fileName, url: fileUrl, type: fileType });
  }

  const rawUrlRegex = /(https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\b/gi;
  const rawMatches = content.match(rawUrlRegex) || [];
  rawMatches.forEach((url) => {
    if (!files.some(f => f.url === url.trim())) {
      const fileName = decodeURIComponent(url.split("/").pop() || `document_${Date.now()}.docx`).replace(/[?#].*$/, "");
      const fileType = fileName.split('.').pop()?.toLowerCase() || 'docx';
      files.push({ name: fileName, url: url.trim(), type: fileType });
    }
  });

  const fileNameRegex = /([A-Za-z0-9À-ÿ_\-.()\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\b/gi;
  const fileNameMatches = content.match(fileNameRegex) || [];
  fileNameMatches.forEach(fileName => {
    const cleanName = fileName.trim();
    const fileType = cleanName.split('.').pop()?.toLowerCase() || 'docx';
    const hasUrl = files.some(f => f.name === cleanName || f.name.includes(cleanName));
    if (!hasUrl) {
      const encodedName = encodeURIComponent(cleanName);
      const url = `/api/legal-agent/download/${encodedName}`;
      files.push({ name: cleanName, url, type: fileType });
    }
  });

  return files;
};

const cleanMessageContent = (content: string): string => {
  if (!content) return "";
  let cleaned = content;
  cleaned = cleaned.replace(/https?:\/\/[^\s"']+\.(docx|pdf|txt|rtf|xlsx|xls|csv)\b/gi, "");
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
  cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
  if (!cleaned) cleaned = "Votre document juridique a été généré avec succès.";
  return cleaned;
};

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
    case 'docx': case 'doc': return <FileText className="w-4 h-4 text-blue-600" />;
    case 'pdf': return <File className="w-4 h-4 text-red-600" />;
    case 'xlsx': case 'xls': case 'csv': return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
    case 'txt': case 'rtf': return <FileIcon className="w-4 h-4 text-gray-600" />;
    default: return <File className="w-4 h-4 text-gray-600" />;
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
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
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
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState<{[key: string]: boolean}>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, isTyping]);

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

    setSelectedSession(sessionIdToLoad);
    try {
      const history = await legalAgentService.getHistory(sessionIdToLoad);
      const formattedMessages: Message[] = history.messages.map(msg => ({
        role: msg.role,
        content: cleanMessageContent(msg.content),
        timestamp: new Date(),
        files: extractAllFilesFromMessage(msg.content).map(f => ({
          ...f,
          type: f.name.split('.').pop()?.toLowerCase() || 'docx'
        }))
      }));
      setMessages(formattedMessages.length > 0 ? formattedMessages : [{ role: "assistant", content: "Session chargée", timestamp: new Date() }]);
      setSessionId(sessionIdToLoad);
    } catch {
      setMessages([{ role: "assistant", content: "Session introuvable.", timestamp: new Date() }]);
      setSessionId(null);
      setSelectedSession("new");
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;
    const currentInput = input.trim();
    setInput("");
    setIsTyping(true);

    const userMsg: Message = { role: "user", content: currentInput, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);

    try {
      let currentSessionId = sessionId;
      if (!currentSessionId) currentSessionId = await createSession(currentInput);

      const response = await legalAgentService.sendMessage(currentInput, currentSessionId!);
      const extractedFiles = extractAllFilesFromMessage(response.content);

      const assistantMsg: Message = {
        role: "assistant",
        content: cleanMessageContent(response.content),
        timestamp: new Date(),
        files: extractedFiles.length > 0 ? extractedFiles.map(f => ({ ...f, type: f.name.split('.').pop()?.toLowerCase() || 'docx' })) : undefined
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Désolé, je rencontre un problème.", timestamp: new Date() }]);
    } finally {
      setIsTyping(false);
    }
  };

  const downloadDocument = async (filename: string, url?: string, fileType?: string) => {
    try {
      setIsDownloading(prev => ({ ...prev, [filename]: true }));
      if (url && url.startsWith('http')) {
        await legalAgentService.downloadDocumentByUrl(url, filename);
      } else {
        const blob = await legalAgentService.downloadDocument(filename);
        const a = document.createElement('a');
        a.href = window.URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error("Erreur téléchargement:", error);
      alert(`Impossible de télécharger "${filename}".`);
    } finally {
      setIsDownloading(prev => ({ ...prev, [filename]: false }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setFile(e.target.files[0]);
      e.target.value = '';
    }
  };

  const triggerFileUpload = () => fileInputRef.current?.click();
  const resetFileInput = () => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; };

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

  const confirmDelete = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteCandidate(sessionId);
  };

  const performDelete = async () => {
    if (!deleteCandidate) return;
    try {
      const sessionsFromStorage = await legalAgentService.getSessions();
      const updatedSessions = sessionsFromStorage.filter(s => s.id !== deleteCandidate);
      localStorage.setItem("legal_sessions", JSON.stringify(updatedSessions));
      setSessions(updatedSessions);
      if (selectedSession === deleteCandidate) await createNewConversation();
    } catch (error) {
      console.error("Erreur suppression session:", error);
    } finally {
      setDeleteCandidate(null);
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
    <>
      <style jsx global>{`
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
            <button onClick={createNewConversation} className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-md">
              <Plus size={18} /> Nouvelle consultation
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {sessions.map(session => (
              <div key={session.id} onClick={() => loadSession(session.id)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${selectedSession === session.id ? "bg-indigo-50 border-indigo-300 shadow-sm" : "bg-gray-50 border-transparent hover:bg-gray-100 hover:border-gray-300"}`}>
                <button onClick={(e) => confirmDelete(session.id, e)}
                  className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-100 rounded-lg transition">
                  <Trash2 size={15} className="text-gray-500" />
                </button>
                <div className="flex items-start gap-3 pr-10">
                  {session.id.includes('local') ? <FileIcon className="text-gray-400 mt-1" size={18} /> : <FileText className="text-indigo-600 mt-1" size={18} />}
                  <div>
                    <p className="font-medium text-gray-900 truncate">{session.title}</p>
                    <p className="text-xs text-gray-500 mt-1">{session.preview}</p>
                    <p className="text-xs text-gray-400 mt-1 flex items-center gap-1"><Clock size={11} /> {formatDateShort(session.lastActivity)}</p>
                  </div>
                </div>
              </div>
            ))}
            {sessions.length === 0 && <p className="text-center text-gray-400 py-10 text-sm">Aucune consultation</p>}
          </div>
        </div>

        {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* CARD CHAT */}
        <div className="flex-1 max-w-5xl bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-8">
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-2xl px-6 py-4 rounded-2xl shadow-md ${msg.role === "user" ? "bg-indigo-600 text-white" : "bg-gray-50 border border-gray-200 text-gray-800"}`}>
                    <div className="text-sm leading-relaxed whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: msg.content.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>') }} />

                    {msg.role === "user" && file && msg.content.includes(file.name) && (
                      <div className="mt-3 flex items-center gap-2 text-white">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                        </svg>
                        <span className="font-medium">{file.name}</span>
                      </div>
                    )}

                    {msg.files && msg.files.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-white/30">
                        <div className="flex items-center gap-2 mb-3 text-white">
                          <FileText className="w-4 h-4" />
                          <span className="text-sm font-medium">Documents générés ({msg.files.length})</span>
                        </div>
                        <div className="space-y-3">
                          {msg.files.map((f, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 bg-white/10 rounded-xl border border-white/20 hover:border-white/40 transition-all group">
                              <div className="flex items-center gap-3 min-w-0">
                                {getFileIcon(f.name, f.type)}
                                <div className="min-w-0">
                                  <div className="font-medium text-white text-sm truncate">{f.name}</div>
                                  <div className="text-xs text-white/70">{getFileTypeLabel(f.type)}</div>
                                </div>
                              </div>
                              <button onClick={() => downloadDocument(f.name, f.url, f.type)}
                                className="p-2 text-white hover:bg-white/20 rounded-lg transition-all flex items-center gap-2">
                                {isDownloading[f.name] ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                    <div className="flex items-center gap-4">
                      <div className="flex space-x-2">
                        {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                      </div>
                      <span className="text-gray-600">L'assistant rédige votre réponse...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* INPUT — SANS ICÔNE UPLOAD */}
          <div className="border-t border-gray-200 p-6 bg-gray-50/50">
            <div className="max-w-3xl mx-auto">
              <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf" />

              {file && (
                <div className="mb-4 p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-3">
                    {getFileIcon(file.name)}
                    <div>
                      <p className="font-medium text-gray-900">{file.name}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                    </div>
                  </div>
                  <button onClick={resetFileInput} className="p-2 hover:bg-red-50 rounded-lg transition">
                    <X className="w-5 h-5 text-red-500" />
                  </button>
                </div>
              )}

              <div className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-indigo-500 focus-within:shadow-indigo-200 transition-all flex items-center">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); adjustTextareaHeight(); }}
                  onKeyDown={handleKeyPress}
                  placeholder="Décrivez le document juridique dont vous avez besoin..."
                  className="flex-1 py-5 pl-6 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500"
                  rows={1}
                  style={{ minHeight: "60px", maxHeight: "160px" }}
                />

                <button onClick={sendMessage} disabled={!input.trim() || isLoading || uploading}
                  className={`mx-4 p-3 rounded-xl transition-all ${input.trim() && !isLoading && !uploading ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg" : "bg-gray-300 text-gray-500"}`}>
                  <Send size={22} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODALE DE SUPPRESSION CENTRÉE — MAINTENANT ELLE APPARAÎT BIEN */}
      {deleteCandidate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <div className="flex items-center gap-3 mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-semibold text-gray-900">Supprimer la consultation ?</h3>
            </div>
            <p className="text-sm text-gray-600 mb-6">
              Cette action est irréversible. Tous les messages et documents seront perdus.
            </p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteCandidate(null)}
                className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition">
                Annuler
              </button>
              <button onClick={performDelete}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition">
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}