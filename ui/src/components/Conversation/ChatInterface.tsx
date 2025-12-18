import React, {
    useEffect,
    useRef,
    useState,
    KeyboardEvent,
    ChangeEvent,
} from "react";
import {FaPaperclip, FaTimes, FaMicrophone, FaCheck, FaStop, FaCopy} from "react-icons/fa";
import {getAgents, sendMessage, getAgentsByUser} from "../../api/agents";
import {getConversationMessages} from "../../api/conversations";
import {getLLMs, getDefaultLLM, setDefaultLLM} from "../../api/llms";
import {uploadWorkspaceFile, downloadWorkspaceFile} from "../../api/workspaces";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import html2pdf from "html2pdf.js";
import "./ChatInterface.css";
import NoMessages from "../../../lastfav.png";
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

// File attachment interface for messages
interface FileAttachment {
    id: string;
    filename: string;
    content_type: string;
    size?: number;
}

interface Message {
    from: "user" | "assistant";
    text: string;
    file?: FileAttachment;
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

// Helper function to get file icon based on content type
const getFileIcon = (contentType: string, filename: string): string => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    
    if (contentType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
        return '🖼️';
    }
    if (contentType === 'application/pdf' || ext === 'pdf') {
        return '📄';
    }
    if (contentType.includes('word') || ['doc', 'docx'].includes(ext)) {
        return '📝';
    }
    if (contentType.includes('excel') || contentType.includes('spreadsheet') || ['xls', 'xlsx', 'csv'].includes(ext)) {
        return '📊';
    }
    if (contentType.includes('powerpoint') || contentType.includes('presentation') || ['ppt', 'pptx'].includes(ext)) {
        return '📽️';
    }
    if (contentType.startsWith('text/') || ['txt', 'md', 'json', 'xml'].includes(ext)) {
        return '📃';
    }
    if (contentType.includes('zip') || contentType.includes('archive') || ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
        return '🗜️';
    }
    return '📎';
};

