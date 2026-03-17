import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Send,
  FileText,
  Loader2,
  X,
  FileSpreadsheet,
  File,
  Download,
  Trash2,
  FileIcon,
  Clock,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Menu,
  Plus,
  History,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import {
  legalAgentServiceV2,
  ConversationResponse,
  LegalMessage,
  extractFilesFromResponse,
  cleanMessageContent,
} from "../../../api/legalAgent/legalAgentApiV2";
import "./LegalAgentChat.css";
// ============================================
// Helper Functions
// ============================================

const getFileIcon = (filename: string, type?: string) => {
  const ext = type || filename.toLowerCase().split(".").pop();
  const iconClass = "legal-file-icon";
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

const getFileTypeLabel = (type: string, labels: LegalTranslations["fileTypes"]): string => {
  switch (type) {
    case "docx":
    case "doc":
      return labels.word;
    case "pdf":
      return labels.pdf;
    case "xlsx":
    case "xls":
    case "csv":
      return labels.spreadsheet;
    case "txt":
      return labels.text;
    case "rtf":
      return labels.richText;
    default:
      return labels.document;
  }
};

const formatFileSize = (bytes: number): string => {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatDateShort = (dateString: string, locale: string) => {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateString));
};

type LegalTranslations = {
  fileTypes: {
    word: string;
    pdf: string;
    spreadsheet: string;
    text: string;
    richText: string;
    document: string;
  };
  today: string;
  yesterday: string;
  thisWeek: string;
  lastWeek: string;
  thisMonth: string;
  lastMonth: string;
  older: string;
  sessionLoaded: string;
  sessionNotFound: string;
  temporaryIssue: string;
  downloadUnavailable: string;
  authTitle: string;
  authSubtitle: string;
  history: string;
  newConsultation: string;
  delete: string;
  noConsultations: string;
  agentTitle: string;
  newConversation: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  actionDraftAct: string;
  actionLegalQuestion: string;
  generatedDocuments: (count: number) => string;
  placeholder: string;
  deleteModalTitle: string;
  deleteModalBody: string;
  cancel: string;
  profileAlt: string;
  userInitialsAria: (initials: string) => string;
  noTitle: string;
  thinking: string;
  loading: string;
};

const legalTranslations: Record<string, LegalTranslations> = {
  Français: {
    fileTypes: {
      word: "Document Word",
      pdf: "PDF",
      spreadsheet: "Tableur",
      text: "Texte",
      richText: "Texte enrichi",
      document: "Document",
    },
    today: "Aujourd'hui",
    yesterday: "Hier",
    thisWeek: "Cette semaine",
    lastWeek: "Semaine dernière",
    thisMonth: "Ce mois-ci",
    lastMonth: "Mois dernier",
    older: "Plus ancien",
    sessionLoaded: "Session chargée",
    sessionNotFound: "Session introuvable.",
    temporaryIssue: "Désolé, je rencontre un problème temporaire. Veuillez réessayer.",
    downloadUnavailable: "Le fichier n'est plus disponible. Veuillez le régénérer.",
    authTitle: "Assistant Juridique",
    authSubtitle: "Veuillez vous connecter pour continuer.",
    history: "Historique",
    newConsultation: "Nouvelle consultation",
    delete: "Supprimer",
    noConsultations: "Aucune consultation trouvée !",
    agentTitle: "Agent Légal",
    newConversation: "Nouvelle conversation",
    welcomeTitle: "Bienvenue dans votre Espace de Conformité Légale !",
    welcomeSubtitle: "Comment puis-je vous aider aujourd'hui ?",
    actionDraftAct: "Rédiger un acte",
    actionLegalQuestion: "Question juridique",
    generatedDocuments: (count: number) => `Documents générés (${count})`,
    placeholder: "Décrivez le document juridique dont vous avez besoin...",
    deleteModalTitle: "Supprimer la consultation ?",
    deleteModalBody: "Cette action est irréversible.",
    cancel: "Annuler",
    profileAlt: "Profil",
    userInitialsAria: (initials: string) => `Initiales de l'utilisateur : ${initials}`,
    noTitle: "Sans titre",
    thinking: "Réflexion en cours...",
    loading: "Chargement...",
  },
  English: {
    fileTypes: {
      word: "Word document",
      pdf: "PDF",
      spreadsheet: "Spreadsheet",
      text: "Text",
      richText: "Rich text",
      document: "Document",
    },
    today: "Today",
    yesterday: "Yesterday",
    thisWeek: "This week",
    lastWeek: "Last week",
    thisMonth: "This month",
    lastMonth: "Last month",
    older: "Older",
    sessionLoaded: "Session loaded",
    sessionNotFound: "Session not found.",
    temporaryIssue: "Sorry, I'm having a temporary issue. Please try again.",
    downloadUnavailable: "The file is no longer available. Please regenerate it.",
    authTitle: "Legal Assistant",
    authSubtitle: "Please log in to continue.",
    history: "History",
    newConsultation: "New consultation",
    delete: "Delete",
    noConsultations: "No consultations found!",
    agentTitle: "Legal Agent",
    newConversation: "New conversation",
    welcomeTitle: "Welcome to your Legal Compliance Space!",
    welcomeSubtitle: "How can I help you today?",
    actionDraftAct: "Draft a deed",
    actionLegalQuestion: "Legal question",
    generatedDocuments: (count: number) => `Generated documents (${count})`,
    placeholder: "Describe the legal document you need...",
    deleteModalTitle: "Delete this consultation?",
    deleteModalBody: "This action cannot be undone.",
    cancel: "Cancel",
    profileAlt: "Profile",
    userInitialsAria: (initials: string) => `User initials: ${initials}`,
    noTitle: "Untitled",
    thinking: "Thinking...",
    loading: "Loading...",
  },
};

