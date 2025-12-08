import React, {
    useEffect,
    useRef,
    useState,
    KeyboardEvent,
    ChangeEvent,
} from "react";
import {FaUserPlus, FaPaperclip, FaTimes, FaMicrophone, FaCheck, FaStop} from "react-icons/fa";
import {getAgents, sendMessage, getAgentsByUser} from "../../api/agents";
import {getConversationMessages} from "../../api/conversations";
import {getLLMs, getDefaultLLM, setDefaultLLM} from "../../api/llms";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import html2pdf from "html2pdf.js";
import "./ChatInterface.css";
import {
    LineChart,
    Line,
    BarChart,
    Bar,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from "recharts";

interface Message {
    from: "user" | "assistant";
    text: string;
}

interface Agent {
    id: string | number;
    name?: string;
}

interface LLM {
    id: string;
    name?: string;
}

interface LLMListResponse {
    llms: LLM[];
}

interface DefaultLLMResponse {
    id: string;
}

// Speech Recognition Types
interface SpeechRecognitionEvent extends Event {
    results: SpeechRecognitionResultList;
    resultIndex: number;
}

interface SpeechRecognitionResultList {
    length: number;
    item(index: number): SpeechRecognitionResult;
    [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
    isFinal: boolean;
    length: number;
    item(index: number): SpeechRecognitionAlternative;
    [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
    transcript: string;
    confidence: number;
}

interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    start(): void;
    stop(): void;
    abort(): void;
    onresult: ((event: SpeechRecognitionEvent) => void) | null;
    onerror: ((event: Event) => void) | null;
    onend: (() => void) | null;
    onstart: (() => void) | null;
}

declare global {
    interface Window {
        SpeechRecognition: new () => SpeechRecognition;
        webkitSpeechRecognition: new () => SpeechRecognition;
    }
}

interface ChatInterfaceProps {
    agentId?: number | string | null,
    userId?: string,
    onAddAgentClick?: () => void,
    onSendFromDashboard?: (agentId: string | number, prompt: string) => void,
    initialPrompt?: string,
    conversationId?: string | null,
    onConversationCreated?: (id: string) => void,
    workspaceId?: string | null
}

/*charting libs */
// Chart colors matching the gradient theme
// Chart colors matching the gradient theme
const CHART_COLORS = ['#E73C7E', '#C471ED', '#A855F7', '#8B5CF6', '#7C3AED', '#6366F1'];

// Function to detect if text contains chart data
const detectChartData = (text: string): { type: string; data: any[] } | null => {
    // Try to parse JSON first
    try {
        const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[1]);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return { type: 'auto', data: parsed };
            }
        }
    } catch {}

// Detect chart type from text keywords
    const lowerText = text.toLowerCase();
    const hasLineKeywords = /line chart|line graph|trend|over time|timeline/i.test(text);
    const hasBarKeywords = /bar chart|bar graph|comparison|compare/i.test(text);
    const hasPieKeywords = /pie chart|pie graph|distribution|percentage|proportion/i.test(text);

    // Try to extract data from markdown table
    const tableRegex = /\|(.+)\|\n\|[-:\s|]+\|\n((?:\|.+\|\n?)+)/g;
    const match = tableRegex.exec(text);

    if (match) {
        const headers = match[1].split('|').map(h => h.trim()).filter(Boolean);
        const rows = match[2].trim().split('\n');

        const data = rows.map(row => {
            const values = row.split('|').map(v => v.trim()).filter(Boolean);
            const obj: any = {};
            headers.forEach((header, i) => {
                const value = values[i];
                // Try to parse as number
                const numValue = parseFloat(value);
                obj[header] = isNaN(numValue) ? value : numValue;
            });
            return obj;
        });

        if (data.length > 0) {
            let type = 'bar';
            if (hasPieKeywords) type = 'pie';
            else if (hasLineKeywords) type = 'line';
            else if (hasBarKeywords) type = 'bar';

            return { type, data };
        }
    }

    return null;
};

