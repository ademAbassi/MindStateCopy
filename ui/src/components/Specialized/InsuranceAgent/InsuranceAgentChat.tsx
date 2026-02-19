import React, { useEffect, useRef, useState, useMemo } from "react";
import {
    Loader2,
    Paperclip,
    Send,
    X,
    AlertCircle,
    CheckCircle,
    Search,
    ChevronDown,
    ChevronRight,
    Plus,
    History,
    FileUp,
    Scan,
    Camera,
    Menu
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import {
    startConversation,
    continueConversation,
    listConversations,
    getConversationMessages,
    deleteConversation
} from "../../../api/insuranceAgent/insuranceAgentApi";
import { getUser } from "../../../api/users";

interface Message {
    role: "user" | "assistant";
    content: string;
    timestamp?: Date;
    id?: number;
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

// Avatar pour l'utilisateur
const UserAvatar = ({ profileImage, initials = "U" }: { profileImage?: string | null; initials?: string }) => {
    return (
        <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '20px',
            background: '#F0F0F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: 'inset 4px 0 4px 0 rgba(0, 0, 0, 0.25)'
        }}>
            {profileImage ? (
                <img
                    src={profileImage}
                    alt="Profile"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
            ) : (
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#595959' }}>{initials}</div>
            )}
        </div>
    );
};

// Avatar pour l'agent d'assurance
const AgentAvatar = () => (
    <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '20px',
        background: '#2563EB',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: 'inset 4px 0 4px 0 rgba(0, 0, 0, 0.25)'
    }}>
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    </div>
);

// Conversation Item Component
const ConversationItem: React.FC<{
    session: SessionInfo;
    isActive: boolean;
    onSelect: () => void;
    onDelete: (e: React.MouseEvent) => void;
    noTitleText: string;
}> = ({ session, isActive, onSelect, onDelete, noTitleText }) => {
    return (
        <div
            className="conversation-item-new"
            onClick={onSelect}
            style={{
                background: isActive ? '#EFF6FF' : 'transparent',
            }}
        >
            <div className="conversation-item-content">
                {isActive && <div className="conversation-indicator" />}
                <div className="conversation-title-text">{session.title || noTitleText}</div>
            </div>

            <button
                type="button"
                className="conversation-menu-button"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(e);
                }}
            >
                <div className="menu-dot" />
                <div className="menu-dot" />
                <div className="menu-dot" />
            </button>
        </div>
    );
};

// Icônes SVG
const ThreeDotsIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1648_14095)">
            <path d="M11 12C11 12.2652 11.1054 12.5196 11.2929 12.7071C11.4804 12.8946 11.7348 13 12 13C12.2652 13 12.5196 12.8946 12.7071 12.7071C12.8946 12.5196 13 12.2652 13 12C13 11.7348 12.8946 11.4804 12.7071 11.2929C12.5196 11.1054 12.2652 11 12 11C11.7348 11 11.4804 11.1054 11.2929 11.2929C11.1054 11.4804 11 11.7348 11 12Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 19C11 19.2652 11.1054 19.5196 11.2929 19.7071C11.4804 19.8946 11.7348 20 12 20C12.2652 20 12.5196 19.8946 12.7071 19.7071C12.8946 19.5196 13 19.2652 13 19C13 18.7348 12.8946 18.4804 12.7071 18.2929C12.5196 18.1054 12.2652 18 12 18C11.7348 18 11.4804 18.1054 11.2929 18.2929C11.1054 18.4804 11 18.7348 11 19Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 5C11 5.26522 11.1054 5.51957 11.2929 5.70711C11.4804 5.89464 11.7348 6 12 6C12.2652 6 12.5196 5.89464 12.7071 5.70711C12.8946 5.51957 13 5.26522 13 5C13 4.73478 12.8946 4.48043 12.7071 4.29289C12.5196 4.10536 12.2652 4 12 4C11.7348 4 11.4804 4.10536 11.2929 4.29289C11.1054 4.48043 11 4.73478 11 5Z" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <defs>
            <clipPath id="clip0_1648_14095">
                <rect width="24" height="24" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

