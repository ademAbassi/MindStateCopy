import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Send,
  FileText,
  Loader2,
  Plus,
  X,
  FileSpreadsheet,
  File,
  Download,
  Trash2,
  FileIcon,
  Clock,
} from "lucide-react";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import {
  legalAgentServiceV2,
  ConversationResponse,
  LegalMessage,
  extractFilesFromResponse,
  cleanMessageContent,
} from "../../../api/legalAgent/legalAgentApiV2";

// ============================================
// Helper Functions
// ============================================



const getFileIcon = (filename: string, type?: string) => {
  const ext = type || filename.toLowerCase().split(".").pop();
  const iconClass = "w-4 h-4 text-black";
  switch (ext) {
    case "docx":
    case "doc":
      return <FileText className={iconClass} />;
    case "pdf":
      return <File className={iconClass} />;
    case "xlsx":
    case "xls":
    case "csv":
      return <FileSpreadsheet className={iconClass} />;
    case "txt":
    case "rtf":
      return <FileIcon className={iconClass} />;
    default:
      return <File className={iconClass} />;
  }
};

const getFileTypeLabel = (type: string): string => {
  switch (type) {
    case "docx":
    case "doc":
      return "Document Word";
    case "pdf":
      return "PDF";
    case "xlsx":
    case "xls":
    case "csv":
      return "Tableur";
    case "txt":
      return "Texte";
    case "rtf":
      return "Texte enrichi";
    default:
      return "Document";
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

// ============================================
// Main Component
// ============================================

export default function LegalAgentChat() {
  // Auth
  const { userId, isAuthenticated } = useKeycloakUser();

  // State
  const [messages, setMessages] = useState<LegalMessage[]>([
    {
      role: "assistant",
      content:
        "Bonjour, je suis votre **Assistant Juridique**.\n\nJe peux vous aider à rédiger des documents juridiques (contrats, lettres, actes, etc.) et vous fournir des conseils juridiques.\n\nQue souhaitez-vous faire aujourd'hui ?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string>("new");
  const [file, setFile] = useState<File | null>(null);
  const [isDownloading, setIsDownloading] = useState<{ [key: string]: boolean }>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Load conversations on mount
  useEffect(() => {
    if (isAuthenticated && userId) {
      loadConversations();
    }
  }, [isAuthenticated, userId]);

  // ============================================
  // API Functions
  // ============================================

  const loadConversations = useCallback(async () => {
    if (!userId) return;
    try {
      const response = await legalAgentServiceV2.listConversations(userId);
      setConversations(response.conversations);
    } catch (error) {
      console.error("Failed to load conversations:", error);
    }
  }, [userId]);

  const loadConversation = async (id: string) => {
    if (id === "new") {
      resetToNewConversation();
      return;
    }

    setSelectedConversation(id);
    setIsLoading(true);

    try {
      const history = await legalAgentServiceV2.getMessages(id, userId!);
      const formatted: LegalMessage[] = history.messages.map((m) => ({
        role: m.role,
        content: cleanMessageContent(m.content),
        timestamp: new Date(),
        files: extractFilesFromResponse(m.content),
      }));

      setMessages(
        formatted.length > 0
          ? formatted
          : [{ role: "assistant", content: "Session chargée", timestamp: new Date() }]
      );
      setConversationId(id);
    } catch (error) {
      console.error("Failed to load conversation:", error);
      setMessages([
        { role: "assistant", content: "Session introuvable.", timestamp: new Date() },
      ]);
      setSelectedConversation("new");
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading || !userId) return;

    const text = input.trim();
    setInput("");
    setIsTyping(true);
    setIsStreaming(false);

    // Add user message immediately
    const userMsg: LegalMessage = { role: "user", content: text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);

    // Add placeholder message for streaming
    setMessages((prev) => [...prev, { role: "assistant", content: "", timestamp: new Date() }]);

    let streamedText = "";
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
        setMessages((prev) => {
          const updated = [...prev];
          if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
            updated[updated.length - 1] = {
              role: "assistant",
              content: streamedText,
              timestamp: new Date(),
            };
          }
          return updated;
        });
      };

      if (!conversationId) {
        // Start new conversation with streaming
        response = await legalAgentServiceV2.startChat(text, userId, true, onStreamChunk);
        if (response.conversation_id) {
          setConversationId(response.conversation_id);
          setSelectedConversation(response.conversation_id);
        }
        // Reload conversations to show new one in sidebar
        await loadConversations();
      } else {
        // Continue existing conversation with streaming
        response = await legalAgentServiceV2.continueChat(conversationId, text, userId, true, onStreamChunk);
      }

      // Extract files from final response
      const files = extractFilesFromResponse(streamedText || response.response, response.filename);

      // Update final message with files if any
      if (files.length > 0) {
        setMessages((prev) => {
          const updated = [...prev];
          if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
            updated[updated.length - 1] = {
              role: "assistant",
              content: cleanMessageContent(streamedText || response.response),
              timestamp: new Date(),
              files: files,
            };
          }
          return updated;
        });
      }
    } catch (error) {
      console.error("Failed to send message:", error);
      // Replace placeholder with error message
      setMessages((prev) => {
        const updated = [...prev];
        if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
          updated[updated.length - 1] = {
            role: "assistant",
            content: "Désolé, je rencontre un problème temporaire. Veuillez réessayer.",
            timestamp: new Date(),
          };
        }
        return updated;
      });
    } finally {
      setIsTyping(false);
      setIsStreaming(false);
    }
  };

  const deleteConversation = async () => {
    if (!deleteCandidate) return;

    try {
      await legalAgentServiceV2.deleteConversation(deleteCandidate, userId!);
      setConversations((prev) => prev.filter((c) => c.id !== deleteCandidate));

      if (selectedConversation === deleteCandidate) {
        resetToNewConversation();
      }
    } catch (error) {
      console.error("Failed to delete conversation:", error);
    } finally {
      setDeleteCandidate(null);
    }
  };

  const downloadDocument = async (filename: string) => {
    try {
      setIsDownloading((prev) => ({ ...prev, [filename]: true }));
      await legalAgentServiceV2.downloadDocument(filename);
    } catch (error) {
      console.error("Download failed:", error);
      alert("Le fichier n'est plus disponible. Veuillez le régénérer.");
    } finally {
      setIsDownloading((prev) => ({ ...prev, [filename]: false }));
    }
  };

  // ============================================
  // UI Helpers
  // ============================================

  const resetToNewConversation = () => {
    setConversationId(null);
    setSelectedConversation("new");
    setMessages([
      {
        role: "assistant",
        content:
          "Bonjour, je suis votre **Assistant Juridique**.\n\nJe peux vous aider à rédiger des documents juridiques (contrats, lettres, actes, etc.) et vous fournir des conseils juridiques.\n\nQue souhaitez-vous faire aujourd'hui ?",
        timestamp: new Date(),
      },
    ]);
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

  const confirmDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteCandidate(id);
  };

  // ============================================
  // Render
  // ============================================

  if (!isAuthenticated) {
    return (
      <div className="h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
          <FileText className="w-16 h-16 text-indigo-600 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Assistant Juridique
          </h2>
          <p className="text-gray-600">Veuillez vous connecter pour continuer.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        * {
          scrollbar-width: thin;
          scrollbar-color: rgba(0, 0, 0, 0.4) transparent;
        }
        *::-webkit-scrollbar {
          width: 8px;
        }
        *::-webkit-scrollbar-track {
          background: transparent;
        }
        *::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.4);
          border-radius: 4px;
        }
      `}</style>

      <div className="h-screen bg-gray-100 p-6 flex gap-8">
        {/* SIDEBAR */}
        <div
          className={`w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-6 left-6 z-30 transition-transform ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
            }`}
        >
          <div className="p-5 border-b border-gray-200">
            <button
              onClick={resetToNewConversation}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md"
            >
              <Plus size={18} /> Nouvelle consultation
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => loadConversation(conv.id)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${selectedConversation === conv.id
                  ? "bg-indigo-50 border-indigo-300"
                  : "bg-gray-50 hover:bg-gray-100"
                  }`}
              >
                <button
                  onClick={(e) => confirmDelete(conv.id, e)}
                  className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-200 rounded-lg"
                >
                  <Trash2 size={15} className="text-gray-500" />
                </button>
                <div className="flex items-start gap-3 pr-10">
                  <FileText className="text-indigo-600 mt-1" size={18} />
                  <div>
                    <p className="font-medium text-gray-900 truncate">{conv.title}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {conv.document_type || conv.stage}
                    </p>
                    <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                      <Clock size={11} /> {formatDateShort(conv.updated_at)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            {conversations.length === 0 && (
              <p className="text-center text-gray-400 py-10 text-sm">
                Aucune consultation
              </p>
            )}
          </div>
        </div>

        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/40 z-20 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* CHAT */}
        <div className="flex-1 max-w-5xl bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-8">
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-2xl px-6 py-4 rounded-2xl shadow-md ${msg.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-50 border border-gray-200 text-gray-800"
                      }`}
                  >
                    <div
                      className="text-sm leading-relaxed whitespace-pre-wrap"
                      dangerouslySetInnerHTML={{
                        __html: msg.content.replace(
                          /\*\*(.*?)\*\*/g,
                          "<strong class='font-semibold'>$1</strong>"
                        ),
                      }}
                    />

                    {msg.files && msg.files.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-gray-300">
                        <div className="flex items-center gap-2 mb-3 text-gray-800">
                          <FileText className="w-4 h-4 text-black" />
                          <span className="text-sm font-medium">
                            Documents générés ({msg.files.length})
                          </span>
                        </div>
                        <div className="space-y-3">
                          {msg.files.map((f, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between p-3 bg-gray-100 rounded-xl border border-gray-300 hover:bg-gray-200 transition-all"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {getFileIcon(f.name, f.type)}
                                <div className="min-w-0">
                                  <div className="font-medium text-black text-sm truncate">
                                    {f.name}
                                  </div>
                                  <div className="text-xs text-gray-600">
                                    {getFileTypeLabel(f.type)}
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={() => downloadDocument(f.name)}
                                className="p-2 text-gray-700 hover:bg-gray-300 rounded-lg transition"
                              >
                                {isDownloading[f.name] ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Download className="w-4 h-4" />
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

              {isTyping && !isStreaming && (
                <div className="flex justify-start">
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                    <div className="flex items-center gap-4">
                      <div className="flex space-x-2">
                        {[0, 150, 300].map((d) => (
                          <div
                            key={d}
                            className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"
                            style={{ animationDelay: `${d}ms` }}
                          />
                        ))}
                      </div>
                      <span className="text-gray-600">
                        L'assistant rédige votre document...
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <div className="border-t border-gray-200 p-6 bg-gray-50/50">
            <div className="max-w-3xl mx-auto">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileChange}
                accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf"
              />

              {file && (
                <div className="mb-4 p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-3">
                    {getFileIcon(file.name)}
                    <div>
                      <p className="font-medium text-gray-900">{file.name}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                    </div>
                  </div>
                  <button
                    onClick={resetFileInput}
                    className="p-2 hover:bg-red-50 rounded-lg transition"
                  >
                    <X className="w-5 h-5 text-red-500" />
                  </button>
                </div>
              )}

              <div className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-indigo-500 transition-all flex items-center">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    adjustTextareaHeight();
                  }}
                  onKeyDown={handleKeyPress}
                  placeholder="Décrivez le document juridique dont vous avez besoin..."
                  className="flex-1 py-5 pl-6 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500"
                  rows={1}
                  style={{ minHeight: "60px", maxHeight: "160px" }}
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || isLoading}
                  className={`mx-4 p-3 rounded-xl transition-all ${input.trim() && !isLoading
                    ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg"
                    : "bg-gray-300 text-gray-500"
                    }`}
                >
                  <Send size={22} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {
        deleteCandidate && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
              <div className="flex items-center gap-3 mb-4">
                <Trash2 className="w-6 h-6 text-red-500" />
                <h3 className="text-lg font-semibold text-gray-900">
                  Supprimer la consultation ?
                </h3>
              </div>
              <p className="text-sm text-gray-600 mb-6">Cette action est irréversible.</p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setDeleteCandidate(null)}
                  className="px-5 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                >
                  Annuler
                </button>
                <button
                  onClick={deleteConversation}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )
      }
    </>
  );
}