// Chart Renderer Component
const ChartRenderer: React.FC<{ type: string; data: any[] }> = ({ type, data }) => {
    if (!data || data.length === 0) return null;

    const keys = Object.keys(data[0]);
    const nameKey = keys[0];
    const valueKeys = keys.slice(1);

    // For pie charts, we need name and value
    if (type === 'pie') {
        const pieData = data.map(item => ({
            name: item[nameKey],
            value: typeof item[valueKeys[0]] === 'number' ? item[valueKeys[0]] : parseFloat(item[valueKeys[0]]) || 0
        }));

        return (
            <div className="chart-container-modern">
                <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                        <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                        >
                            {pieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                    </PieChart>
                </ResponsiveContainer>
            </div>
        );
    }

    // Line chart
    if (type === 'line') {
        return (
            <div className="chart-container-modern">
                <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey={nameKey} stroke="#6b7280" />
                        <YAxis stroke="#6b7280" />
                        <Tooltip
                            contentStyle={{
                                background: 'white',
                                border: '1px solid #e5e7eb',
                                borderRadius: '8px'
                            }}
                        />
                        <Legend />
                        {valueKeys.map((key, index) => (
                            <Line
                                key={key}
                                type="monotone"
                                dataKey={key}
                                stroke={CHART_COLORS[index % CHART_COLORS.length]}
                                strokeWidth={2}
                                dot={{ fill: CHART_COLORS[index % CHART_COLORS.length], r: 4 }}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </div>
        );
    }

    // Bar chart (default)
    return (
        <div className="chart-container-modern">
            <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey={nameKey} stroke="#6b7280" />
                    <YAxis stroke="#6b7280" />
                    <Tooltip
                        contentStyle={{
                            background: 'white',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px'
                        }}
                    />
                    <Legend />
                    {valueKeys.map((key, index) => (
                        <Bar
                            key={key}
                            dataKey={key}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                            radius={[8, 8, 0, 0]}
                        />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const VoiceVisualizer: React.FC<{ isRecording: boolean; audioLevel: number }> = ({ isRecording, audioLevel }) => {
    const bars = 5;

    return (
        <div className="flex items-center justify-center gap-1.5 h-16 px-5">
            {Array.from({ length: bars }).map((_, i) => {
                const baseHeight = isRecording ? 20 + (audioLevel * 30) : 8;
                const randomOffset = isRecording ? Math.sin(Date.now() / 200 + i) * 10 : 0;
                const height = Math.max(8, Math.min(50, baseHeight + randomOffset));

                return (
                    <div
                        key={i}
                        className="voice-bar"
                        style={{
                            height: `${height}px`,
                            animationDelay: `${i * 0.1}s`,
                            opacity: isRecording ? 1 : 0.3,
                        }}
                    />
                );
            })}
        </div>
    );
};

export default function ChatInterface({
                                          agentId: initialAgentId,
                                          onAddAgentClick,
                                          onSendFromDashboard,
                                          initialPrompt,
                                          conversationId,
                                          onConversationCreated,
                                          workspaceId
                                      }: ChatInterfaceProps) {

    const {userId, isAuthenticated} = useKeycloakUser();

    const [agents, setAgents] = useState<Agent[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<string | null>(
        initialAgentId ? String(initialAgentId) : null
    );
    const [isRecording, setIsRecording] = useState(false);
    const [speechText, setSpeechText] = useState("");
    const [interimText, setInterimText] = useState("");
    const [audioLevel, setAudioLevel] = useState(0);
    const [speechSupported, setSpeechSupported] = useState(true);

// Add these refs
    const recognitionRef = useRef<SpeechRecognition | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    const [llms, setLlms] = useState<LLM[]>([]);
    const [selectedLLM, setSelectedLLM] = useState<string | null>(null);

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isAssistantTyping, setIsAssistantTyping] = useState(false);

    const [activeConversationId, setActiveConversationId] = useState<string | null>(
        conversationId || null
    );

    // NEW: local workspace id that can be auto-created from backend
    const [effectiveWorkspaceId, setEffectiveWorkspaceId] = useState<string | null>(
        workspaceId || null
    );
    // Check speech recognition support
    useEffect(() => {
        const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognitionAPI) {
            setSpeechSupported(false);
        }
    }, []);

// Cleanup on unmount
    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                recognitionRef.current.abort();
            }
            if (mediaStreamRef.current) {
                mediaStreamRef.current.getTracks().forEach(track => track.stop());
            }
            if (audioContextRef.current) {
                audioContextRef.current.close();
            }
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
        };
    }, []);

// Audio level analyzer for visualizer
    const startAudioAnalyzer = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaStreamRef.current = stream;

            audioContextRef.current = new AudioContext();
            analyserRef.current = audioContextRef.current.createAnalyser();
            const source = audioContextRef.current.createMediaStreamSource(stream);
            source.connect(analyserRef.current);

            analyserRef.current.fftSize = 256;
            const bufferLength = analyserRef.current.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);

            const updateLevel = () => {
                if (!analyserRef.current || !isRecording) return;

                analyserRef.current.getByteFrequencyData(dataArray);
                const average = dataArray.reduce((a, b) => a + b) / bufferLength;
                setAudioLevel(average / 255);

                animationFrameRef.current = requestAnimationFrame(updateLevel);
            };

            updateLevel();
        } catch (err) {
            console.error("Error accessing microphone for visualization:", err);
        }
    };

    const stopAudioAnalyzer = () => {
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
        }
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(track => track.stop());
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close();
        }
        setAudioLevel(0);
    };

    const startRecording = () => {
        const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognitionAPI) {
            setError("La reconnaissance vocale n'est pas supportée par votre navigateur.");
            return;
        }

        const recognition = new SpeechRecognitionAPI();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'fr-FR';

        recognition.onstart = () => {
            setIsRecording(true);
            setSpeechText("");
            setInterimText("");
            startAudioAnalyzer();
        };

        recognition.onresult = (event: SpeechRecognitionEvent) => {
            let finalTranscript = "";
            let interimTranscript = "";

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const transcript = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    finalTranscript += transcript;
                } else {
                    interimTranscript += transcript;
                }
            }

            if (finalTranscript) {
                setSpeechText(prev => prev + finalTranscript);
            }
            setInterimText(interimTranscript);
        };

        recognition.onerror = (event: any) => {
            console.error("Speech recognition error:", event.error);
            if (event.error === 'not-allowed') {
                setError("L'accès au microphone a été refusé. Veuillez autoriser l'accès.");
            } else if (event.error !== 'aborted') {
                setError("Erreur de reconnaissance vocale. Veuillez réessayer.");
            }
            stopRecording();
        };

        recognition.onend = () => {
            if (isRecording && recognitionRef.current) {
                try {
                    recognition.start();
                } catch (e) {}
            }
        };

        recognitionRef.current = recognition;

        try {
            recognition.start();
        } catch (err) {
            setError("Impossible de démarrer la reconnaissance vocale.");
        }
    };

    const stopRecording = () => {
        setIsRecording(false);
        if (recognitionRef.current) {
            recognitionRef.current.abort();
            recognitionRef.current = null;
        }
        stopAudioAnalyzer();
    };

    const confirmSpeechText = () => {
        const finalText = (speechText + interimText).trim();
        if (finalText) {
            setInput(prev => prev + (prev ? " " : "") + finalText);
        }
        stopRecording();
        setSpeechText("");
        setInterimText("");
        inputRef.current?.focus();
    };

    const cancelSpeechRecording = () => {
        stopRecording();
        setSpeechText("");
        setInterimText("");
    };
    // keep in sync with prop if parent passes something later
    useEffect(() => {
        setEffectiveWorkspaceId(workspaceId || null);
    }, [workspaceId]);

    // @mention functionality
    const [showAgentDropdown, setShowAgentDropdown] = useState(false);
    const [mentionSearch, setMentionSearch] = useState("");
    const [mentionStartIndex, setMentionStartIndex] = useState(-1);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(true);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    /** Normalize agent API formats */
    const normalizeAgents = (data: any): Agent[] => {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.agents)) return data.agents;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    };


    /* ----------------------- Load conversation messages ----------------------- */
    useEffect(() => {
        const load = async () => {
            if (!conversationId || !userId) {
                setMessages([]);
                return;
            }

            try {
                const data = await getConversationMessages(conversationId, userId);

                const mapped = (data.messages || []).flatMap((m: any) => {
                    const out: Message[] = [];
                    if (m.user_entry) out.push({from: "user", text: m.user_entry});
                    if (m.assistant_entry)
                        out.push({from: "assistant", text: m.assistant_entry});
                    return out;
                });

                setMessages(mapped);

                if (data.agent_id) setSelectedAgent(String(data.agent_id));
                if (data.workspace_id) setEffectiveWorkspaceId(String(data.workspace_id)); // NEW
            } catch {
                setError("Impossible de charger cette conversation.");
            }
        };

        load();
    }, [conversationId, userId]);

    /* ---------------------------- Load Agents ---------------------------- */
    useEffect(() => {
        // CHANGED: use effectiveWorkspaceId, and don't hard-block if missing
        if (!isAuthenticated || !userId || !effectiveWorkspaceId) {
            setAgents([]);
            // Do NOT force selectedAgent to null here; keep any auto-created one
            return;
        }

        const fetchAgents = async () => {
            try {
                const raw = await getAgentsByUser(userId, effectiveWorkspaceId);
                const list = normalizeAgents(raw);
                setAgents(list);

                // only auto-select if we have no agent yet
                if (!initialAgentId && !selectedAgent && list.length > 0) {
                    setSelectedAgent(String(list[0].id));
                }
            } catch {
                setError("Erreur de chargement des agents.");
                setAgents([]);
            }
        };

        fetchAgents();
    }, [initialAgentId, userId, isAuthenticated, effectiveWorkspaceId, selectedAgent]);

    /* ----------------------------- Load LLMs ----------------------------- */
    useEffect(() => {
        const loadLLMs = async () => {
            try {
                const data: LLMListResponse = await getLLMs();
                setLlms(data.llms || []);
            } catch {
            }
        };

        loadLLMs();
    }, []);

    /* ---------------------- Load default LLM ---------------------- */
    useEffect(() => {
        const load = async () => {
            try {
                const def: DefaultLLMResponse = await getDefaultLLM();
                setSelectedLLM(def.id);
            } catch {
            }
        };

        load();
    }, []);

    const handleLLMChange = async (newLLM: string) => {
        setSelectedLLM(newLLM);

        try {
            await setDefaultLLM({
                scope: "global",
                scope_id: "global",
                model: newLLM,
            });
        } catch {
        }
    };

    /* ------------------------ Download PDF ------------------------ */
    const handleDownloadPDF = async () => {
        const original = document.querySelector(".chat-pdf-target");
        if (!original) return;

        const cloneContainer = document.getElementById("pdf-clone");
        if (!cloneContainer) return;

        cloneContainer.innerHTML = "";
        const clone = original.cloneNode(true) as HTMLElement;

        // Remove animations and reset styles for PDF
        clone.querySelectorAll("*").forEach((el) => {
            const element = el as HTMLElement;
            element.style.animation = "none";
            element.style.transform = "none";
            element.style.transition = "none";
        });

        // Style the container
        (clone as HTMLElement).style.maxHeight = "none";
        (clone as HTMLElement).style.overflow = "visible";
        (clone as HTMLElement).style.padding = "10px";
        (clone as HTMLElement).style.background = "white";

        // Fix message bubbles for PDF
        clone.querySelectorAll(".message-bubble-modern").forEach((bubble) => {
            const el = bubble as HTMLElement;
            el.style.maxWidth = "100%";
            el.style.width = "auto";
            el.style.display = "block";
            el.style.boxShadow = "0 1px 3px rgba(0,0,0,0.1)";
            el.style.overflow = "visible";
            el.style.wordWrap = "break-word";
            el.style.whiteSpace = "normal";
        });

        // Fix message rows - allow natural flow
        clone.querySelectorAll(".message-row-modern").forEach((row) => {
            const el = row as HTMLElement;
            el.style.marginBottom = "12px";
            el.style.pageBreakInside = "auto";
            el.style.display = "block";
        });

        // Fix text content
        clone.querySelectorAll(".message-text-modern").forEach((text) => {
            const el = text as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
        });

        // Fix code blocks
        clone.querySelectorAll("pre").forEach((pre) => {
            const el = pre as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.overflow = "visible";
            el.style.maxWidth = "100%";
            el.style.fontSize = "10px";
            el.style.padding = "8px";
            el.style.pageBreakInside = "auto";
        });

        clone.querySelectorAll("code").forEach((code) => {
            const el = code as HTMLElement;
            el.style.whiteSpace = "pre-wrap";
            el.style.wordWrap = "break-word";
            el.style.fontSize = "10px";
        });

        // Fix tables
        clone.querySelectorAll("table").forEach((table) => {
            const el = table as HTMLElement;
            el.style.width = "100%";
            el.style.fontSize = "9px";
            el.style.pageBreakInside = "auto";
        });

        clone.querySelectorAll("th, td").forEach((cell) => {
            const el = cell as HTMLElement;
            el.style.padding = "6px 8px";
            el.style.fontSize = "9px";
        });

        cloneContainer.appendChild(clone);

        const opt = {
            margin: 10,
            filename: `conversation-${activeConversationId || "chat"}.pdf`,
            image: {
                type: "jpeg" as "jpeg" | "png" | "webp" | undefined,
                quality: 0.95,
            },
            html2canvas: {
                scale: 1.5,
                useCORS: true,
                logging: false,
                letterRendering: true,
                allowTaint: false,
                backgroundColor: "#ffffff",
                windowWidth: 800,
            },
            jsPDF: {
                unit: "mm",
                format: "a4",
                orientation: "portrait" as "portrait" | "landscape" | undefined,
            },
            pagebreak: {
                mode: "css",
                avoid: [".message-row-modern"],
            },
        };

        try {
            await html2pdf().set(opt).from(clone).save();
        } catch (error) {
            console.error("Error generating PDF:", error);
            setError("Erreur lors de la génération du PDF");
        } finally {
            cloneContainer.innerHTML = "";
        }
    };

    /* ------------------------ Auto scroll to bottom ------------------------ */
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({behavior: "smooth"});
    }, [messages]);

    /* ------------------------ Auto send initial prompt ------------------------ */
    useEffect(() => {
        // CHANGED: let handleSend decide about agent/workspace
        if (initialPrompt) {
            handleSend(initialPrompt);
        }
    }, [initialPrompt]);

    /* ------------------------ File Upload ------------------------ */
    const handleFileUploadClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        const file = files[0];
        setSelectedFile(file);
        console.log("Fichier sélectionné:", file.name);

        e.target.value = "";
    };

    const removeFile = () => {
        setSelectedFile(null);
    };

    /* ------------------------ @Mention Functionality ------------------------ */
    const handleInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        const cursorPos = e.target.selectionStart || 0;

        setInput(value);

        // Auto-resize textarea
        if (inputRef.current) {
            inputRef.current.style.height = "auto";
            inputRef.current.style.height = inputRef.current.scrollHeight + "px";
        }

        // Detect @ symbol
        const textBeforeCursor = value.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf("@");

        if (lastAtIndex !== -1) {
            const afterAt = textBeforeCursor.slice(lastAtIndex + 1);

            // Only show dropdown if there's no space after @
            if (!afterAt.includes(" ")) {
                setMentionSearch(afterAt.toLowerCase());
                setMentionStartIndex(lastAtIndex);
                setShowAgentDropdown(true);
            } else {
                setShowAgentDropdown(false);
            }
        } else {
            setShowAgentDropdown(false);
        }
    };

    const selectAgent = (agent: Agent) => {
        const before = input.slice(0, mentionStartIndex);
        const after = input.slice(mentionStartIndex + mentionSearch.length + 1);
        const agentName = agent.name || `Agent ${agent.id}`;

        setInput(`${before}@${agentName} ${after}`);
        setSelectedAgent(String(agent.id));
        setShowAgentDropdown(false);
        setMentionSearch("");

        inputRef.current?.focus();
    };

    const filteredAgents = agents.filter((agent) =>
        (agent.name || `Agent ${agent.id}`).toLowerCase().includes(mentionSearch)
    );

    /* ----------------------------- Send Message ----------------------------- */
    const handleSend = async (promptOverride?: string) => {
        const textToSend = promptOverride ?? input;
        if (!textToSend.trim()) return;

        if (!userId) {
            setError("Utilisateur non authentifié.");
            return;
        }
        if (!selectedLLM) {
            setError("Modèle LLM non chargé.");
            return;
        }

        // NEW: choose agent id to send
        // - if user selected one → use it
        // - otherwise send "0" so backend auto-creates an agent
        const agentIdToUse = selectedAgent ?? "0";

        // NEW: workspace can be null/empty → backend auto-creates workspace
        const workspaceIdToUse = effectiveWorkspaceId ?? null;

        setMessages((prev) => [...prev, {from: "user", text: textToSend}]);
        setInput("");
        setSelectedFile(null);
        setIsSending(true);
        setIsAssistantTyping(true);
        setError(null);

        try {
            const res = await sendMessage(
                agentIdToUse,
                userId,
                textToSend,
                selectedLLM,
                activeConversationId,
                workspaceIdToUse,
                selectedFile,
                webSearchEnabled
            );

            // NEW: if backend auto-created these, update local state
            if (!effectiveWorkspaceId && res.workspace_id) {
                setEffectiveWorkspaceId(String(res.workspace_id));
            }
            if (!selectedAgent && res.agent_id) {
                setSelectedAgent(String(res.agent_id));
            }

            if (!activeConversationId && res.conversation_id) {
                setActiveConversationId(res.conversation_id);
                onConversationCreated?.(res.conversation_id);
            }

            const aiResponse =
                res.reply || res.message || "L'agent n'a pas fourni de réponse.";

            setMessages((prev) => [
                ...prev,
                {from: "assistant", text: aiResponse},
            ]);

            if (onSendFromDashboard && promptOverride) {
                onSendFromDashboard(agentIdToUse, textToSend);
            }
        } catch (err: any) {
            setError(err?.message || "Erreur lors de l'envoi du message.");
        } finally {
            setIsSending(false);
            setIsAssistantTyping(false);
        }
    };

    const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        // Allow Shift+Enter for new line
        if (e.key === "Enter" && !e.shiftKey && !isSending && !showAgentDropdown) {
            e.preventDefault(); // Prevent new line
            handleSend();
        }

        if (e.key === "Escape" && showAgentDropdown) {
            setShowAgentDropdown(false);
        }
    };

    /* ----------------------------------- UI ----------------------------------- */
    return (
        <div className="chat-interface-modern">
            <div className="chat-main-modern">
                <div className="chat-container-modern">
                    {/* Header with Download Button */}
                    {activeConversationId && (
                        <div className="chat-header-modern">
                            <button className="download-btn" onClick={handleDownloadPDF}>
                                <span className="download-icon">📄</span>
                                Télécharger PDF
                            </button>
                        </div>
                    )}

                    {/* Messages Area */}
                    <div className="messages-wrapper-modern">
                        <div className="messages-container-modern chat-pdf-target">
                            {messages.length === 0 ? (
                                <div className="empty-state-modern">
                                    <div className="empty-icon">💬</div>
                                    <h3 className="empty-title">
                                        Commencez une conversation
                                    </h3>
                                    <p className="empty-text">
                                        Tapez votre message, un agent et un espace de travail
                                        seront créés automatiquement si nécessaire.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {messages.map((msg, idx) => (
                                        <div
                                            key={idx}
                                            className={`message-row-modern ${msg.from === "user"
                                                ? "message-row-user-modern"
                                                : "message-row-assistant-modern"
                                            }`}
                                        >
                                            <div
                                                className={`message-bubble-modern ${msg.from === "user"
                                                    ? "message-user-modern"
                                                    : "message-assistant-modern"
                                                }`}
                                            >
                                                <div className="message-text-modern">
                                                    {msg.from === "assistant" ? (
                                                        (() => {
                                                            const chartInfo = detectChartData(msg.text);

                                                            if (chartInfo) {
                                                                const textWithoutChart = msg.text.replace(/```json[\s\S]*?```/gi, '').trim();

                                                                return (
                                                                    <>
                                                                        {textWithoutChart && (
                                                                            <ReactMarkdown
                                                                                remarkPlugins={[remarkGfm]}
                                                                                components={{
                                                                                    table: ({node, ...props}) => (
                                                                                        <div className="table-wrapper-modern">
                                                                                            <table {...props} />
                                                                                        </div>
                                                                                    ),
                                                                                }}
                                                                            >
                                                                                {textWithoutChart}
                                                                            </ReactMarkdown>
                                                                        )}
                                                                        <ChartRenderer type={chartInfo.type} data={chartInfo.data} />
                                                                    </>
                                                                );
                                                            }

                                                            return (
                                                                <ReactMarkdown
                                                                    remarkPlugins={[remarkGfm]}
                                                                    components={{
                                                                        table: ({node, ...props}) => (
                                                                            <div className="table-wrapper-modern">
                                                                                <table {...props} />
                                                                            </div>
                                                                        ),
                                                                    }}
                                                                >
                                                                    {msg.text}
                                                                </ReactMarkdown>
                                                            );
                                                        })()
                                                    ) : (
                                                        msg.text
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}

                                    {isAssistantTyping && (
                                        <div className="message-row-modern message-row-assistant-modern">
                                            <div className="message-bubble-modern message-assistant-modern">
                                                <div className="typing-indicator-modern">
                                                    <span></span>
                                                    <span></span>
                                                    <span></span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div ref={messagesEndRef}/>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Input Section */}
                    <div className="input-section-modern">
                        {error && (
                            <div className="error-banner-modern">
                                <span className="error-icon-modern">⚠️</span>
                                <span className="error-text-modern">{error}</span>
                            </div>
                        )}

                        {/* Selectors Row */}
                        <div className="selectors-row-modern">
                            <div className="selector-group-modern">
                                <label className="selector-label-modern">Agent</label>
                                <select
                                    value={selectedAgent || ""}
                                    onChange={(e) =>
                                        setSelectedAgent(
                                            e.target.value || null
                                        )
                                    }
                                    className="selector-modern"
                                >
                                    <option value="">
                                        (Auto-création si aucun agent)
                                    </option>
                                    {agents.length > 0 &&
                                        agents.map((agent) => (
                                            <option
                                                key={String(agent.id)}
                                                value={String(agent.id)}
                                            >
                                                {agent.name ?? `Agent ${agent.id}`}
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div className="selector-group-modern">
                                <label className="selector-label-modern">
                                    Modèle
                                </label>
                                <select
                                    value={selectedLLM || ""}
                                    onChange={(e) =>
                                        handleLLMChange(e.target.value)
                                    }
                                    className="selector-modern"
                                >
                                    {llms.length > 0 ? (
                                        llms.map((llm) => (
                                            <option key={llm.id} value={llm.id}>
                                                {llm.name ?? llm.id}
                                            </option>
                                        ))
                                    ) : (
                                        <option disabled>
                                            Aucun modèle disponible
                                        </option>
                                    )}
                                </select>
                            </div>

                            <div className="selector-group-modern">
                                <label className="selector-label-modern">Web Search</label>
                                <button
                                    onClick={() => setWebSearchEnabled(!webSearchEnabled)}
                                    className={`web-search-toggle-btn ${webSearchEnabled ? 'active' : ''}`}
                                    title={webSearchEnabled
                                        ? 'Web search enabled - AI can access real-time information'
                                        : 'Web search disabled - AI uses only training data'
                                    }
                                    type="button"
                                >
    <span className="web-search-toggle-text">
      {webSearchEnabled ? 'Enabled' : 'Disabled'}
    </span>
                                </button>
                            </div>
                        </div>
                        {/* Speech Recording Overlay */}
                        {isRecording && (
                            <div className="absolute bottom-full left-0 right-0 mb-3 z-50 animate-slideUp">
                                <div className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-purple-900 rounded-2xl p-6 shadow-2xl border border-white/10 backdrop-blur-xl">
                                    {/* Header */}
                                    <div className="flex items-center justify-center mb-5">
                                        <div className="flex items-center gap-2.5 px-4 py-2 bg-red-500/15 rounded-full border border-red-500/30">
                                            <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse shadow-lg shadow-red-500/50"></span>
                                            <span className="text-red-200 text-sm font-medium tracking-wide">Enregistrement en cours...</span>
                                        </div>
                                    </div>

                                    {/* Visualizer */}
                                    <VoiceVisualizer isRecording={isRecording} audioLevel={audioLevel} />

                                    {/* Text Preview */}
                                    <div className="bg-black/30 rounded-xl p-5 min-h-[80px] max-h-[150px] overflow-y-auto mb-5 border border-white/5">
                                        {speechText || interimText ? (
                                            <>
                                                <span className="text-white">{speechText}</span>
                                                <span className="text-white/50 italic">{interimText}</span>
                                            </>
                                        ) : (
                                            <span className="text-white/40 italic flex items-center justify-center h-full">Parlez maintenant...</span>
                                        )}
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex gap-3 justify-center">
                                        <button
                                            className="flex items-center gap-2 px-7 py-3 rounded-xl bg-white/10 text-white border border-white/20 font-semibold text-sm hover:bg-white/15 hover:-translate-y-0.5 transition-all duration-200"
                                            onClick={cancelSpeechRecording}
                                            type="button"
                                        >
                                            <FaTimes />
                                            <span>Annuler</span>
                                        </button>
                                        <button
                                            className="flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-semibold text-sm shadow-lg shadow-emerald-500/30 hover:from-emerald-400 hover:to-emerald-500 hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                                            onClick={confirmSpeechText}
                                            type="button"
                                            disabled={!speechText && !interimText}
                                        >
                                            <FaCheck />
                                            <span>Confirmer</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {/* Input Box */}
                        <div className="input-box-modern">
                            {selectedFile && (
                                <div className="file-preview-modern">
                                    <span className="file-name-modern">
                                        📎 {selectedFile.name}
                                    </span>
                                    <button
                                        onClick={removeFile}
                                        className="file-remove-modern"
                                        type="button"
                                    >
                                        <FaTimes/>
                                    </button>
                                </div>
                            )}

                            <div className="input-wrapper-modern">
                                <textarea
                                    ref={inputRef}
                                    placeholder={
                                        "Tapez votre message... (un agent sera créé si nécessaire)"
                                    }
                                    value={input}
                                    onChange={handleInputChange}
                                    onKeyDown={handleInputKeyDown}
                                    className="message-input-modern"
                                    // CHANGED: don't disable when no agents
                                    disabled={isSending|| isRecording}
                                    rows={1}
                                />

                                {/* @Mention Dropdown */}
                                {showAgentDropdown && filteredAgents.length > 0 && (
                                    <div className="agent-dropdown-modern">
                                        {filteredAgents.map((agent) => (
                                            <div
                                                key={String(agent.id)}
                                                className="agent-dropdown-item-modern"
                                                onClick={() =>
                                                    selectAgent(agent)
                                                }
                                            >
                                                <span className="agent-avatar-modern">
                                                    {(
                                                        agent.name ||
                                                        `Agent ${agent.id}`
                                                    )[0].toUpperCase()}
                                                </span>
                                                <span className="agent-name-modern">
                                                    {agent.name ||
                                                        `Agent ${agent.id}`}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="input-actions-modern">
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        style={{display: "none"}}
                                        accept=".txt,.pdf,.doc,.docx,.jpg,.jpeg,.png,.csv"
                                    />
                                    {/* Speech-to-Text Button */}
                                    {speechSupported && (
                                        <button
                                            title={isRecording ? "Arrêter l'enregistrement" : "Reconnaissance vocale"}
                                            className={`icon-button-modern microphone-btn ${isRecording ? 'recording' : ''}`}
                                            type="button"
                                            onClick={isRecording ? stopRecording : startRecording}
                                            disabled={isSending}
                                        >
                                            {isRecording ? <FaStop /> : <FaMicrophone />}
                                        </button>
                                    )}
                                    <button
                                        title="Joindre un fichier"
                                        className="icon-button-modern"
                                        type="button"
                                        onClick={handleFileUploadClick}
                                        disabled={isSending}
                                    >
                                        <FaPaperclip/>
                                    </button>

                                    <button
                                        title="Ajouter un agent"
                                        className="icon-button-modern"
                                        type="button"
                                        onClick={onAddAgentClick}
                                        disabled={isSending}
                                    >
                                        <FaUserPlus/>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleSend()}
                                        // CHANGED: remove !selectedAgent from disabling
                                        disabled={
                                            !input.trim() || isSending
                                        }
                                        className="send-button-modern"
                                    >
                                        {isSending ? (
                                            <>
                                                <div className="spinner-modern"></div>
                                                <span>Envoi...</span>
                                            </>
                                        ) : (
                                            <>
                                                <svg
                                                    className="send-icon-modern"
                                                    fill="none"
                                                    viewBox="0 0 24 24"
                                                    stroke="currentColor"
                                                >
                                                    <path
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        strokeWidth={2}
                                                        d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                                                    />
                                                </svg>
                                                <span>Envoyer</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className="input-hint-modern">
                                <span className="hint-text-modern">
                                    Appuyez sur <kbd>Entrée</kbd> pour
                                    envoyer, <kbd>Shift + Entrée</kbd> pour
                                    une nouvelle ligne
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Invisible cloned content for PDF */}
            <div
                id="pdf-clone"
                style={{
                    position: "absolute",
                    left: "-99999px",
                    top: 0,
                    width: "800px",
                }}
            ></div>
        </div>
    );
}