const getSelectedLanguage = () => {
  return localStorage.getItem("selectedLanguage") || "Français";
};

const getLegalTranslations = (language: string) => {
  return legalTranslations[language as keyof typeof legalTranslations] || legalTranslations.Français;
};

const getLocale = (language: string) => {
  switch (language) {
    case "English":
      return "en-US";
    default:
      return "fr-FR";
  }
};

// ============================================
// SVG Icons (style Legal)
// ============================================

const NewConversationIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g clipPath="url(#clip0_532_11257)">
        <path d="M12 5V19" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M5 12H19" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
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
      <g clipPath="url(#clip0_525_9093)">
        <path d="M10 4.16797V15.8346" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M4.16602 10H15.8327" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </g>
      <defs>
        <clipPath id="clip0_525_9093">
          <rect width="20" height="20" fill="white"/>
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

const DraftIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M18.5 2.50001C18.8978 2.10219 19.4374 1.87869 20 1.87869C20.5626 1.87869 21.1022 2.10219 21.5 2.50001C21.8978 2.89784 22.1213 3.4374 22.1213 4.00001C22.1213 4.56262 21.8978 5.10219 21.5 5.50001L12 15L8 16L9 12L18.5 2.50001Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
);

const QuestionIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M9.09 9C9.3251 8.33167 9.78915 7.76811 10.4 7.40913C11.0108 7.05016 11.7289 6.91894 12.4272 7.03871C13.1255 7.15849 13.7588 7.52152 14.2151 8.06353C14.6713 8.60553 14.9211 9.29152 14.92 10C14.92 12 11.92 13 11.92 13" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 17H12.01" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
);

// ============================================
// Group Conversations by Date
// ============================================

const groupConversationsByDate = (conversations: ConversationResponse[], t: LegalTranslations) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const thisWeekStart = new Date(today);
  thisWeekStart.setDate(today.getDate() - today.getDay());

  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(thisWeekStart.getDate() - 7);

  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const groups: { [key: string]: ConversationResponse[] } = {
    [t.today]: [],
    [t.yesterday]: [],
    [t.thisWeek]: [],
    [t.lastWeek]: [],
    [t.thisMonth]: [],
    [t.lastMonth]: [],
    [t.older]: []
  };

  conversations.forEach(conv => {
    const convDate = new Date(conv.updated_at);
    const convDateOnly = new Date(convDate.getFullYear(), convDate.getMonth(), convDate.getDate());

    if (convDateOnly.getTime() === today.getTime()) {
      groups[t.today].push(conv);
    } else if (convDateOnly.getTime() === yesterday.getTime()) {
      groups[t.yesterday].push(conv);
    } else if (convDate >= thisWeekStart && convDate < today) {
      groups[t.thisWeek].push(conv);
    } else if (convDate >= lastWeekStart && convDate < thisWeekStart) {
      groups[t.lastWeek].push(conv);
    } else if (convDate >= thisMonthStart && convDate < thisWeekStart) {
      groups[t.thisMonth].push(conv);
    } else if (convDate >= lastMonthStart && convDate < thisMonthStart) {
      groups[t.lastMonth].push(conv);
    } else {
      groups[t.older].push(conv);
    }
  });

  return Object.entries(groups).filter(([_, convs]) => convs.length > 0);
};

