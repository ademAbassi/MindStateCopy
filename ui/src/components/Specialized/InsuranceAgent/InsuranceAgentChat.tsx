import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Loader2,
    Send,
    Plus,
    History,
    ChevronDown,
    ChevronRight,
    AlertCircle,
    Camera,
} from "lucide-react";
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
}

interface SessionInfo {
    id: string;
    title: string;
    lastActivity: string;
}

const UserAvatar = ({ profileImage, initials = "U" }: { profileImage?: string | null; initials?: string }) => (
    <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center overflow-hidden shadow-inner">
        {profileImage ? (
            <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
        ) : (
            <div className="text-sm font-semibold text-gray-600">{initials}</div>
        )}
    </div>
);

const InsuranceAgentAvatar = () => (
    <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center shadow-lg">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    </div>
);

const InsuranceAgentChat: React.FC = () => {
    const navigate = useNavigate();
    const { userId } = useKeycloakUser();
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [streaming, setStreaming] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [showHistorySidebar, setShowHistorySidebar] = useState(false);
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [userInitials, setUserInitials] = useState("U");

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (messages.length === 0) {
            setMessages([
                {
                    role: "assistant",
                    content: "Bonjour ! Je suis votre assistant assurance MindState. Comment puis-je vous aider aujourd'hui ? Vous pouvez me poser des questions sur vos polices, sinistres ou garanties.",
                    timestamp: new Date(),
                },
            ]);
        }
    }, [messages.length]);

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
            if (data.first_name && data.last_name) {
                setUserInitials((data.first_name[0] + data.last_name[0]).toUpperCase());
            }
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
                title: c.title || "Nouvelle conversation",
                lastActivity: c.updated_at || c.created_at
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

        // Add placeholder for assistant message
        setMessages(prev => [...prev, { role: "assistant", content: "", timestamp: new Date() }]);

        try {
            let currentResponse = "";
            const onChunk = (chunk: string) => {
                currentResponse += chunk;
                setMessages(prev => {
                    const newMessages = [...prev];
                    newMessages[newMessages.length - 1].content = currentResponse;
                    return newMessages;
                });
            };

            if (conversationId) {
                const res = await continueConversation(conversationId, userId, userMessage, true, onChunk);
                if (res.conversation_id) setConversationId(res.conversation_id);
            } else {
                const res = await startConversation(userId, userMessage, true, onChunk);
                if (res.conversation_id) {
                    setConversationId(res.conversation_id);
                    loadConversations(); // Refresh history to show new conversation
                }
            }
        } catch (err) {
            console.error("Chat error:", err);
            setMessages(prev => [...prev, { role: "assistant", content: "Désolé, une erreur est survenue lors du traitement de votre demande." }]);
        } finally {
            setStreaming(false);
        }
    };

    const selectConversation = async (id: string) => {
        if (!userId) return;
        setConversationId(id);
        setLoadingHistory(true);
        try {
            const data = await getConversationMessages(id, userId);
            setMessages(data.messages.map((m: any) => ({
                role: m.role,
                content: m.content,
                timestamp: new Date()
            })));
            setShowHistorySidebar(false);
        } catch (err) {
            console.error("Error loading messages:", err);
        } finally {
            setLoadingHistory(false);
        }
    };

    const startNewChat = () => {
        setConversationId(null);
        setMessages([
            {
                role: "assistant",
                content: "Bonjour ! Je suis votre assistant assurance MindState. Comment puis-je vous aider aujourd'hui ?",
                timestamp: new Date(),
            },
        ]);
        setShowHistorySidebar(false);
    };

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden font-sans text-gray-900">
            {/* Sidebar for History */}
            <div className={`fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-gray-200 transform transition-transform duration-300 ease-in-out ${showHistorySidebar ? 'translate-x-0' : '-translate-x-full'} md:relative md:translate-x-0`}>
                <div className="flex flex-col h-full">
                    <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                        <h2 className="text-xl font-bold text-blue-800">Assurance</h2>
                        <button onClick={startNewChat} className="p-2 bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition-colors">
                            <Plus size={20} />
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 space-y-1">
                        {loadingHistory ? (
                            <div className="flex justify-center p-4">
                                <Loader2 className="animate-spin text-blue-500" />
                            </div>
                        ) : sessions.length === 0 ? (
                            <p className="text-sm text-center text-gray-500 mt-10">Aucun historique</p>
                        ) : (
                            sessions.map(s => (
                                <button
                                    key={s.id}
                                    onClick={() => selectConversation(s.id)}
                                    className={`w-full text-left p-3 rounded-xl transition-all ${conversationId === s.id ? 'bg-blue-50 text-blue-700 shadow-sm border-l-4 border-blue-600' : 'hover:bg-gray-100'}`}
                                >
                                    <p className="text-sm font-medium truncate">{s.title}</p>
                                    <p className="text-xs text-gray-400 mt-1">{new Date(s.lastActivity).toLocaleDateString()}</p>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {/* Main Chat Area */}
            <div className="flex-1 flex flex-col relative h-full">
                <header className="h-20 bg-white border-b border-gray-200 flex items-center justify-between px-6 shadow-sm z-10">
                    <div className="flex items-center gap-4">
                        <button onClick={() => setShowHistorySidebar(!showHistorySidebar)} className="md:hidden p-2 text-gray-500">
                            <History size={24} />
                        </button>
                        <InsuranceAgentAvatar />
                        <div>
                            <h1 className="text-lg font-bold text-gray-800">Expert Assurance</h1>
                            <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                                <span className="text-xs text-gray-500 font-medium">Assistant IA actif</span>
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={() => navigate("/insurance-agent/scan")}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all shadow-md active:scale-95"
                    >
                        <Camera size={18} />
                        <span className="font-semibold text-sm">Scanner des documents</span>
                    </button>
                </header>

                {/* Messages Container */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8 scroll-smooth pb-32">
                    <div className="max-w-4xl mx-auto space-y-8">
                        {messages.map((m, i) => (
                            <div key={i} className={`flex gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                                <div className="flex-shrink-0 mt-1">
                                    {m.role === 'user' ? (
                                        <UserAvatar profileImage={profileImage} initials={userInitials} />
                                    ) : (
                                        <InsuranceAgentAvatar />
                                    )}
                                </div>
                                <div className={`max-w-[80%] rounded-2xl p-4 shadow-sm ${m.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white border border-gray-100 rounded-tl-none'}`}>
                                    <div className={`prose prose-sm max-w-none ${m.role === 'user' ? 'text-white' : 'text-gray-800'}`}>
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {m.content || "..."}
                                        </ReactMarkdown>
                                    </div>
                                    {m.timestamp && (
                                        <div className={`text-[10px] mt-2 ${m.role === 'user' ? 'text-blue-100 text-right' : 'text-gray-400'}`}>
                                            {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        {streaming && (
                            <div className="flex gap-4">
                                <InsuranceAgentAvatar />
                                <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-none p-4 shadow-sm">
                                    <div className="flex gap-1">
                                        <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce" />
                                        <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce [animation-delay:0.2s]" />
                                        <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce [animation-delay:0.4s]" />
                                    </div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                </div>

                {/* Input Area */}
                <div className="absolute bottom-0 inset-x-0 p-6 bg-gradient-to-t from-gray-50 via-gray-50 to-transparent">
                    <div className="max-w-4xl mx-auto">
                        <div className="relative group">
                            <textarea
                                ref={textareaRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        handleSendMessage();
                                    }
                                }}
                                placeholder="Posez votre question sur votre assurance..."
                                rows={1}
                                className="w-full bg-white border border-gray-200 rounded-2xl p-4 pr-16 shadow-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all resize-none group-hover:border-gray-300"
                                style={{ maxHeight: '200px' }}
                            />
                            <button
                                onClick={handleSendMessage}
                                disabled={!input.trim() || streaming}
                                className={`absolute right-3 bottom-3 p-2 rounded-xl transition-all ${input.trim() && !streaming ? 'bg-blue-600 text-white shadow-md hover:bg-blue-700 active:scale-95' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                            >
                                {streaming ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
                            </button>
                        </div>
                        <p className="text-[10px] text-center text-gray-400 mt-3 font-medium">
                            L'IA peut faire des erreurs. Vérifiez les informations importantes.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InsuranceAgentChat;
