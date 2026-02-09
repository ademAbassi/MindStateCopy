import React, {useCallback, useEffect, useRef, useState} from "react";
import {
  Clock,
  Download,
  File,
  FileIcon,
  FileSpreadsheet,
  FileText,
  Loader2,
  X,
  FileSpreadsheet,
  File,
  Download,
  Trash2,
  FileIcon,
  Clock,
  ChevronDown,
  MoreHorizontal,
} from "lucide-react";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import {
  cleanMessageContent,
  ConversationResponse,
  extractFilesFromResponse,
  legalAgentServiceV2,
  LegalMessage,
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
            return <FileText className={iconClass}/>;
        case "pdf":
            return <File className={iconClass}/>;
        case "xlsx":
        case "xls":
        case "csv":
            return <FileSpreadsheet className={iconClass}/>;
        case "txt":
        case "rtf":
            return <FileIcon className={iconClass}/>;
        default:
            return <File className={iconClass}/>;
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
// SVG Icons
// ============================================

const NewConversationIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_532_11257)">
<path d="M12 5V19" stroke="#595959" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M5 12H19" stroke="#595959" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<defs>
<clipPath id="clip0_532_11257">
<rect width="24" height="24" fill="white"/>
</clipPath>
</defs>
</svg>

);

const NewConversationIcon2 = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_525_9093)">
<path d="M10 4.16797V15.8346" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M4.16602 10H15.8327" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<defs>
<clipPath id="clip0_525_9093">
<rect width="20" height="20" fill="white"/>
</clipPath>
</defs>
</svg>
);

const HistoryIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_532_11261)">
<path d="M12 8V12L14 14" stroke="#595959" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M3.05078 10.9981C3.27487 8.79817 4.30105 6.75773 5.93351 5.26608C7.56598 3.77443 9.69048 2.936 11.9017 2.91074C14.1128 2.88549 16.2559 3.67518 17.922 5.12915C19.5882 6.58312 20.6607 8.59959 20.935 10.7938C21.2092 12.9881 20.6661 15.2065 19.4091 17.0259C18.1522 18.8452 16.2694 20.1382 14.1201 20.658C11.9707 21.1778 9.70519 20.8881 7.75578 19.8442C5.80636 18.8003 4.3095 17.0752 3.55078 14.9981M3.05078 19.9981V14.9981H8.05078" stroke="#595959" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<defs>
<clipPath id="clip0_532_11261">
<rect width="24" height="24" fill="white"/>
</clipPath>
</defs>
</svg>

);

const AssistantIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <g filter="url(#filter0_i_525_9203)">
      <rect width="40" height="40" rx="20" fill="#1E293B"/>
      <g clipPath="url(#clip0_525_9203)">
        <path d="M15 28H25" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M14 14L20 13L26 14" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M20 11V28" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M17 20L14 14L11 20C11 20.7956 11.3161 21.5587 11.8787 22.1213C12.4413 22.6839 13.2044 23 14 23C14.7956 23 15.5587 22.6839 16.1213 22.1213C16.6839 21.5587 17 20.7956 17 20Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M29 20L26 14L23 20C23 20.7956 23.3161 21.5587 23.8787 22.1213C24.4413 22.6839 25.2044 23 26 23C26.7956 23 27.5587 22.6839 28.1213 22.1213C28.6839 21.5587 29 20.7956 29 20Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </g>
    </g>
    <defs>
      <filter id="filter0_i_525_9203" x="0" y="0" width="44" height="40" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feFlood floodOpacity="0" result="BackgroundImageFix"/>
        <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
        <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
        <feOffset dx="4"/>
        <feGaussianBlur stdDeviation="2"/>
        <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0"/>
        <feBlend mode="normal" in2="shape" result="effect1_innerShadow_525_9203"/>
      </filter>
      <clipPath id="clip0_525_9203">
        <rect width="24" height="24" fill="white" transform="translate(8 8)"/>
      </clipPath>
    </defs>
  </svg>
);

// ============================================
// Main Component
// ============================================