// ============================================
// Format Assistant Markdown
// ============================================

const formatAssistantMarkdown = (md: string) => {
  const lines = md.replace(/\r\n/g, "\n").split("\n");

  let inFence = false;
  let sectionOpen = false;
  let inTable = false;

  const out: string[] = [];

  const isFence = (l: string) => l.trim().startsWith("```");
  const isMdHeading = (l: string) => /^\s{0,3}#{1,6}\s+/.test(l);
  const isBoldTitle = (l: string) => /^\s*\*\*[^*]+\*\*\s*$/.test(l);
  const isHr = (l: string) => /^\s*---+\s*$/.test(l);
  const isListLine = (l: string) => /^\s*([-*+]|\d+\.)\s+/.test(l);
  const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const isTableSep = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(l);

  const looksLikeSectionTitle = (l: string) => {
    const t = l.trim();
    if (!t) return false;
    if (isMdHeading(t) || isBoldTitle(t) || isHr(t)) return true;
    if (t.endsWith(":")) return true;
    if (/\(\s*\d{4}.*\)/.test(t)) return true;
    if (t.length >= 28 && !t.endsWith(".") && !isListLine(t)) return true;
    return false;
  };

  const closeSection = () => {
    if (sectionOpen) {
      out.push("");
      sectionOpen = false;
    }
  };

  for (const rawLine of lines) {
    if (isFence(rawLine)) {
      closeSection();
      inFence = !inFence;
      out.push(rawLine);
      continue;
    }
    if (inFence) {
      out.push(rawLine);
      continue;
    }

    const line = rawLine.replace(/^\t+/g, "  ").replace(/^\s{4,6}(?![-*+]|\d+\.)/, "");
    const trimmed = line.trim();

    if (inTable) {
      if (!trimmed) {
        out.push("");
        inTable = false;
        continue;
      }
      if (isTableRow(line) || isTableSep(line)) {
        out.push(line);
        continue;
      }
      out.push("");
      inTable = false;
    }

    if (isTableRow(line) || isTableSep(line)) {
      closeSection();
      inTable = true;
      out.push(line);
      continue;
    }

    if (!trimmed) {
      if (!sectionOpen) out.push("");
      continue;
    }

    if (isMdHeading(line) || isBoldTitle(line) || isHr(line)) {
      closeSection();
      out.push(line);
      out.push("");
      sectionOpen = true;
      continue;
    }

    if (looksLikeSectionTitle(line) && !isListLine(line)) {
      closeSection();
      out.push(`### ${trimmed.replace(/^#+\s*/, "")}`);
      out.push("");
      sectionOpen = true;
      continue;
    }

    if (isListLine(line)) {
      out.push(line);
      continue;
    }

    if (sectionOpen) {
      out.push(`- ${trimmed}`);
      continue;
    }

    out.push(trimmed);
    out.push("");
  }

  closeSection();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
};

// ============================================
// Main Component
// ============================================