const InsuranceAgentChat: React.FC = () => {
    const { userId } = useKeycloakUser();
    const navigate = useNavigate();

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [streaming, setStreaming] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["Aujourd'hui"]));
    const [showHistorySidebar, setShowHistorySidebar] = useState(true);
    const [showPlusMenu, setShowPlusMenu] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [userProfile, setUserProfile] = useState<{ firstName?: string; lastName?: string }>({});

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const plusMenuRef = useRef<HTMLDivElement>(null);

    const translations = {
        'Français': {
            history: "Historique",
            searchPlaceholder: "Rechercher une conversation...",
            newConversation: "Nouvelle conversation",
            today: "Aujourd'hui",
            yesterday: "Hier",
            older: "Plus ancien",
            noConversations: "Aucune conversation trouvée !",
            startConversation: "Démarrez votre première conversation.",
            welcomeMessage: "Bonjour ! Je suis votre Expert Assurance MindState. Comment puis-je vous aider aujourd'hui ? Vous pouvez me poser des questions sur vos polices, sinistres ou garanties.",
            placeholder: "Posez votre question sur votre assurance...",
            agentTitle: "Expert Assurance",
            activeStatus: "Assistant IA actif",
            noTitle: "Conversation sans titre",
            scanAction: "Scanner des documents",
            quickMenu: "Menu rapide"
        }
    };

    const t = translations.Français;

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (plusMenuRef.current && !plusMenuRef.current.contains(event.target as Node)) {
                setShowPlusMenu(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        if (messages.length === 0) {
            setMessages([
                {
                    role: "assistant",
                    content: t.welcomeMessage,
                    timestamp: new Date(),
                },
            ]);
        }
    }, [t.welcomeMessage]);

    useEffect(() => {
        if (userId) {
            loadConversations();
            loadUserProfile();
        }
    }, [userId]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const loadUserProfile = async () => {
        if (!userId) return;
        try {
            const data = await getUser(userId);
            setUserProfile({ firstName: data.first_name, lastName: data.last_name });
            setProfileImage((data as any).profile_image_url || null);
        } catch (err) {
            console.error("Error loading profile:", err);
        }
    };

    const loadConversations = async () => {
        if (!userId) return;
        setLoadingHistory(true);
        try {
            const data = await listConversations(userId);
            setSessions(data.conversations.map((c: any) => ({
                id: c.id,
                title: c.title || t.noTitle,
                preview: "",
                lastActivity: c.updated_at || c.created_at,
                messageCount: 0
            })));
        } catch (err) {
            console.error("Error listing conversations:", err);
        } finally {
            setLoadingHistory(false);
        }
    };

    const handleSendMessage = async () => {
        if (!input.trim() || !userId) return;

        const userMessage = input.trim();
        setInput("");
        setMessages(prev => [...prev, { role: "user", content: userMessage, timestamp: new Date() }]);
        setStreaming(true);
        setMessages(prev => [...prev, { role: "assistant", content: "", timestamp: new Date() }]);

        try {
            let currentResponse = "";
            const onChunk = (chunk: string) => {
                currentResponse += chunk;
                setMessages(prev => {
                    const newMessages = [...prev];
                    const lastIdx = newMessages.length - 1;
                    newMessages[lastIdx] = { ...newMessages[lastIdx], content: currentResponse };
                    return newMessages;
                });
            };

            if (conversationId) {
                await continueConversation(conversationId, userId, userMessage, true, onChunk);
            } else {
                const res = await startConversation(userId, userMessage, true, onChunk);
                if (res.conversation_id) {
                    setConversationId(res.conversation_id);
                    loadConversations();
                }
            }
        } catch (err) {
            console.error("Chat error:", err);
            setMessages(prev => {
                const newMessages = [...prev];
                newMessages[newMessages.length - 1].content = "Désolé, une erreur est survenue.";
                return newMessages;
            });
        } finally {
            setStreaming(false);
        }
    };

    const selectConversation = async (id: string) => {
        if (!userId) return;
        setConversationId(id);
        const data = await getConversationMessages(id, userId);
        setMessages(data.messages.map((m: any) => ({
            role: m.role,
            content: m.content,
            timestamp: new Date()
        })));
        if (window.innerWidth < 768) {
            setIsSidebarOpen(false);
        }
    };

    const startNewChat = () => {
        setConversationId(null);
        setMessages([{ role: "assistant", content: t.welcomeMessage, timestamp: new Date() }]);
        if (window.innerWidth < 768) {
            setIsSidebarOpen(false);
        }
    };

    const deleteSession = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!userId) return;
        try {
            await deleteConversation(id, userId);
            if (conversationId === id) startNewChat();
            loadConversations();
        } catch (err) {
            console.error("Error deleting:", err);
        }
    };

    const getInitialsFromName = () => {
        if (!userProfile.firstName && !userProfile.lastName) return 'U';
        const first = userProfile.firstName?.charAt(0) || '';
        const last = userProfile.lastName?.charAt(0) || '';
        return (first + last).toUpperCase();
    };

    const groupSessionsByDate = (sessions: SessionInfo[]) => {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const groups: { [key: string]: SessionInfo[] } = {
            [t.today]: [],
            [t.yesterday]: [],
            [t.older]: []
        };

        sessions.forEach(session => {
            const date = new Date(session.lastActivity);
            const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            if (dateOnly.getTime() === today.getTime()) groups[t.today].push(session);
            else if (dateOnly.getTime() === yesterday.getTime()) groups[t.yesterday].push(session);
            else groups[t.older].push(session);
        });

        return Object.entries(groups).filter(([_, s]) => s.length > 0);
    };

    const groupedSessions = useMemo(() => {
        const filtered = sessions.filter(s => s.title.toLowerCase().includes(searchQuery.toLowerCase()));
        return groupSessionsByDate(filtered);
    }, [sessions, searchQuery, t]);

    const toggleGroup = (group: string) => {
        const newGroups = new Set(expandedGroups);
        if (newGroups.has(group)) newGroups.delete(group);
        else newGroups.add(group);
        setExpandedGroups(newGroups);
    };

    const styles = `
        .main-container { overflow: hidden; max-width: 100%; height: 100vh; font-family: 'Inter', sans-serif; background: #FFF; }
        .conversations-container { display: flex; height: 100vh; background: #FCFCFC; padding: 16px; gap: 8px; padding-top: 24px; overflow: hidden; position: relative; }
        .conversations-sidebar-new { width: 320px; height: 100%; background: #FFF; border-radius: 16px; border: 1px solid #F0F0F0; display: flex; flex-direction: column; flex-shrink: 0; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05); transition: all 0.3s ease; z-index: 100; }
        .sidebar-header { padding: 24px; border-bottom: 1px solid #F0F0F0; display: flex; justify-content: space-between; align-items: center; }
        .sidebar-title { color: #262626; font-size: 20px; font-weight: 600; }
        .sidebar-content { flex: 1; padding: 24px; display: flex; flex-direction: column; gap: 16px; overflow: hidden; }
        .search-box { height: 44px; padding: 0 8px; background: white; border-radius: 12px; border: 0.7px solid #D9D9D9; display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
        .search-input2 { flex: 1; height: 100%; padding: 12px 0; border: none; outline: none; background: transparent; font-size: 14px; font-weight: 500; color: #595959; }
        .new-conversation-button { padding: 12px 16px; background: #2563EB; border: none; border-radius: 16px; display: flex; justify-content: center; align-items: center; gap: 8px; cursor: pointer; transition: all 0.2s ease; margin-top: 4px; }
        .new-conversation-button:hover { background: #1D4ED8; transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.2); }
        .new-conversation-button span { color: white; font-size: 16px; font-weight: 600; }
        .conversations-scroll { flex: 1; overflow-y: auto; padding: 12px 0; display: flex; flex-direction: column; scrollbar-width: none; }
        .conversations-scroll::-webkit-scrollbar { display: none; }
        .conversation-group { display: flex; flex-direction: column; gap: 8px; }
        .group-header { padding: 8px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; }
        .group-title { color: #8C8C8C; font-size: 14px; font-weight: 500; }
        .conversation-item-new { padding: 8px; display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer; border-radius: 8px; transition: all 0.2s ease; }
        .conversation-item-new:hover { background: #EFF6FF; }
        .conversation-item-content { flex: 1; display: flex; align-items: center; gap: 8px; min-width: 0; }
        .conversation-indicator { width: 8px; height: 8px; background: #2563EB; flex-shrink: 0; border-radius: 50%; }
        .conversation-title-text { flex: 1; color: #595959; font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .conversation-menu-button { width: 20px; height: 20px; background: transparent; border: none; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; }
        .menu-dot { width: 4px; height: 4px; border-radius: 50%; background: #BFBFBF; }
        .chat-area { flex: 1; background: #ffffff; overflow: hidden; display: flex; flex-direction: column; border-radius: 16px; border: 1px solid #F0F0F0; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05); height: 100%; transition: all 0.3s ease; }
        .messages-container { flex: 1; overflow-y: auto; padding: 24px; position: relative; }
        .messages-container::-webkit-scrollbar { display: none; }
        .message-wrapper { margin-bottom: 24px; display: flex; flex-direction: column; width: 100%; }
        .user-message-wrapper { align-items: flex-end; }
        .assistant-message-wrapper { align-items: flex-start; }
        .message-content { display: flex; gap: 12px; max-width: 85%; align-items: flex-start; }
        .message-avatar { flex-shrink: 0; width: 40px; height: 40px; border-radius: 20px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #F0F0F0; box-shadow: inset 4px 0 4px 0 rgba(0, 0, 0, 0.25); }
        .user-message-avatar { background: #2563EB; order: 1; }
        .message-bubble-container { max-width: calc(100% - 52px); }
        .user-message-content { background: #F3F4F6; color: #1F2937; padding: 12px 16px; border-radius: 16px; width: fit-content; max-width: 100%; margin-top: 8px; word-break: break-word; }
        .assistant-content { font-size: 14px; line-height: 1.5; color: #374151; padding-top: 4px; word-break: break-word; }
        .assistant-content p { margin-bottom: 0.5rem; }
        .message-input-container { display: flex; width: 100%; max-width: 1000px; padding: 12px; flex-direction: column; align-items: flex-start; gap: 12px; border-radius: 16px; background: #F9FAFB; margin: 0 auto 12px auto; border: 1px solid #E5E7EB; }
        .input-content { display: flex; align-items: flex-end; width: 100%; gap: 12px; }
        .message-textarea { flex: 1; background: transparent; border: none; outline: none; font-size: 14px; font-weight: 500; line-height: 1.5; color: #111827; resize: none; min-height: 24px; max-height: 120px; padding: 8px 0; }
        .send-button { width: 40px; height: 40px; min-width: 40px; min-height: 40px; max-width: 40px; max-height: 40px; background: #2563EB; border: none; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); transition: all 0.2s; flex-shrink: 0; padding: 0; margin-bottom: 2px; }
        .send-button:hover:not(:disabled) { background: #1D4ED8; transform: translateY(-1px); }
        .send-button:disabled { opacity: 0.5; cursor: not-allowed; }
        .messages-container:has(.message-wrapper:only-child) { display: flex; align-items: center; justify-content: center; min-height: 60vh; }
        .messages-container:has(.message-wrapper:only-child) .message-wrapper { min-height: 60vh; display: flex; justify-content: center; align-items: center; margin-bottom: 0; }
        .messages-container:has(.message-wrapper:only-child) .message-content { flex-direction: column; align-items: center; text-align: center; max-width: 100%; }
        .messages-container:has(.message-wrapper:only-child) .assistant-content { display: flex; flex-direction: column; align-items: center; padding-top: 20px; font-size: 18px; font-weight: 500; color: #1F2937; max-width: 600px; }
        .floating-plus-button { position: absolute; right: 16px; top: 16px; z-index: 30; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform 0.2s ease; border-radius: 50%; background: #F3F4F6 !important; border:none !important; outline: none !important; }
        .floating-plus-button:hover { transform: scale(1.1); background: #E5E7EB !important; }
        .plus-menu { position: absolute; right: 16px; top: 56px; z-index: 50; background: white; border-radius: 12px; border: 1px solid #F0F0F0; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1); min-width: 200px; }
        .sidebar-toggle-mobile { display: none; margin-right: 12px; }

        @media (max-width: 768px) {
            .conversations-container { padding: 8px; pt: 16px; gap: 0; }
            .conversations-sidebar-new { 
                position: absolute; 
                left: -330px; 
                top: 0; 
                bottom: 0; 
                border-radius: 0; 
                margin: 0; 
                box-shadow: 4px 0 12px rgba(0,0,0,0.1);
            }
            .conversations-sidebar-new.open { left: 0; }
            .sidebar-toggle-mobile { display: flex; align-items: center; cursor: pointer; padding: 4px; border-radius: 8px; background: #F3F4F6; }
            .message-content { max-width: 95%; }
            .message-input-container { margin-bottom: 8px; width: calc(100% - 16px); }
            .sidebar-overlay { 
                position: absolute; 
                inset: 0; 
                background: rgba(0,0,0,0.4); 
                z-index: 95; 
                opacity: 0; 
                pointer-events: none; 
                transition: opacity 0.3s ease; 
            }
            .sidebar-overlay.active { opacity: 1; pointer-events: auto; }
            .messages-container { padding: 16px; }
        }
    `;

    return (
        <div className="main-container">
            <style>{styles}</style>
            <div className={`sidebar-overlay ${isSidebarOpen ? 'active' : ''}`} onClick={() => setIsSidebarOpen(false)} />
            <div className="conversations-container">
                {/* Sidebar */}
                <div className={`conversations-sidebar-new ${isSidebarOpen ? 'open' : ''}`}>
                    <div className="sidebar-header">
                        <h2 className="sidebar-title">{t.history}</h2>
                        <div className="flex items-center gap-2">
                            <ThreeDotsIcon />
                            <button className="md:hidden p-1" onClick={() => setIsSidebarOpen(false)}>
                                <X size={20} />
                            </button>
                        </div>
                    </div>
                    <div className="sidebar-content">
                        <div className="search-box">
                            <Search className="search-icon2" size={20} color="#595959" />
                            <input
                                type="text"
                                placeholder={t.searchPlaceholder}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="search-input2"
                            />
                        </div>
                        <button className="new-conversation-button" onClick={startNewChat}>
                            <Plus size={20} strokeWidth={2.5} />
                            <span>{t.newConversation}</span>
                        </button>
                        <div className="conversations-scroll">
                            <div className="grouped-conversations">
                                {groupedSessions.map(([name, sessions]) => (
                                    <div key={name} className="conversation-group">
                                        <div className="group-header" onClick={() => toggleGroup(name)}>
                                            <span className="group-title">{name}</span>
                                            {expandedGroups.has(name) ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                        </div>
                                        {expandedGroups.has(name) && (
                                            <div className="group-items">
                                                {sessions.map(s => (
                                                    <ConversationItem
                                                        key={s.id}
                                                        session={s}
                                                        isActive={conversationId === s.id}
                                                        onSelect={() => selectConversation(s.id)}
                                                        onDelete={(e) => deleteSession(s.id, e)}
                                                        noTitleText={t.noTitle}
                                                    />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Chat Area */}
                <div className="flex-1 h-full relative">
                    <button className="floating-plus-button" onClick={() => setShowPlusMenu(!showPlusMenu)}>
                        <Plus size={18} color="#333" />
                    </button>

                    {showPlusMenu && (
                        <div className="plus-menu" ref={plusMenuRef}>
                            <button className="plus-menu-item" onClick={() => { navigate("/insurance-agent/scan"); setShowPlusMenu(false); }}>
                                <Camera className="plus-menu-icon" />
                                {t.scanAction}
                            </button>
                            <button className="plus-menu-item" onClick={() => { startNewChat(); setShowPlusMenu(false); }}>
                                <Plus className="plus-menu-icon" />
                                {t.newConversation}
                            </button>
                        </div>
                    )}

                    <div className="chat-area">
                        <div className="p-4 md:p-6 border-b border-[#F0F0F0] flex-shrink-0">
                            <div className="flex items-center justify-between md:justify-start gap-4">
                                <div className="flex items-center gap-3">
                                    <button className="sidebar-toggle-mobile" onClick={() => setIsSidebarOpen(true)}>
                                        <Menu size={20} />
                                    </button>
                                    <div className="text-lg md:text-xl font-semibold text-[#262626]">{t.agentTitle}</div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse"></div>
                                    <div className="text-sm md:text-[16px] font-medium text-[#8C8C8C]">{t.activeStatus}</div>
                                </div>
                            </div>
                        </div>

                        <div className="messages-container">
                            {messages.map((m, i) => (
                                <div key={i} className={`message-wrapper ${m.role === "user" ? "user-message-wrapper" : "assistant-message-wrapper"}`}>
                                    <div className={`message-content ${m.role === "user" ? "user-message" : "assistant-message"}`}>
                                        <div className={`message-avatar ${m.role === "user" ? "user-message-avatar" : ""}`}>
                                            {m.role === "user" ? (
                                                profileImage ? <img src={profileImage} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ color: 'white', fontWeight: 'bold' }}>{getInitialsFromName()}</div>
                                            ) : <AgentAvatar />}
                                        </div>
                                        <div className="message-bubble-container">
                                            {m.role === "user" ? (
                                                <div className="user-message-content shadow-sm">{m.content}</div>
                                            ) : (
                                                <div className="assistant-content">
                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content || "..."}</ReactMarkdown>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <div ref={messagesEndRef} />
                        </div>

                        <div className="px-6 pb-6">
                            <div className="message-input-container shadow-sm">
                                <div className="input-content">
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                                        placeholder={t.placeholder}
                                        className="message-textarea"
                                        rows={1}
                                    />
                                    <button onClick={handleSendMessage} disabled={streaming || !input.trim()} className="send-button">
                                        {streaming ? <Loader2 size={24} className="animate-spin text-white" /> : <Send size={24} className="text-white" />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InsuranceAgentChat;