export default function LegalAgentChat() {
  // Auth
  const { userId, isAuthenticated } = useKeycloakUser();

  // State
  const [messages, setMessages] = useState<LegalMessage[]>([]);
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
  const [streamingText, setStreamingText] = useState("");
  const [profileImage, setProfileImage] = useState<string | null>(null);

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Load conversations and user profile on mount
  useEffect(() => {
    if (isAuthenticated && userId) {
      loadConversations();
      fetchUserProfile();
    }
  }, [isAuthenticated, userId]);



  // Assuming this is inside your component function
const [openMenuId, setOpenMenuId] = useState<string | null>(null);

// Function to get group label
function getGroupLabel(date: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const diffDays = Math.floor((today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Aujourd'hui";
  if (diffDays === 1) return "Hier";
  if (diffDays < 7) return "Cette Semaine";

  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  if (date >= thisMonthStart) return "Ce Mois";

  // For older dates, use month and year
  return date.toLocaleString('fr-FR', { month: 'long', year: 'numeric' });
}

// Sort and group conversations
const sortedConversations = [...conversations].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

const groups: { label: string; conversations: typeof conversations }[] = [];
let currentLabel = '';
sortedConversations.forEach((conv) => {
  const date = new Date(conv.updated_at);
  const label = getGroupLabel(date);
  if (label !== currentLabel) {
    currentLabel = label;
    groups.push({ label, conversations: [] });
  }
  groups[groups.length - 1].conversations.push(conv);
});

  // ============================================
  // API Functions
  // ============================================

  const fetchUserProfile = useCallback(async () => {
    if (!isAuthenticated || !userId) return;
    try {
      const data = await getUser(userId);
      setProfileImage((data as any).profile_image_url || null);
    } catch (err) {
      console.error("ChatInterface: failed to fetch user profile", err);
    }
  }, [userId, isAuthenticated]);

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
      setSidebarOpen(false);
      return;
    }

    setSelectedConversation(id);
    setIsLoading(true);
    setSidebarOpen(false);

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
    setStreamingText("");

    // Add user message immediately
    const userMsg: LegalMessage = { role: "user", content: text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);

    // Add placeholder message for streaming
    const placeholderMsg: LegalMessage = { 
      role: "assistant", 
      content: "", 
      timestamp: new Date() 
    };

    const sendMessage = async () => {
        if (!input.trim() || isLoading || !userId) return;

        const text = input.trim();
        setInput("");
        setIsTyping(true);
        setIsStreaming(false);
        setStreamingText("");

        // Add user message immediately
        const userMsg: LegalMessage = {role: "user", content: text, timestamp: new Date()};
        setMessages((prev) => [...prev, userMsg]);

        // Add placeholder message for streaming
        const placeholderMsg: LegalMessage = {
            role: "assistant",
            content: "",
            timestamp: new Date()
        };
        setMessages((prev) => [...prev, placeholderMsg]);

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
    setMessages([]);
  };

    const downloadDocument = async (filename: string) => {
        try {
            setIsDownloading((prev) => ({...prev, [filename]: true}));
            await legalAgentServiceV2.downloadDocument(filename);
        } catch (error) {
            console.error("Download failed:", error);
            alert("Le fichier n'est plus disponible. Veuillez le régénérer.");
        } finally {
            setIsDownloading((prev) => ({...prev, [filename]: false}));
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
            <div className="h-screen bg-gray-100 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 text-center max-w-md w-full mx-4">
                    <FileText className="w-12 h-12 md:w-16 md:h-16 text-indigo-600 mx-auto mb-4"/>
                    <h2 className="text-lg md:text-xl font-semibold text-gray-900 mb-2">
                        Assistant Juridique
                    </h2>
                    <p className="text-gray-600 text-sm md:text-base">Veuillez vous connecter pour continuer.</p>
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
          width: 6px;
        }
        *::-webkit-scrollbar-track {
          background: transparent;
        }
        *::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.4);
          border-radius: 4px;
        }
        @media (max-width: 640px) {
          *::-webkit-scrollbar {
            width: 4px;
          }
        }
        .break-words {
          overflow-wrap: break-word;
          word-wrap: break-word;
          word-break: break-word;
        }
      `}</style>

      <div className="h-screen bg-gray-100 flex">
        {/* SIDEBAR OVERLAY */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/25 z-40"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* SIDEBAR */}
        <div
          className={`fixed inset-y-0 right-0 w-80 bg-white shadow-2xl z-50 flex flex-col transition-transform duration-300 ease-in-out ${
            sidebarOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-900">Historique</h2>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>
            <button
  onClick={resetToNewConversation}
  className="w-full py-3 bg-[rgba(61,96,140,1)] hover:bg-[rgba(61,96,140,0.85)] text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md text-sm"
>
  <NewConversationIcon2 /> Nouvelle consultation
</button>

          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
  {groups.map((group) => (
    <div key={group.label}>
      <div className="text-sm font-medium text-gray-500 mb-2 flex items-center justify-between">
        {group.label}
        <ChevronDown size={16} className="text-gray-500" />
      </div>
      <div className="space-y-3">
        {group.conversations.map((conv) => (
          <div
            key={conv.id}
            onClick={() => loadConversation(conv.id)}
            className={`p-3 rounded-xl cursor-pointer transition-all group relative ${
              selectedConversation === conv.id
                ? 'bg-[#F0F0F0]'
                : 'hover:bg-gray-100'
            }`}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenuId(openMenuId === conv.id ? null : conv.id);
              }}
              className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-1 hover:bg-gray-200 rounded transition-opacity"
            >
              <MoreHorizontal size={16} className="text-gray-500" />
            </button>
            {openMenuId === conv.id && (
              <div className="absolute right-0 top-8 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    confirmDelete(conv.id, e);
                    setOpenMenuId(null);
                  }}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                >
                  <Trash2 size={14} />
                  Supprimer
                </button>
              </div>
            )}
            <div className="pr-10">
              <p className="font-medium text-gray-900 truncate break-words text-sm">
                {conv.title}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {formatDateShort(conv.updated_at)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  ))}
  {conversations.length === 0 && (
    <p className="text-center text-gray-400 py-10 text-sm">
      Aucune consultation trouvée !
    </p>
  )}
</div>
        </div>

        {/* MAIN CHAT */}
        <div className="flex-1 flex flex-col bg-white">
          {/* HEADER */}
          <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
            <h1 className="text-xl font-semibold text-gray-900">Agent Légal</h1>
            <div className="flex items-center gap-3">
              <button
                onClick={resetToNewConversation}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
                title="Nouvelle conversation"
              >
                <NewConversationIcon />
              </button>
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
                title="Historique"
              >
                <HistoryIcon />
              </button>
            </div>
          </div>

          {/* MESSAGES */}
          <div className="flex-1 overflow-y-auto p-6">
            {messages.length === 0 ? (
              /* WELCOME SCREEN */
              <div className="h-full flex flex-col items-center justify-center">
                <div className="relative flex items-center justify-center mb-12">
                  <div
                    className="absolute"
                    style={{
                      width: '500px',
                      height: '250px',
                      background: `
                        radial-gradient(
                          ellipse,
                          rgba(139, 179, 207, 0.8) 0%,
                          rgba(139, 179, 207, 0.6) 20%,
                          rgba(139, 179, 207, 0.4) 40%,
                          rgba(139, 179, 207, 0.2) 60%,
                          transparent 80%
                        )
                      `,
                      filter: 'blur(80px)',
                      opacity: 1,
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      zIndex: 0,
                      pointerEvents: 'none',
                    }}
                  ></div>
                  <div className="relative z-10 w-16 h-16 rounded-full bg-[#1E293B] flex items-center justify-center">
                    <svg width="32" height="32" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <g clipPath="url(#clip0)">
                        <path d="M15 28H25" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M14 14L20 13L26 14" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M20 11V28" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M17 20L14 14L11 20C11 20.7956 11.3161 21.5587 11.8787 22.1213C12.4413 22.6839 13.2044 23 14 23C14.7956 23 15.5587 22.6839 16.1213 22.1213C16.6839 21.5587 17 20.7956 17 20Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M29 20L26 14L23 20C23 20.7956 23.3161 21.5587 23.8787 22.1213C24.4413 22.6839 25.2044 23 26 23C26.7956 23 27.5587 22.6839 28.1213 22.1213C28.6839 21.5587 29 20.7956 29 20Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </g>
                      <defs>
                        <clipPath id="clip0">
                          <rect width="24" height="24" fill="white" transform="translate(8 8)"/>
                        </clipPath>
                      </defs>
                    </svg>
                  </div>
                </div>
                <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                  Bienvenue dans votre Espace de Conformité Légale !
                </h2>
                <p className="text-gray-600 mb-8">Comment puis-je vous aider aujourd'hui ?</p>
                
                <div className="grid grid-cols-2 gap-4 max-w-2xl">
                  
                  
                  <button 
                    onClick={() => setInput("Rédiger un acte")}
                    className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition text-left"
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M18.5 2.50001C18.8978 2.10219 19.4374 1.87869 20 1.87869C20.5626 1.87869 21.1022 2.10219 21.5 2.50001C21.8978 2.89784 22.1213 3.4374 22.1213 4.00001C22.1213 4.56262 21.8978 5.10219 21.5 5.50001L12 15L8 16L9 12L18.5 2.50001Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span className="text-sm text-gray-700">Rédiger un acte</span>
                  </button>
                  
                  
                  <button 
                    onClick={() => setInput("Question juridique")}
                    className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition text-left"
                  >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <circle cx="12" cy="12" r="10" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M9.09 9C9.3251 8.33167 9.78915 7.76811 10.4 7.40913C11.0108 7.05016 11.7289 6.91894 12.4272 7.03871C13.1255 7.15849 13.7588 7.52152 14.2151 8.06353C14.6713 8.60553 14.9211 9.29152 14.92 10C14.92 12 11.92 13 11.92 13" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M12 17H12.01" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span className="text-sm text-gray-700">Question juridique</span>
                  </button>
                </div>
              </div>
            ) : (
              /* MESSAGES */
              <div className="max-w-full mx-auto space-y-6">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex gap-3 items-start ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex-shrink-0">
                        <AssistantIcon />
                      </div>
                    )}
                    
                    <div className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"} max-w-3xl`}>
                      <div
                        className={`px-6 py-4 rounded-2xl break-words ${
                          msg.role === "user"
                            ? "bg-[#F5F5F5] text-gray-900"
                            : "text-gray-800"
                        }`}
                      >
                        <div
                          className="text-base leading-relaxed whitespace-pre-wrap break-words"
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
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    {getFileIcon(f.name, f.type)}
                                    <div className="min-w-0 flex-1">
                                      <div className="font-medium text-black text-sm truncate break-words">
                                        {f.name}
                                      </div>
                                      <div className="text-xs text-gray-600">
                                        {getFileTypeLabel(f.type)}
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    onClick={() => downloadDocument(f.name)}
                                    className="p-2 text-gray-700 hover:bg-gray-300 rounded-lg transition flex-shrink-0 ml-2"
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

                    {msg.role === "user" && (
                      <div className="flex-shrink-0">
                        {profileImage ? (
                          <img
                            src={profileImage}
                            alt="Profile"
                            className="w-10 h-10 rounded-full"
                          />
                        ) : (
                          <div className="w-10 h-10 flex items-center justify-center rounded-full bg-[#E5E7EB] text-[#374151] font-semibold">
                            {(userId || 'U')[0].toUpperCase()}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* INPUT AREA */}
          <div className="p-6 bg-white">
            <div className="w-full max-w-full px-4">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileChange}
                accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf"
              />

              {file && (
                <div className="mb-4 p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {getFileIcon(file.name)}
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate break-words text-sm">
                        {file.name}
                      </p>
                      <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                    </div>
                  </div>
                  <button
                    onClick={resetFileInput}
                    className="p-2 hover:bg-red-50 rounded-lg transition flex-shrink-0 ml-2"
                  >
                    <X className="w-5 h-5 text-red-500" />
                  </button>
                </div>
              )}

              <div className="bg-[#F5F5F5] border border-gray-200 rounded-xl flex items-center p-3 focus-within:bg-white transition-colors">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    adjustTextareaHeight();
                  }}
                  onKeyDown={handleKeyPress}
                  placeholder="Décrivez le document juridique dont vous avez besoin..."
                  className="flex-1 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 break-words text-sm"
                  rows={1}
                  style={{ minHeight: "24px", maxHeight: "120px" }}
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || isLoading}
                  className={`ml-3 p-2 rounded-lg transition-all flex-shrink-0 ${
                    input.trim() && !isLoading
                      ? "bg-indigo-600 text-white hover:bg-indigo-700"
                      : "bg-gray-300 text-gray-500"
                  }`}
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteCandidate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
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
                className="px-5 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition text-sm"
              >
                Annuler
              </button>
              <button
                onClick={deleteConversation}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition text-sm"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}