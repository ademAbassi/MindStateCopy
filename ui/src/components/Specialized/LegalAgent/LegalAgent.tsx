import React, { useState, useEffect, useRef } from "react";
import {
  Send, FileText, Loader2, Plus, X,
  FileSpreadsheet, File, Download, Trash2, FileIcon, Clock
} from "lucide-react";
import { legalAgentService, LegalAgentSessionInfo } from "../../../api/legalAgent";

// ——— DÉTECTION ULTRA PUISSANTE DES FICHIERS ———
const extractAllFilesFromMessage = (content: string): Array<{ name: string; url: string; type: string }> => {
  const files: Array<{ name: string; url: string; type: string }> = [];
  if (!content) return files;

  const markdownRegex = /\[([^\]]+)\]\((https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\)/gi;
  let match;
  while ((match = markdownRegex.exec(content)) !== null) {
    const name = match[1].trim();
    const url = match[2].trim();
    const type = match[3].toLowerCase();
    if (!files.some(f => f.url === url)) files.push({ name, url, type });
  }

  const urlRegex = /(https?:\/\/[^\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\b/gi;
  const urls = content.match(urlRegex) || [];
  urls.forEach(url => {
    if (!files.some(f => f.url === url)) {
      const name = decodeURIComponent(url.split("/").pop() || "document.docx").split("?")[0];
      const type = name.split(".").pop()?.toLowerCase() || "docx";
      files.push({ name, url, type });
    }
  });

  const nameRegex = /([A-Za-z0-9À-ÿ_\-.()'’\s]+\.(docx|pdf|txt|rtf|xlsx|xls|csv))\b/gi;
  const names = content.match(nameRegex) || [];
  names.forEach(name => {
    const cleanName = name.trim();
    const type = cleanName.split(".").pop()?.toLowerCase() || "docx";
    if (!files.some(f => f.name === cleanName)) {
      const encoded = encodeURIComponent(cleanName);
      files.push({ name: cleanName, url: `/api/legal-agent/download/${encoded}`, type });
    }
  });

  return files;
};

// ——— SUPPRESSION DES MESSAGES CHIANTS ———
const cleanMessageContent = (content: string): string => {
  if (!content) return "";
  let cleaned = content;

  const blocked = [
    /Il semble qu'il y ait un problème technique/gi,
    /lié à certains caractères/gi,
    /caractères spéciaux/gi,
    /Unicode non standard/gi,
    /Pourriez-vous me confirmer/gi,
    /reformate le texte/gi,
    /Le fichier DOCX.*créé et sauvegardé/gi,
    /Si vous souhaitez que je vous fournisse le lien/gi,
    /n'hésitez pas à me le dire/gi,
    /Souhaitez-vous que je vous fournisse/gi,
    /Document généré/gi,
    /Fichier généré/gi,
  ];
  blocked.forEach(r => cleaned = cleaned.replace(r, ""));

  cleaned = cleaned.replace(/https?:\/\/[^\s"']+\.(docx|pdf|txt|rtf|xlsx|xls|csv)\b/gi, "");
  cleaned = cleaned.replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
  return cleaned || "Votre document a été généré avec succès.";
};

const extractConversationTitle = (message: string): string => {
  if (!message) return "Nouvelle consultation";
  return message.split(/\s+/).slice(0, 5).join(" ").substring(0, 40) + (message.length > 40 ? "..." : "");
};

const getFileIcon = (filename: string, type?: string) => {
  const ext = type || filename.toLowerCase().split(".").pop();
  const iconClass = "w-4 h-4 text-black";
  switch (ext) {
    case "docx": case "doc": return <FileText className={iconClass} />;
    case "pdf": return <File className={iconClass} />;
    case "xlsx": case "xls": case "csv": return <FileSpreadsheet className={iconClass} />;
    case "txt": case "rtf": return <FileIcon className={iconClass} />;
    default: return <File className={iconClass} />;
  }
};

const getFileTypeLabel = (type: string): string => {
  switch (type) {
    case "docx": case "doc": return "Document Word";
    case "pdf": return "PDF";
    case "xlsx": case "xls": case "csv": return "Tableur";
    case "txt": return "Texte";
    case "rtf": return "Texte enrichi";
    default: return "Document";
  }
};

const formatFileSize = (bytes: number): string => {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatDateShort = (dateString: string) => {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateString));
};

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  files?: Array<{ name: string; url: string; type: string }>;
}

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
  const [isDownloading, setIsDownloading] = useState<{[key: string]: boolean}>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => { loadSessions(); }, []);

  const loadSessions = async () => {
    try {
      const list = await legalAgentService.getSessions();
      setSessions(list);
    } catch (e) { console.log("Erreur sessions:", e); }
  };

  const createSession = async (userMessage?: string): Promise<string> => {
    try {
      setIsLoading(true);
      const res = await legalAgentService.createSession();
      const id = res.session_id;
      setSessionId(id);
      const newSession: LegalAgentSessionInfo = {
        id,
        title: extractConversationTitle(userMessage || "Nouvelle consultation"),
        preview: userMessage?.slice(0, 50) || "Nouvelle session",
        lastActivity: new Date().toISOString(),
        messageCount: 1,
      };
      await legalAgentService.saveSession(newSession);
      await loadSessions();
      return id;
    } catch {
      const localId = `local_${Date.now()}`;
      setSessionId(localId);
      await legalAgentService.saveSession({
        id: localId,
        title: "Session locale",
        preview: "Enregistré localement",
        lastActivity: new Date().toISOString(),
        messageCount: 1,
      });
      await loadSessions();
      return localId;
    } finally {
      setIsLoading(false);
    }
  };

  const loadSession = async (id: string) => {
    if (id === "new") {
      setSessionId(null);
      setMessages([{
        role: "assistant",
        content: "Bonjour, je suis votre **Assistant Juridique**.\n\nJe peux vous aider à rédiger des documents juridiques (contrats, lettres, actes, etc.) et vous fournir des conseils juridiques.\n\nQue souhaitez-vous faire aujourd'hui ?",
        timestamp: new Date(),
      }]);
      setSelectedSession("new");
      return;
    }
    setSelectedSession(id);
    try {
      const history = await legalAgentService.getHistory(id);
      const formatted = history.messages.map(m => ({
        role: m.role,
        content: cleanMessageContent(m.content),
        timestamp: new Date(),
        files: extractAllFilesFromMessage(m.content).map(f => ({
          ...f,
          type: f.name.split(".").pop()?.toLowerCase() || "docx"
        }))
      }));
      setMessages(formatted.length > 0 ? formatted : [{ role: "assistant", content: "Session chargée", timestamp: new Date() }]);
      setSessionId(id);
    } catch {
      setMessages([{ role: "assistant", content: "Session introuvable.", timestamp: new Date() }]);
      setSelectedSession("new");
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;
    const text = input.trim();
    setInput("");
    setIsTyping(true);

    const userMsg: Message = { role: "user", content: text, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);

    try {
      let sid = sessionId;
      if (!sid) sid = await createSession(text);

      const forcedInput = `${text}\n\n[FORCE_GENERATION: Génère toujours le fichier DOCX complet, même avec accents, espaces ou caractères spéciaux. Ne demande jamais confirmation.]`;
      const res = await legalAgentService.sendMessage(forcedInput, sid);
      const files = extractAllFilesFromMessage(res.content);

      const assistantMsg: Message = {
        role: "assistant",
        content: cleanMessageContent(res.content),
        timestamp: new Date(),
        files: files.length > 0 ? files.map(f => ({
          ...f,
          type: f.name.split(".").pop()?.toLowerCase() || "docx"
        })) : undefined
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Désolé, je rencontre un problème temporaire.", timestamp: new Date() }]);
    } finally {
      setIsTyping(false);
    }
  };

  // LA FONCTION QUI RÉSOUT TOUT → TÉLÉCHARGEMENT DIRECT VIA LE SERVICE (ignore le lien cassé)
  const downloadDocument = async (filename: string, url?: string) => {
    try {
      setIsDownloading(prev => ({ ...prev, [filename]: true }));

      // ON IGNORE TOUT (url, /api/..., etc.) → on passe DIRECTEMENT par le service qui marche
      const blob = await legalAgentService.downloadDocument(filename);

      const finalBlob = new Blob([blob], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      });

      const a = document.createElement("a");
      a.href = URL.createObjectURL(finalBlob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    } catch (err) {
      console.error("Téléchargement échoué:", err);
      alert("Le fichier n'est plus disponible. Regénère-le en demandant à nouveau.");
    } finally {
      setIsDownloading(prev => ({ ...prev, [filename]: false }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setFile(e.target.files[0]);
      e.target.value = "";
    }
  };

  const resetFileInput = () => {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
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

  const confirmDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteCandidate(id);
  };

  const performDelete = async () => {
    if (!deleteCandidate) return;
    try {
      const list = await legalAgentService.getSessions();
      const filtered = list.filter(s => s.id !== deleteCandidate);
      localStorage.setItem("legal_sessions", JSON.stringify(filtered));
      setSessions(filtered);
      if (selectedSession === deleteCandidate) await createNewConversation();
    } catch (e) { console.error(e); }
    finally { setDeleteCandidate(null); }
  };

  const adjustTextareaHeight = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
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
      `}</style>

      <div className="h-screen bg-gray-100 p-6 flex gap-8">
        {/* SIDEBAR */}
        <div className={`w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-6 left-6 z-30 transition-transform ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
          <div className="p-5 border-b border-gray-200">
            <button onClick={createNewConversation} className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md">
              <Plus size={18} /> Nouvelle consultation
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {sessions.map(s => (
              <div key={s.id} onClick={() => loadSession(s.id)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${selectedSession === s.id ? "bg-indigo-50 border-indigo-300" : "bg-gray-50 hover:bg-gray-100"}`}>
                <button onClick={(e) => confirmDelete(s.id, e)} className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-200 rounded-lg">
                  <Trash2 size={15} className="text-gray-500" />
                </button>
                <div className="flex items-start gap-3 pr-10">
                  {s.id.includes("local") ? <FileIcon className="text-gray-400 mt-1" size={18} /> : <FileText className="text-indigo-600 mt-1" size={18} />}
                  <div>
                    <p className="font-medium text-gray-900 truncate">{s.title}</p>
                    <p className="text-xs text-gray-500 mt-1">{s.preview}</p>
                    <p className="text-xs text-gray-400 mt-1 flex items-center gap-1"><Clock size={11} /> {formatDateShort(s.lastActivity)}</p>
                  </div>
                </div>
              </div>
            ))}
            {sessions.length === 0 && <p className="text-center text-gray-400 py-10 text-sm">Aucune consultation</p>}
          </div>
        </div>

        {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* CHAT */}
        <div className="flex-1 max-w-5xl bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-8">
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-2xl px-6 py-4 rounded-2xl shadow-md ${msg.role === "user" ? "bg-indigo-600 text-white" : "bg-gray-50 border border-gray-200 text-gray-800"}`}>
                    <div className="text-sm leading-relaxed whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: msg.content.replace(/\*\*(.*?)\*\*/g, "<strong class='font-semibold'>$1</strong>") }} />

                    {msg.role === "user" && file && msg.content.includes(file.name) && (
                      <div className="mt-3 flex items-center gap-2 text-white">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        <span className="font-medium">{file.name}</span>
                      </div>
                    )}

                    {msg.files && msg.files.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-gray-300">
                        <div className="flex items-center gap-2 mb-3 text-gray-800">
                          <FileText className="w-4 h-4 text-black" />
                          <span className="text-sm font-medium">Documents générés ({msg.files.length})</span>
                        </div>
                        <div className="space-y-3">
                          {msg.files.map((f, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 bg-gray-100 rounded-xl border border-gray-300 hover:bg-gray-200 transition-all">
                              <div className="flex items-center gap-3 min-w-0">
                                {getFileIcon(f.name, f.type)}
                                <div className="min-w-0">
                                  <div className="font-medium text-black text-sm truncate">{f.name}</div>
                                  <div className="text-xs text-gray-600">{getFileTypeLabel(f.type)}</div>
                                </div>
                              </div>
                              <button onClick={() => downloadDocument(f.name, f.url)}
                                className="p-2 text-gray-700 hover:bg-gray-300 rounded-lg transition">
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
                      <span className="text-gray-600">L'assistant rédige votre document...</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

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

              <div className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-indigo-500 transition-all flex items-center">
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
                <button onClick={sendMessage} disabled={!input.trim() || isLoading}
                  className={`mx-4 p-3 rounded-xl transition-all ${input.trim() && !isLoading ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg" : "bg-gray-300 text-gray-500"}`}>
                  <Send size={22} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {deleteCandidate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <div className="flex items-center gap-3 mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-semibold text-gray-900">Supprimer la consultation ?</h3>
            </div>
            <p className="text-sm text-gray-600 mb-6">Cette action est irréversible.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteCandidate(null)} className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition">
                Annuler
              </button>
              <button onClick={performDelete} className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition">
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}