// Helper function to format file size
const formatFileSize = (bytes?: number): string => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Helper function to normalize excessive newlines in text
const normalizeNewlines = (text: string): string => {
    return text
        // Ensure headers have proper blank line before them (required for markdown rendering)
        .replace(/([^\n])\n(#{1,6}\s)/g, '$1\n\n$2')
        // Replace 3+ consecutive newlines with 2 (preserve paragraph breaks for markdown)
        .replace(/\n{3,}/g, '\n\n')
        // Fix numbered lists where number is ALONE on a line (e.g., "1.\n  Title" -> "1. Title")
        // Only match if number+dot is followed by newline (not by content on same line)
        // And NOT if the next line starts with # (markdown header) or - or * (sub-bullets)
        .replace(/^(\d+[\.\)]\s*)\n\s*(?![#\-\*•])/gm, '$1')
        .trim();
};

// Helper function to get file type label
const getFileTypeLabel = (contentType: string, filename: string): string => {
    const ext = filename.split('.').pop()?.toUpperCase() || '';
    
    if (contentType.startsWith('image/')) return 'Image';
    if (contentType === 'application/pdf') return 'PDF';
    if (contentType.includes('word')) return 'Word';
    if (contentType.includes('excel') || contentType.includes('spreadsheet')) return 'Excel';
    if (contentType.includes('powerpoint') || contentType.includes('presentation')) return 'PowerPoint';
    if (contentType.startsWith('text/')) return 'Texte';
    if (ext) return ext;
    return 'Fichier';
};

// Code Block with Copy Button Component
const CodeBlock: React.FC<{ children: any; className?: string }> = ({ children, className }) => {
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
        const code = String(children).replace(/\n$/, '');
        navigator.clipboard.writeText(code).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    // Check if it's a code block (pre) or inline code
    const isCodeBlock = className?.includes('language-');

    if (!isCodeBlock) {
        return <code className={className}>{children}</code>;
    }

    return (
        <div className="code-block-wrapper">
            <button
                className="copy-code-btn"
                onClick={handleCopy}
                title={copied ? "Copié !" : "Copier le code"}
            >
                {copied ? <FaCheck /> : <FaCopy />}
            </button>
            <pre>
                <code className={className}>{children}</code>
            </pre>
        </div>
    );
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

// Custom Select Component
interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
}

interface CustomSelectProps {
    value: string;
    onChange: (value: string) => void;
    options: SelectOption[];
    className?: string;
    placeholder?: string;
}

const CustomSelect: React.FC<CustomSelectProps> = ({ value, onChange, options, className, placeholder }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selectRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find(opt => opt.value === value);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (optionValue: string, disabled?: boolean) => {
        if (disabled) return;
        onChange(optionValue);
        setIsOpen(false);
    };

    return (
        <div ref={selectRef} className={`modern-select-wrapper ${className || ''} ${isOpen ? 'open' : ''}`}>
            <div
                className="modern-select-display"
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className={selectedOption?.value ? 'modern-select-text' : 'modern-select-placeholder'}>
                    {selectedOption?.label || placeholder || 'Select...'}
                </span>
            </div>

            {isOpen && (
                <div className="modern-select-dropdown">
                    {options.map((option) => (
                        <div
                            key={option.value}
                            className={`modern-select-option ${option.value === value ? 'selected' : ''} ${option.disabled ? 'disabled' : ''}`}
                            onClick={() => handleSelect(option.value, option.disabled)}
                        >
                            {option.label}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

// File Attachment Card Component
interface FileAttachmentCardProps {
    file: FileAttachment;
    workspaceId: string | null;
    isUserMessage?: boolean;
}

const FileAttachmentCard: React.FC<FileAttachmentCardProps> = ({ file, workspaceId, isUserMessage }) => {
    const [downloading, setDownloading] = useState(false);

    const handleDownload = async () => {
        if (!workspaceId || downloading) return;
        
        setDownloading(true);
        try {
            await downloadWorkspaceFile(workspaceId, file.id, file.filename);
        } catch (err: any) {
            console.error('Download error:', err);
            alert(err.message || 'Erreur lors du téléchargement du fichier.');
        } finally {
            setDownloading(false);
        }
    };

    const icon = getFileIcon(file.content_type, file.filename);
    const typeLabel = getFileTypeLabel(file.content_type, file.filename);
    const sizeLabel = formatFileSize(file.size);

    return (
        <button
            type="button"
            onClick={handleDownload}
            disabled={downloading || !workspaceId}
            className={`file-attachment-card ${isUserMessage ? 'file-attachment-user' : 'file-attachment-assistant'}`}
            title={`Télécharger ${file.filename}`}
        >
            <div className="file-attachment-icon">
                {downloading ? (
                    <div className="file-download-spinner"></div>
                ) : (
                    <span>{icon}</span>
                )}
            </div>
            <div className="file-attachment-info">
                <span className="file-attachment-name">{file.filename}</span>
                <span className="file-attachment-meta">
                    {typeLabel}{sizeLabel ? ` • ${sizeLabel}` : ''}
                </span>
            </div>
            <div className="file-attachment-download-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="7 10 12 15 17 10"></polyline>
                    <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
            </div>
        </button>
    );
};

export default function ChatInterface({
                                          agentId: initialAgentId,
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

    // File upload states - Updated for workspace upload
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);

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
    const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(false);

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
                    if (m.user_entry) {
                        const userMsg: Message = { from: "user", text: m.user_entry };
                        // Check if there's file info in the message
                        if (m.file) {
                            userMsg.file = m.file;
                        }
                        out.push(userMsg);
                    }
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
     // --- ADD HEADER WITH LOGO + COPYRIGHT TEXT ---
// --- ADD HEADER WITH BIGGER LOGO (NO OVERLAP) ---
const header = document.createElement("div");
header.setAttribute("aria-hidden", "true");

header.style.display = "flex";
header.style.alignItems = "center";
header.style.justifyContent = "center";
header.style.gap = "16px"; // espace clair entre logo et texte
header.style.marginBottom = "18px";
header.style.paddingBottom = "10px";
header.style.borderBottom = "1px solid #e5e7eb";
header.style.pageBreakInside = "avoid";
header.style.breakInside = "avoid";
header.style.width = "100%";

// LOGO (PLUS GRAND)
const img = document.createElement("img");
img.src = "/MSAI.svg";
img.alt = "MindState AI";

// ✅ logo plus grand mais stable
img.style.height = "80px";   // ← augmente ici si tu veux encore plus
img.style.width = "auto";
img.style.objectFit = "contain";
img.style.flexShrink = "0"; // empêche le texte de pousser le logo
(img as any).crossOrigin = "anonymous";

// TEXTE COPYRIGHT
const text = document.createElement("div");
text.textContent =
  "© Ce document a été généré par MindState AI - The Agentic AI Platform";

text.style.fontSize = "12px";
text.style.lineHeight = "1.4";
text.style.color = "#6b7280";
text.style.maxWidth = "480px";
text.style.marginBottom = "6px"; // 🔥 ajuste visuellement la ligne
text.style.whiteSpace = "normal";
text.style.wordBreak = "break-word";

// assemble
header.appendChild(img);
header.appendChild(text);

// 👉 header en haut du PDF
clone.prepend(header);

    // Append clone to hidden container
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
    if (!selectedFile && !isUploading) {
        fileInputRef.current?.click();
    }
};


    const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    setSelectedFile(file);
    setError(null);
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
    const agentIdToUse = selectedAgent ?? "0";

    // NEW: workspace can be null/empty → backend auto-creates workspace
    const workspaceIdToUse = effectiveWorkspaceId ?? null;

    // If there is a selected file and a workspace id, upload it first
    let uploadedFileInfoToSend: FileAttachment | null = null;
    if (selectedFile && effectiveWorkspaceId) {
        setIsUploading(true);
        try {
            const uploadedFile = await uploadWorkspaceFile(effectiveWorkspaceId, selectedFile);
            uploadedFileInfoToSend = {
                id: uploadedFile.id,
                filename: uploadedFile.filename,
                content_type: uploadedFile.content_type,
                size: selectedFile.size,
            };
        } catch (err: any) {
            console.error("Upload error:", err);
            setError(err?.message || "Erreur lors du téléversement du fichier.");
            setIsUploading(false);
            return; // Stop sending if upload fails
        } finally {
            setIsUploading(false);
        }
    }

    // Create message with file attachment if present
    const userMessage: Message = { from: "user", text: textToSend };
    if (uploadedFileInfoToSend) {
        userMessage.file = uploadedFileInfoToSend;
    }

    // Optimistically add the user's message
    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    // Store file data for the API call before clearing UI state
    const fileToSend = selectedFile; // raw File or null

    // Clear only the file selection UI state (we no longer have uploadedFileInfo state)
    setSelectedFile(null);
    // NOTE: do NOT call setUploadedFileInfo(null) — that state has been removed.

    setIsSending(true);
    setIsAssistantTyping(true);
    setError(null);

    // Reset textarea height after sending
    if (inputRef.current) {
        inputRef.current.style.height = 'auto';
    }

    try {
        const res = await sendMessage(
            agentIdToUse,
            userId,
            textToSend,
            selectedLLM,
            activeConversationId,
            workspaceIdToUse,
            fileToSend,
            webSearchEnabled,
            uploadedFileInfoToSend // Pass the workspace file info for backend storage (or null)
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
            { from: "assistant", text: aiResponse },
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
        // Submit on Enter (without Shift)
        if (e.key === "Enter" && !e.shiftKey && !isSending && !showAgentDropdown) {
            e.preventDefault();
            handleSend();
        }

        if (e.key === "Escape" && showAgentDropdown) {
            setShowAgentDropdown(false);
        }
    };

    // Auto-resize textarea
    const handleTextareaInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
        const target = e.target as HTMLTextAreaElement;
        target.style.height = 'auto';
        const maxHeight = Math.min(window.innerHeight * 0.4, 300); // 40vh or 300px max
        target.style.height = Math.min(target.scrollHeight, maxHeight) + 'px';
    };

    // Check if upload button should be disabled
    const isUploadDisabled = !!selectedFile || isUploading;

    /* ----------------------------------- UI ----------------------------------- */
    return (
        <div className="chat-interface-modern">
            <div className="chat-main-modern">
                <div className="chat-container-modern">
                    {/* Header */}
                    <div className="chat-header-modern">
                        <div className="header-actions">
                            {activeConversationId && (
                                <button className="download-btn" onClick={handleDownloadPDF} title="Télécharger la conversation">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                        <polyline points="7 10 12 15 17 10"></polyline>
                                        <line x1="12" y1="15" x2="12" y2="3"></line>
                                    </svg>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Messages Area */}
                    <div className="messages-wrapper-modern">
                        <div className="messages-container-modern chat-pdf-target">
                            {messages.length === 0 ? (
                                <div className="empty-state-modern">
                                    <img src={NoMessages} alt="Aucun message" className="empty-image-modern" />
                                    <h3 className="empty-title">
                                        Lancez votre première conversation !
                                    </h3>
                                    <p className="empty-text">
                                        Sélectionnez un agent et un modèle, puis tapez votre message pour commencer.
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
                                                {/* File attachment display */}
                                                {msg.file && (
                                                    <div className="message-file-attachment">
                                                        <FileAttachmentCard
                                                            file={msg.file}
                                                            workspaceId={effectiveWorkspaceId}
                                                            isUserMessage={msg.from === "user"}
                                                        />
                                                    </div>
                                                )}
                                                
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
                                    code: ({node, className, children, ...props}: any) => {
                                        const match = /language-(\w+)/.exec(className || '');
                                        return match ? (
                                            <CodeBlock className={className}>{children}</CodeBlock>
                                        ) : (
                                            <code className={className} {...props}>{children}</code>
                                        );
                                    },
                                }}
                            >
                                {normalizeNewlines(textWithoutChart)}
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
                        code: ({node, className, children, ...props}: any) => {
                            const match = /language-(\w+)/.exec(className || '');
                            return match ? (
                                <CodeBlock className={className}>{children}</CodeBlock>
                            ) : (
                                <code className={className} {...props}>{children}</code>
                            );
                        },
                    }}
                >
                    {normalizeNewlines(msg.text)}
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
                            {/* File Preview - Updated with uploading state */}
                            {(selectedFile || isUploading) && (
                                <div className="file-preview-modern">
                                    <div className="file-preview-content">
                                        <span className="file-preview-icon">
                                            {selectedFile ? getFileIcon(selectedFile.type, selectedFile.name) : '📎'}
                                        </span>
                                        <div className="file-preview-info">
                                            <span className="file-name-modern">
                                                {selectedFile?.name || 'Fichier'}
                                            </span>
                                            {isUploading && (
                                                <span className="file-upload-status">Téléversement...</span>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        onClick={removeFile}
                                        className="file-remove-modern"
                                        type="button"
                                        disabled={isUploading}
                                    >
                                        <FaTimes/>
                                    </button>
                                </div>
                            )}

                            <div className="input-wrapper-modern">
                                {/* Controls avant le textarea */}
                                <div className="input-controls-inline">
    {/* Attach file - Now disabled when file is selected */}
    <button
        className={`input-control-icon-btn ${isUploadDisabled ? 'disabled' : ''}`}
        type="button"
        onClick={handleFileUploadClick}
        title={isUploadDisabled ? "Un fichier est déjà sélectionné" : "Joindre un fichier"}
        disabled={isUploadDisabled}
    >
        <FaPaperclip />
    </button>

    {/* Agent select */}
<CustomSelect
    value={selectedAgent || ""}
    onChange={(value) => setSelectedAgent(value || null)}
    options={[
        { value: "", label: "Sélectionner un agent" },
        ...agents.map((agent) => ({
            value: String(agent.id),
            label: agent.name ?? `Agent ${agent.id}`
        }))
    ]}
    className="agent-select"
    placeholder="Sélectionner un agent"
/>

{/* LLM select */}
<CustomSelect
    value={selectedLLM || ""}
    onChange={(value) => handleLLMChange(value)}
    options={llms.length > 0
        ? llms.map((llm) => ({
            value: llm.id,
            label: llm.name ?? llm.id
        }))
        : [{ value: "", label: "Aucun modèle disponible", disabled: true }]
    }
    className="llm-select"
    placeholder="Sélectionner un modèle"
/>


    {/* Microphone icon beside other controls */}
    {speechSupported && (
        <button
            title={
                isRecording
                    ? "Arrêter l'enregistrement"
                    : "Reconnaissance vocale"
            }
            className={`input-control-icon-btn microphone-btn ${
                isRecording ? "recording" : ""
            }`}
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isSending}
        >
            {isRecording ? <FaStop /> : <FaMicrophone />}
        </button>
    )}

    {/* Web search toggle aligned to the right */}
    <label className="web-search-toggle">
        <input
            type="checkbox"
            checked={webSearchEnabled}
            onChange={(e) => setWebSearchEnabled(e.target.checked)}
            className="web-search-checkbox"
        />
        <span className="web-search-label">Recherche Web</span>
    </label>
</div>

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

                                <div className="input-with-send">
                                    <textarea
                                        ref={inputRef}
                                        placeholder="Tapez votre message et appuyez sur Entrée pour envoyer..."
                                        value={input}
                                        onChange={handleInputChange}
                                        onKeyDown={handleInputKeyDown}
                                        onInput={handleTextareaInput}
                                        className="message-input-modern"
                                        disabled={isSending || isRecording}
                                        rows={1}
                                    />

                                    <button
                                        type="button"
                                        onClick={() => handleSend()}
                                        disabled={!input.trim() || isSending}
                                        className="send-button-modern"
                                    >
                                        {isSending ? (
                                            <div className="spinner-modern"></div>
                                        ) : (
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
                                        )}
                                    </button>
                                </div>

                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileChange}
                                    style={{ display: "none" }}
                                    accept=".txt,.pdf,.doc,.docx,.jpg,.jpeg,.png,.csv"
                                />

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