import React, { useEffect, useRef, useState } from "react";
import {
    Download,
    FileSpreadsheet,
    Loader2,
    Plus,
    X,
    Send,
    Trash2,
    Clock,
    TrendingUp,
    Paperclip,
    Menu
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { financeAgentService, ChartData } from "../../../api/finance";
import Chart from 'chart.js/auto';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { FaCheck, FaCopy } from "react-icons/fa";
import PlotlyChart from "../../finance/PlotlyChart";

// Chart colors matching the theme
const CHART_COLORS = ['#059669', '#10B981', '#34D399', '#6EE7B7', '#A7F3D0', '#D1FAE5'];

// Function to detect if text contains chart data
const detectChartData = (text: string): { type: string; data: any[] } | null => {
    const lowerText = text.toLowerCase();
    const hasLineKeywords = /line chart|line graph|trend|over time|timeline/i.test(text);
    const hasBarKeywords = /bar chart|bar graph|comparison|compare/i.test(text);
    const hasPieKeywords = /pie chart|pie graph|distribution|percentage|proportion/i.test(text);

    try {
        const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[1]);
            if (Array.isArray(parsed) && parsed.length > 0) {
                if (hasBarKeywords) return { type: 'bar', data: parsed };
                if (hasPieKeywords) return { type: 'pie', data: parsed };
                if (hasLineKeywords) return { type: 'line', data: parsed };

                const keys = Object.keys(parsed[0] || {});
                const valueKeys = keys.slice(1);
                if (valueKeys.length === 1) {
                    const rows = parsed.length;
                    const preferPie = rows > 0 && rows <= 8;
                    return { type: preferPie ? 'pie' : 'line', data: parsed };
                }
                return { type: 'line', data: parsed };
            }
        }
    } catch (e) { }

    // Markdown table detection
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
                const numValue = parseFloat(value);
                obj[header] = isNaN(numValue) ? value : numValue;
            });
            return obj;
        });
        if (data.length > 0) {
            let type = 'bar';
            if (hasPieKeywords) type = 'pie';
            else if (hasLineKeywords) type = 'line';
            return { type, data };
        }
    }
    return null;
};