export default function LegalAgentChat() {
  // Auth
  const { userId, isAuthenticated } = useKeycloakUser();

  const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
  const t = useMemo(() => getLegalTranslations(currentLanguage), [currentLanguage]);
  const locale = useMemo(() => getLocale(currentLanguage), [currentLanguage]);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
      () => new Set([getLegalTranslations(getSelectedLanguage()).today])
  );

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
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [showWelcome, setShowWelcome] = useState(true);

  const [userProfile, setUserProfile] = useState<{
    firstName?: string;
    lastName?: string;
  }>({});

  const getInitialsFromName = () => {
    if (!userProfile.firstName && !userProfile.lastName) return 'U';
    const first = userProfile.firstName?.charAt(0) || '';
    const last = userProfile.lastName?.charAt(0) || '';
    return (first + last).toUpperCase() || 'U';
  };
  const initials = useMemo(() => getInitialsFromName(), [userProfile.firstName, userProfile.lastName]);

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(groupName)) {
        newSet.delete(groupName);
      } else {
        newSet.add(groupName);
      }
      return newSet;
    });
  };

  // Language sync
  useEffect(() => {
    const syncLanguage = () => {
      const lang = getSelectedLanguage();
      if (lang === currentLanguage) return;
      setCurrentLanguage(lang);
      setExpandedGroups(new Set([getLegalTranslations(lang).today]));
    };

    window.addEventListener("storage", syncLanguage);
    const intervalId = window.setInterval(syncLanguage, 500);

    return () => {
      window.removeEventListener("storage", syncLanguage);
      window.clearInterval(intervalId);
    };
  }, [currentLanguage]);

  // Scroll to bottom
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

  // ============================================
  // API Functions
  // ============================================

  const fetchUserProfile = useCallback(async () => {
    if (!isAuthenticated || !userId) return;
    try {
      const data = await getUser(userId);
      setUserProfile({
        firstName: data.first_name,
        lastName: data.last_name,
      });
      setProfileImage((data as any).profile_image_url || null);
    } catch (err) {
      console.error("Failed to fetch user profile", err);
    }
  }, [userId, isAuthenticated]);

  const loadConversations = useCallback(async () => {
    if (!userId) return;
    try {
      const response = await legalAgentServiceV2.listConversations(userId);
      const sorted = response.conversations.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      setConversations(sorted);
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
    setShowWelcome(false);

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
              : [{ role: "assistant", content: t.sessionLoaded, timestamp: new Date() }]
      );
      setConversationId(id);
    } catch (error) {
      console.error("Failed to load conversation:", error);
      setMessages([
        { role: "assistant", content: t.sessionNotFound, timestamp: new Date() },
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
    setShowWelcome(false);

    const userMsg: LegalMessage = { role: "user", content: text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);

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
        response = await legalAgentServiceV2.startChat(text, userId, true, onStreamChunk);
        if (response.conversation_id) {
          setConversationId(response.conversation_id);
          setSelectedConversation(response.conversation_id);
        }
        await loadConversations();
      } else {
        response = await legalAgentServiceV2.continueChat(conversationId, text, userId, true, onStreamChunk);
      }

      const files = extractFilesFromResponse(streamedText || response.response, response.filename);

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
      setMessages((prev) => {
        const updated = [...prev];
        if (updated.length > 0 && updated[updated.length - 1].role === "assistant") {
          updated[updated.length - 1] = {
            role: "assistant",
            content: t.temporaryIssue,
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
      alert(t.downloadUnavailable);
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
    setShowWelcome(true);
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

  // ============================================
  // Render
  // ============================================

  if (!isAuthenticated) {
    return (
        <div className="legal-auth-container">
          <div className="legal-auth-card">
            <FileText className="legal-auth-icon" />
            <h2 className="legal-auth-title">{t.authTitle}</h2>
            <p className="legal-auth-subtitle">{t.authSubtitle}</p>
          </div>
        </div>
    );
  }

  const currentSessionTitle = conversations.find(c => c.id === selectedConversation)?.title || t.noTitle;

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
      `}</style>

        <div className="legal-root">
          {/* SIDEBAR OVERLAY */}
          {sidebarOpen && (
              <div
                  className="legal-drawer-overlay legal-drawer-overlay-open"
                  onClick={() => setSidebarOpen(false)}
              />
          )}

          {/* SIDEBAR */}
          <aside
              className={`legal-drawer ${sidebarOpen ? "legal-drawer-open" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-hidden={!sidebarOpen}
          >
            <div className="legal-drawer-header">
              <h2 className="legal-drawer-title">{t.history}</h2>
              <button
                  type="button"
                  className="legal-drawer-close"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="legal-drawer-content">
              <button
                  type="button"
                  className="legal-new-chat-btn"
                  onClick={resetToNewConversation}
              >
                <NewConversationIcon2 />
                <span>{t.newConsultation}</span>
              </button>

              <div className="legal-history-list">
                {conversations.length === 0 ? (
                    <div className="legal-history-empty">
                      <div className="legal-history-empty-title">{t.noConsultations}</div>
                    </div>
                ) : (
                    (() => {
                      const groupedConversations = groupConversationsByDate(conversations, t);
                      return groupedConversations.map(([label, group]) => {
                        const isExpanded = expandedGroups.has(label);
                        return (
                            <div key={label} className="legal-history-group">
                              <button
                                  type="button"
                                  className="legal-history-group-header"
                                  onClick={() => toggleGroup(label)}
                              >
                                <span className="legal-history-group-title">{label}</span>
                                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                              </button>

                              {isExpanded && (
                                  <div className="legal-history-items">
                                    {group.map((conv) => (
                                        <div
                                            key={conv.id}
                                            className={`legal-history-item ${selectedConversation === conv.id ? "legal-history-item-active" : ""}`}
                                            onClick={() => loadConversation(conv.id)}
                                            role="button"
                                            tabIndex={0}
                                        >
                                          <span className="legal-history-item-title">{conv.title || t.noTitle}</span>

                                          <button
                                              type="button"
                                              className="legal-history-item-delete"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setDeleteCandidate(conv.id);
                                              }}
                                              aria-label={t.delete}
                                              title={t.delete}
                                          >
                                            <Trash2 size={16} />
                                          </button>
                                        </div>
                                    ))}
                                  </div>
                              )}
                            </div>
                        );
                      });
                    })()
                )}
              </div>
            </div>
          </aside>

          {/* MAIN CHAT */}
          <div className="legal-main">
            <div className="legal-chat-container">
              {/* HEADER */}
              <div className="legal-header">
                <div className="legal-header-grid">
                  <div className="legal-header-left">
                    <div className="legal-header-title">{t.agentTitle}</div>
                  </div>

                  <div className="legal-header-center">
                    {currentSessionTitle}
                  </div>

                  <div className="legal-header-right">
                    <button
                        className="legal-header-btn"
                        onClick={resetToNewConversation}
                        title={t.newConversation}
                        type="button"
                    >
                      <Plus size={22} color="#595959" />
                    </button>

                    <button
                        className="legal-header-btn"
                        onClick={() => setSidebarOpen(true)}
                        title={t.history}
                        type="button"
                    >
                      <History size={22} color="#595959" />
                    </button>
                  </div>
                </div>
              </div>

              {/* MESSAGES */}
              <div className="legal-messages-container">
                {isLoading ? (
                    <div className="legal-loading">
                      <div className="legal-loading-inner">
                        <Loader2 className="legal-spinner" />
                        <span>{t.loading}</span>
                      </div>
                    </div>
                ) : messages.length === 0 && showWelcome ? (
                    /* WELCOME SCREEN */
                    <div className="legal-welcome">
                      <div className="legal-welcome-glow" />
                      <div className="legal-welcome-avatar">
                        <AssistantIcon />
                      </div>

                      <h2 className="legal-welcome-title">
                        {t.welcomeTitle}
                      </h2>
                      <p className="legal-welcome-subtitle">{t.welcomeSubtitle}</p>

                      <div className="legal-welcome-actions">
                        <button
                            className="legal-welcome-action"
                            onClick={() => setInput(t.actionDraftAct)}
                            type="button"
                        >
                          <DraftIcon />
                          <span>{t.actionDraftAct}</span>
                        </button>

                        <button
                            className="legal-welcome-action"
                            onClick={() => setInput(t.actionLegalQuestion)}
                            type="button"
                        >
                          <QuestionIcon />
                          <span>{t.actionLegalQuestion}</span>
                        </button>
                      </div>
                    </div>
                ) : (
                    /* MESSAGES */
                    <div className="legal-messages">
                      {messages.map((msg, i) => {
                        const last = i === messages.length - 1;
                        const showTyping = isTyping && last && msg.role === "assistant" && msg.content.trim() === "";

                        return (
                            <div
                                key={`${msg.role}-${i}`}
                                className={`legal-message-row ${msg.role === "user" ? "legal-message-row-user" : "legal-message-row-assistant"}`}
                            >
                              <div className={`legal-message ${msg.role === "user" ? "legal-message-user" : "legal-message-assistant"}`}>
                                <div className={`legal-avatar ${msg.role === "user" ? "legal-avatar-user" : ""}`}>
                                  {msg.role === "user" ? (
                                      profileImage ? (
                                          <img src={profileImage} alt={t.profileAlt} className="legal-avatar-img" />
                                      ) : (
                                          <div className="legal-avatar-initials legal-avatar-initials-user">{initials}</div>
                                      )
                                  ) : (
                                      <AssistantIcon />
                                  )}
                                </div>

                                <div className="legal-message-content">
                                  {msg.role === "user" ? (
                                      <div className="legal-message-bubble-user">
                                        <p className="legal-message-text">{msg.content}</p>
                                      </div>
                                  ) : (
                                      <div className="legal-message-bubble-assistant">
                                        <div className="legal-markdown">
                                          {showTyping ? (
                                              <div className="legal-typing">
                                                <div className="legal-typing-dots">
                                                  <div className="legal-typing-dot" />
                                                  <div className="legal-typing-dot" />
                                                  <div className="legal-typing-dot" />
                                                </div>
                                                <span>{t.thinking}</span>
                                              </div>
                                          ) : (
                                              <ReactMarkdown
                                                  remarkPlugins={[remarkGfm]}
                                                  components={{
                                                    p: ({ children }) => <div className="legal-markdown-paragraph">{children}</div>,
                                                  }}
                                              >
                                                {formatAssistantMarkdown(msg.content)}
                                              </ReactMarkdown>
                                          )}
                                        </div>

                                        {msg.files && msg.files.length > 0 && (
                                            <div className="legal-files">
                                              <div className="legal-files-header">
                                                <FileText size={16} />
                                                <span>{t.generatedDocuments(msg.files.length)}</span>
                                              </div>
                                              <div className="legal-files-list">
                                                {msg.files.map((f, idx) => (
                                                    <div key={idx} className="legal-file">
                                                      <div className="legal-file-info">
                                                        {getFileIcon(f.name, f.type)}
                                                        <div>
                                                          <div className="legal-file-name">{f.name}</div>
                                                          <div className="legal-file-type">
                                                            {getFileTypeLabel(f.type, t.fileTypes)}
                                                          </div>
                                                        </div>
                                                      </div>
                                                      <button
                                                          onClick={() => downloadDocument(f.name)}
                                                          className="legal-file-download"
                                                          disabled={isDownloading[f.name]}
                                                      >
                                                        {isDownloading[f.name] ? (
                                                            <Loader2 size={16} className="legal-spin" />
                                                        ) : (
                                                            <Download size={16} />
                                                        )}
                                                      </button>
                                                    </div>
                                                ))}
                                              </div>
                                            </div>
                                        )}
                                      </div>
                                  )}
                                </div>
                              </div>
                            </div>
                        );
                      })}

                      <div ref={messagesEndRef} />
                    </div>
                )}

                {(isLoading || (messages.length === 0 && showWelcome)) && <div ref={messagesEndRef} />}
              </div>

              {/* INPUT AREA */}
              <div className="legal-input-container">
                <div className="legal-input-wrapper">
                  <input
                      ref={fileInputRef}
                      type="file"
                      className="legal-file-input"
                      onChange={handleFileChange}
                      accept=".pdf,.docx,.txt,.jpg,.png,.xlsx,.xls,.csv,.rtf"
                  />

                  {file && (
                      <div className="legal-file-preview">
                        <div className="legal-file-preview-info">
                          {getFileIcon(file.name)}
                          <div>
                            <p className="legal-file-preview-name">{file.name}</p>
                            <p className="legal-file-preview-size">{formatFileSize(file.size)}</p>
                          </div>
                        </div>
                        <button
                            onClick={resetFileInput}
                            className="legal-file-preview-remove"
                        >
                          <X size={18} />
                        </button>
                      </div>
                  )}

                  <div className="legal-input-field">
                  <textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => {
                        setInput(e.target.value);
                        adjustTextareaHeight();
                      }}
                      onKeyDown={handleKeyPress}
                      placeholder={t.placeholder}
                      className="legal-textarea"
                      rows={1}
                  />
                    <button
                        onClick={sendMessage}
                        disabled={isTyping || !input.trim()}
                        className="legal-send-btn"
                        title="Envoyer"
                    >
                      {isTyping ? (
                          <Loader2 className="legal-send-icon legal-spin" />
                      ) : (
                          <Send size={18} className="legal-send-icon" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Delete Confirmation Modal */}
        {deleteCandidate && (
            <div className="legal-modal-overlay">
              <div className="legal-modal">
                <div className="legal-modal-header">
                  <Trash2 size={20} className="legal-modal-icon" />
                  <h3 className="legal-modal-title">{t.deleteModalTitle}</h3>
                </div>
                <p className="legal-modal-body">{t.deleteModalBody}</p>
                <div className="legal-modal-actions">
                  <button
                      onClick={() => setDeleteCandidate(null)}
                      className="legal-modal-btn legal-modal-btn-secondary"
                  >
                    {t.cancel}
                  </button>
                  <button
                      onClick={deleteConversation}
                      className="legal-modal-btn legal-modal-btn-primary"
                  >
                    {t.delete}
                  </button>
                </div>
              </div>
            </div>
        )}
      </>
  );
}