// Code Block with Copy Button
const CodeBlock: React.FC<{ children: any; className?: string }> = ({ children, className }) => {
    const [copied, setCopied] = useState(false);
    const handleCopy = () => {
        const code = String(children).replace(/\n$/, '');
        navigator.clipboard.writeText(code).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };
    const isCodeBlock = className?.includes('language-');
    if (!isCodeBlock) return <code className={className}>{children}</code>;
    return (
        <div className="relative group">
            <button
                className="absolute right-2 top-2 p-1.5 bg-gray-800/10 hover:bg-gray-800/20 rounded-md transition-colors opacity-0 group-hover:opacity-100"
                onClick={handleCopy}
                title={copied ? "Copié !" : "Copier"}
            >
                {copied ? <FaCheck className="text-emerald-600" size={14} /> : <FaCopy className="text-gray-500" size={14} />}
            </button>
            <pre className="p-4 bg-gray-900 text-gray-100 rounded-xl overflow-x-auto text-xs">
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

    return (
        <div className="mt-4 p-4 bg-white rounded-2xl border border-gray-200 shadow-sm w-full h-[300px] md:h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
                {type === 'pie' ? (
                    <PieChart>
                        <Pie
                            data={data.map(item => ({
                                name: item[nameKey],
                                value: typeof item[valueKeys[0]] === 'number' ? item[valueKeys[0]] : parseFloat(item[valueKeys[0]]) || 0
                            }))}
                            cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                            dataKey="value"
                        >
                            {data.map((_, index) => <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                        <Legend />
                    </PieChart>
                ) : type === 'line' ? (
                    <LineChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                        <XAxis dataKey={nameKey} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend />
                        {valueKeys.map((key, index) => (
                            <Line key={key} type="monotone" dataKey={key} stroke={CHART_COLORS[index % CHART_COLORS.length]} strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                        ))}
                    </LineChart>
                ) : (
                    <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                        <XAxis dataKey={nameKey} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend />
                        {valueKeys.map((key, index) => (
                            <Bar key={key} dataKey={key} fill={CHART_COLORS[index % CHART_COLORS.length]} radius={[6, 6, 0, 0]} />
                        ))}
                    </BarChart>
                )}
            </ResponsiveContainer>
        </div>
    );
};

interface Message {
    role: "user" | "assistant";
    content?: string;
    file?: File;
    kpis?: Record<string, any>;
    pdfUrl?: string;
    timestamp?: Date;
    charts?: ChartData[];  // Plotly charts from backend
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

const extractPdfUrlFromContent = (content?: string): string | null => {
    if (!content) return null;
    const match = content.match(/\((https?:\/\/[^\s)]+\.pdf[^\s)]*)\)/i);
    if (match) return match[1];
    const plain = content.match(/(https?:\/\/[^\s]+\.pdf[^\s]*)/i);
    if (plain) return plain[1];
    return null;
};

export default function FinanceAgentInterface() {
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "assistant",
            content: "Bienvenue dans **Finance Agent V2 - Intelligence Pro**\n\nJe suis votre assistant IA spécialisé dans l'analyse financière. Envoyez-moi vos documents et je vous fournirai :\n\n• Analyse complète des ratios financiers\n• Détection des risques en temps réel\n• Recommandations stratégiques personnalisées\n• Rapport PDF professionnel généré automatiquement\n\n*Formats acceptés : Excel (.xlsx, .xls), CSV*",
            timestamp: new Date(),
        },
    ]);
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [thinking, setThinking] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [deleteCandidate, setDeleteCandidate] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, uploading]);

    useEffect(() => {
        loadSessions();
    }, []);

    const loadSessions = async () => {
        try {
            const sessionList = await financeAgentService.getSessions();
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

    const loadSession = async (sessionIdToLoad: string) => {
        if (sessionIdToLoad === "new") {
            setSessionId(null);
            setMessages([{
                role: "assistant",
                content: "Prêt à analyser vos données financières ! Importez votre premier fichier pour commencer.",
                timestamp: new Date(),
            }]);
            setSidebarOpen(false); // Fermer la sidebar sur mobile
            return;
        }

        try {
            const history = await financeAgentService.getHistory(sessionIdToLoad);
            const formattedMessages: Message[] = history.messages.map(msg => ({
                role: msg.role as "user" | "assistant",
                content: msg.content,
                kpis: msg.kpis,
                pdfUrl: msg.pdf_url,
                timestamp: new Date(),
            }));
            setMessages(formattedMessages.length > 0 ? formattedMessages : [{ role: "assistant", content: "Session chargée", timestamp: new Date() }]);
            setSessionId(sessionIdToLoad);
            setSidebarOpen(false); // Fermer la sidebar sur mobile
        } catch {
            setMessages([{ role: "assistant", content: "Session introuvable.", timestamp: new Date() }]);
            setSessionId(null);
        }
    };

    const downloadPDF = async (pdfUrl?: string | null, kpis?: Record<string, any>) => {
        if (!pdfUrl) return;

        try {
            const response = await fetch(pdfUrl);
            const originalBlob = await response.blob();
            const arrayBuffer = await originalBlob.arrayBuffer();

            const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
            const pdfDoc = await PDFDocument.load(arrayBuffer);

            // Ajouter le logo MSAI à la première page
            try {
                const logoResponse = await fetch('/MSAI.png');
                if (logoResponse.ok) {
                    const logoBytes = await logoResponse.arrayBuffer();
                    const logoImage = await pdfDoc.embedPng(logoBytes);

                    const pages = pdfDoc.getPages();
                    const firstPage = pages[0];
                    const { width, height } = firstPage.getSize();

                    firstPage.drawImage(logoImage, {
                        x: width - 70,
                        y: height - 40,
                        width: 50,
                        height: 25,
                    });

                    const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
                    firstPage.drawText('Finance Intelligence Pro', {
                        x: width - 200,
                        y: height - 70,
                        size: 10,
                        font: helveticaFont,
                        color: rgb(0.07, 0.56, 0.41),
                    });

                    firstPage.drawLine({
                        start: { x: 40, y: height - 80 },
                        end: { x: width - 40, y: height - 80 },
                        thickness: 1,
                        color: rgb(0.9, 0.9, 0.9),
                    });
                }
            } catch (logoError) {
                console.warn('Logo non trouvé, PDF généré sans logo');
            }

            // === Forcer l'ajout de graphes ===
            if (kpis) {
                const numericKPIs = Object.entries(kpis).filter(([_, v]) => typeof v === "number");
                if (numericKPIs.length > 0) {
                    const labels = numericKPIs.map(([k]) => k.replace(/_/g, " ").toUpperCase());
                    const data = numericKPIs.map(([_, v]) => v as number);

                    // Créer un canvas visible temporairement pour forcer le rendu
                    const canvas = document.createElement('canvas');
                    canvas.width = 600;
                    canvas.height = 400;
                    canvas.style.display = 'none'; // Caché
                    document.body.appendChild(canvas); // Ajouter au DOM pour forcer le rendu

                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        const chart = new Chart(ctx, {
                            type: 'bar',
                            data: {
                                labels,
                                datasets: [{
                                    label: 'Métriques Financières',
                                    data,
                                    backgroundColor: 'rgba(16, 185, 129, 0.6)', // Vert émeraude transparent
                                    borderColor: 'rgb(16, 185, 129)',
                                    borderWidth: 1
                                }]
                            },
                            options: {
                                responsive: false,
                                scales: {
                                    y: {
                                        beginAtZero: true
                                    }
                                }
                            }
                        });

                        // Forcer mise à jour
                        chart.update();

                        // Attendre un peu pour le rendu complet
                        await new Promise(resolve => setTimeout(resolve, 500));

                        const imageData = canvas.toDataURL('image/png');
                        const imageBytes = await fetch(imageData).then(res => res.arrayBuffer());
                        const pngImage = await pdfDoc.embedPng(imageBytes);

                        // Ajouter une page pour le graphe
                        const graphPage = pdfDoc.addPage([612, 792]);
                        const { width, height } = graphPage.getSize();

                        graphPage.drawText('Graphiques Financiers', {
                            x: 50,
                            y: height - 50,
                            size: 24,
                            font: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
                            color: rgb(0.07, 0.56, 0.41),
                        });

                        graphPage.drawImage(pngImage, {
                            x: 50,
                            y: height - 500,
                            width: 500,
                            height: 333,
                        });

                        // Nettoyer
                        chart.destroy();
                        document.body.removeChild(canvas);
                    }
                }
            }

            // Sauvegarder et télécharger
            const modifiedPdfBytes = await pdfDoc.save();
            const modifiedBlob = new Blob([modifiedPdfBytes], { type: 'application/pdf' });
            const modifiedUrl = URL.createObjectURL(modifiedBlob);

            const date = new Date();
            const formattedDate = date.toISOString().split('T')[0];
            const customFileName = `Rapport_Finance_Intelligence_${formattedDate}.pdf`;

            const link = document.createElement('a');
            link.href = modifiedUrl;
            link.download = customFileName;
            link.target = '_blank';
            link.style.display = 'none';

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            setTimeout(() => URL.revokeObjectURL(modifiedUrl), 1000);

        } catch (error) {
            console.error("Erreur de téléchargement:", error);
            // Fallback
            const link = document.createElement('a');
            link.href = pdfUrl;
            link.download = `Rapport_Finance_${new Date().toISOString().split('T')[0]}.pdf`;
            link.click();
        }
    };

    const handleFileUpload = async (userMessage?: string) => {
        if (!file || uploading) return;

        setUploading(true);

        const userMsg: Message = {
            role: "user",
            timestamp: new Date(),
        };

        if (userMessage && userMessage.trim()) {
            userMsg.content = userMessage.trim();
        }
        if (file) {
            userMsg.file = file;
        }

        setMessages(prev => [...prev, userMsg]);

        try {
            let response;
            let currentConversationId = sessionId;

            if (sessionId) {
                // Continue existing session
                setThinking(true);
                response = await financeAgentService.sendMessage(
                    userMessage || "Analyse ce fichier",
                    sessionId,
                    file
                );
            } else {
                // Start new session
                response = await financeAgentService.startSession(userMessage || "Analyse ce fichier", file);
                currentConversationId = response.conversation_id;
                setSessionId(currentConversationId);

                const newSession: SessionInfo = {
                    id: currentConversationId,
                    title: `${file.name.split('.')[0]}`,
                    preview: userMessage?.trim() || "Fichier uploadé",
                    lastActivity: new Date().toISOString(),
                    messageCount: 2
                };

                await financeAgentService.saveSession(newSession);
                await loadSessions();
            }

            // Both startSession and sendMessage return a response with 'response' field if successful
            // For startSession, it might be just "file uploaded", for sendMessage it's the analysis

            setMessages(prev => [
                ...prev,
                {
                    role: "assistant",
                    content: response.response || `${file.name} chargé avec succès !`,
                    kpis: response.kpis || undefined,
                    charts: response.charts || undefined,
                    timestamp: new Date(),
                },
            ]);

        } catch (error: any) {

            const errorMsg = error.message || "Format de fichier non supporté. Utilisez Excel (.xlsx, .xls) ou CSV.";
            setMessages(prev => [...prev, {
                role: "assistant",
                content: `Erreur d'upload\n\n${errorMsg}`,
                timestamp: new Date(),
            }]);
        } finally {
            setUploading(false);
            setThinking(false);
            setFile(null);
        }
    };

    const sendMessage = async () => {
        if ((!input.trim() && !file) || uploading || thinking) return;

        if (file) {
            await handleFileUpload(input.trim());
            setInput("");
            return;
        }

        if (!sessionId) {
            // Start a new session with just the message
            const userMsg = input.trim();
            setMessages(prev => [...prev, {
                role: "user",
                content: userMsg,
                timestamp: new Date(),
            }]);
            setInput("");
            setThinking(true);

            try {
                const response = await financeAgentService.startSession(userMsg);
                const { conversation_id } = response;

                setSessionId(conversation_id);

                // Add new session to list
                const newSession: SessionInfo = {
                    id: conversation_id,
                    title: userMsg.length > 30 ? userMsg.substring(0, 30) + "..." : userMsg,
                    preview: userMsg,
                    lastActivity: new Date().toISOString(),
                    messageCount: 2
                };

                // Optimistically update session list
                setSessions(prev => [newSession, ...prev]);
                // Save and reload
                await financeAgentService.saveSession(newSession);
                await loadSessions();

                setMessages(prev => [
                    ...prev,
                    {
                        role: "assistant",
                        content: response.response || "Je suis là pour vous aider.",
                        charts: response.charts || undefined,
                        timestamp: new Date(),
                    },
                ]);
            } catch (error: any) {
                const errorMsg = error.message || "Erreur lors de la création de la session.";
                setMessages(prev => [...prev, {
                    role: "assistant",
                    content: `Erreur: ${errorMsg}`,
                    timestamp: new Date(),
                }]);
            } finally {
                setThinking(false);
            }
            return;
        }

        const userMsg = input.trim();
        setMessages(prev => [...prev, {
            role: "user",
            content: userMsg,
            timestamp: new Date(),
        }]);
        setInput("");
        setThinking(true);

        try {
            const chatResponse = await financeAgentService.sendMessage(userMsg, sessionId);

            setMessages(prev => [
                ...prev,
                {
                    role: "assistant",
                    content: chatResponse.response || "Analyse complétée avec succès.",
                    kpis: chatResponse.kpis || undefined,
                    charts: chatResponse.charts || undefined,
                    timestamp: new Date(),
                },
            ]);
        } catch (error: any) {
            const errorMsg = error.message || "Service temporairement indisponible. Veuillez réessayer.";
            setMessages(prev => [
                ...prev,
                {
                    role: "assistant",
                    content: `Erreur de connexion\n\n${errorMsg}`,
                    timestamp: new Date(),
                },
            ]);
        } finally {
            setThinking(false);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            e.target.value = '';
        }
    };

    const resetFileInput = () => {
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const createNewConversation = () => {
        setSessionId(null);
        setMessages([{
            role: "assistant",
            content: "Prêt à analyser vos données financières ! Importez votre premier fichier pour commencer.",
            timestamp: new Date(),
        }]);
        setSidebarOpen(false); // Fermer la sidebar sur mobile
    };

    const confirmDelete = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setDeleteCandidate(id);
    };

    const performDelete = async () => {
        if (!deleteCandidate) return;
        try {
            const updated = sessions.filter(s => s.id !== deleteCandidate);
            localStorage.setItem("finance_sessions", JSON.stringify(updated));
            setSessions(updated);
            if (sessionId === deleteCandidate) createNewConversation();
        } catch (error) {
            console.error("Erreur suppression:", error);
        } finally {
            setDeleteCandidate(null);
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

            <div className="h-screen bg-gray-100 p-4 md:p-6 flex gap-4 md:gap-8">
                {/* Mobile Menu Button */}
                <button
                    onClick={() => setSidebarOpen(true)}
                    className="lg:hidden fixed top-4 left-4 z-40 p-3 bg-white rounded-2xl shadow-lg border border-gray-200"
                >
                    <Menu size={24} className="text-gray-700" />
                </button>

                {/* CARD HISTORIQUE - RESPONSIVE */}
                <div className={`w-full md:w-80 bg-white rounded-3xl shadow-xl border border-gray-200 flex flex-col overflow-hidden fixed lg:static inset-y-0 left-0 z-30 transition-transform duration-300 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
                    {/* Mobile Header */}
                    <div className="lg:hidden flex items-center justify-between p-4 border-b border-gray-200">
                        <h2 className="text-lg font-semibold text-gray-900">Historique des analyses</h2>
                        <button onClick={() => setSidebarOpen(false)} className="p-2 hover:bg-gray-100 rounded-xl">
                            <X size={24} className="text-gray-600" />
                        </button>
                    </div>
                    
                    <div className="p-4 md:p-5 border-b border-gray-200">
                        <button onClick={createNewConversation} className="w-full py-3 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-700 hover:to-cyan-700 text-white font-medium rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-md">
                            <Plus size={18} /> Nouvelle analyse
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {sessions.map(s => (
                            <div key={s.id} onClick={() => loadSession(s.id)}
                                className={`p-4 rounded-2xl border cursor-pointer transition-all group relative ${sessionId === s.id ? "bg-emerald-50 border-emerald-300 shadow-sm" : "bg-gray-50 border-transparent hover:bg-gray-100 hover:border-gray-300"}`}>
                                <button onClick={(e) => confirmDelete(s.id, e)}
                                    className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 p-2 hover:bg-gray-100 rounded-lg transition">
                                    <Trash2 size={15} className="text-gray-500" />
                                </button>
                                <div className="flex items-start gap-3 pr-10">
                                    <TrendingUp className="text-emerald-600 mt-1 flex-shrink-0" size={18} />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-medium text-gray-900 truncate">{s.title}</p>
                                        <p className="text-xs text-gray-500 mt-1 truncate">{s.preview}</p>
                                        <p className="text-xs text-gray-400 mt-1 flex items-center gap-1"><Clock size={11} /> {formatDateShort(s.lastActivity)}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {sessions.length === 0 && <p className="text-center text-gray-400 py-10 text-sm">Aucune analyse</p>}
                    </div>
                </div>

                {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />}

                {/* CARD CHAT - RESPONSIVE */}
                <div className="flex-1 bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden w-full">
                    <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
                        <div className="max-w-3xl mx-auto space-y-4 md:space-y-6 w-full">
                            {messages.map((msg, i) => {
                                const pdfLink = msg.pdfUrl || extractPdfUrlFromContent(msg.content);
                                return (
                                    <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                        <div className={`max-w-full md:max-w-2xl px-4 md:px-6 py-4 rounded-2xl shadow-md ${msg.role === "user" ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white" : "bg-gray-50 border border-gray-200 text-gray-800"}`}>
                                            {msg.content && (
                                                <div className="text-sm md:text-base leading-relaxed whitespace-pre-wrap break-words">
                                                    {(() => {
                                                        const chartInfo = detectChartData(msg.content);
                                                        if (chartInfo && msg.role === 'assistant') {
                                                            const textWithoutChart = msg.content.replace(/```json[\s\S]*?```/gi, '').trim();
                                                            return (
                                                                <>
                                                                    {textWithoutChart && (
                                                                        <ReactMarkdown
                                                                            remarkPlugins={[remarkGfm]}
                                                                            components={{
                                                                                code: CodeBlock as any
                                                                            }}
                                                                        >
                                                                            {textWithoutChart.replace(/\[.*\]\(https?:\/\/[^\s)]+\.pdf[^\s)]*\)/gi, '')}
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
                                                                    code: CodeBlock as any
                                                                }}
                                                            >
                                                                {msg.content.replace(/\[.*\]\(https?:\/\/[^\s)]+\.pdf[^\s)]*\)/gi, '')}
                                                            </ReactMarkdown>
                                                        );
                                                    })()}
                                                </div>
                                            )}

                                            {msg.file && (
                                                <div className="mt-3 flex items-center gap-2 text-white">
                                                    <FileSpreadsheet size={16} className="flex-shrink-0" />
                                                    <span className="font-medium truncate">{msg.file.name}</span>
                                                </div>
                                            )}

                                            {msg.kpis && (
                                                <div className="mt-4 pt-4 border-t border-white/30">
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                                        {Object.entries(msg.kpis).map(([k, v]) => (
                                                            <div key={k} className="bg-white/10 rounded-xl p-3 text-center">
                                                                <p className="text-xs opacity-80 truncate">{k.replace(/_/g, " ")}</p>
                                                                <p className="text-lg font-bold text-white">
                                                                    {typeof v === "number" ? (k.includes("percent") ? `${v.toFixed(1)}%` : v.toLocaleString()) : v}
                                                                </p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {/* Plotly Charts from backend */}
                                            {msg.charts && msg.charts.length > 0 && (
                                                <div className="mt-4 space-y-4">
                                                    {msg.charts.map((chart) => (
                                                        <PlotlyChart
                                                            key={chart.id}
                                                            plotlyJson={chart.plotly_json}
                                                            title={chart.title}
                                                            className="!bg-white/95"
                                                        />
                                                    ))}
                                                </div>
                                            )}

                                            {pdfLink && (
                                                <div className="mt-4 pt-4 border-t border-white/30 text-center">
                                                    <button onClick={() => downloadPDF(pdfLink, msg.kpis)}
                                                        className="inline-flex items-center gap-2 px-4 md:px-5 py-2.5 bg-white text-emerald-600 rounded-xl font-medium hover:bg-gray-100 transition">
                                                        <Download size={18} /> Télécharger le rapport PDF
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {(thinking || uploading) && (
                                <div className="flex justify-start">
                                    <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                                        <div className="flex items-center gap-4">
                                            <div className="flex space-x-2">
                                                {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                                            </div>
                                            <span className="text-gray-600">
                                                {uploading ? "Traitement du fichier..." : "Analyse en cours..."}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                    </div>

                    {/* INPUT - RESPONSIVE */}
                    <div className="border-t border-gray-200 p-4 md:p-6 bg-gray-50/50">
                        <div className="max-w-3xl mx-auto w-full">
                            <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} accept=".xlsx,.xls,.csv" />

                            {file && (
                                <div className="mb-4 p-3 md:p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between shadow-sm">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <FileSpreadsheet className="text-emerald-600 flex-shrink-0" size={18} />
                                        <div className="min-w-0">
                                            <p className="font-medium text-gray-900 truncate text-sm">{file.name}</p>
                                            <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(1)} Mo</p>
                                        </div>
                                    </div>
                                    <button onClick={resetFileInput} className="p-2 hover:bg-red-50 rounded-lg transition flex-shrink-0">
                                        <X className="w-4 h-4 md:w-5 md:h-5 text-red-500" />
                                    </button>
                                </div>
                            )}

                            <div className="bg-white border-2 border-gray-300 rounded-3xl shadow-lg focus-within:border-emerald-500 focus-within:shadow-emerald-200 transition-all flex items-center min-w-0">
                                <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                                    className="mx-3 md:mx-4 p-2 md:p-3 text-gray-600 hover:bg-gray-100 rounded-xl transition flex-shrink-0">
                                    {uploading ? <Loader2 className="animate-spin" size={18} /> : <Paperclip size={18} />}
                                </button>

                                <textarea
                                    ref={textareaRef}
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                            e.preventDefault();
                                            sendMessage();
                                        }
                                    }}
                                    placeholder={sessionId ? "Posez votre question sur vos finances..." : "Commencez par importer un fichier Excel ou CSV"}
                                    className="flex-1 py-3 md:py-5 bg-transparent resize-none focus:outline-none text-gray-900 placeholder-gray-500 min-w-0 text-sm md:text-base"
                                    rows={1}
                                    style={{ minHeight: "44px", maxHeight: "120px" }}
                                />

                                <button onClick={sendMessage} disabled={uploading || thinking || (!input.trim() && !file)}
                                    className={`mx-3 md:mx-4 p-2 md:p-3 rounded-xl transition-all flex-shrink-0 ${input.trim() || file ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white hover:from-emerald-700 hover:to-cyan-700 shadow-lg" : "bg-gray-300 text-gray-500"}`}>
                                    <Send size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* MODALE SUPPRESSION */}
            {deleteCandidate && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full">
                        <div className="flex items-center gap-3 mb-4">
                            <Trash2 className="w-6 h-6 text-red-500" />
                            <h3 className="text-lg font-semibold">Supprimer cette analyse ?</h3>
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