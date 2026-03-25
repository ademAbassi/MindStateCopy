import React, { useEffect, useRef, useState, useMemo, Children } from "react";
import {
    AlertCircle,
    CheckCircle,
    ChevronDown,
    ChevronRight,
    Download,
    ExternalLink,
    History,
    Loader2,
    Plus,
    Search,
    Send,
    Trash2,
    X,
    BarChart3,
    LayoutGrid,
    TrendingUp,
    FileText,
    Paperclip,
    DollarSign,
    PieChart
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { financeAgentService } from "../../../api/finance";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    Pie,
    PieChart as RePieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import "./FinanceAgentInterface.css";

// Chart colors
const CHART_COLORS = ['#059669', '#10B981', '#34D399', '#6EE7B7', '#A7F3D0', '#D1FAE5'];

interface Message {
    role: "user" | "assistant";
    content?: string;
    fullContent?: string;
    file?: File;
    fileInfo?: {
        name: string;
        size: number;
        rowCount?: number;
        colCount?: number;
        type: 'csv' | 'excel' | 'pdf';
    };
    timestamp?: Date;
    charts?: any[];
    sources?: string[];
    kpis?: Record<string, any>;
    pdfUrl?: string;
    id?: number;
    downloadUrl?: string;
    filename?: string;
    isFileMessage?: boolean;
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

interface RagDocument {
    filename: string;
    size_kb: number;
    indexed_at?: string;
}

interface T {
    history: string;
    search: string;
    newAnalysis: string;
    noItems: string;
    noItemsSub: string;
    deleteAll: string;
    loading: string;
    today: string;
    yesterday: string;
    thisWeek: string;
    lastWeek: string;
    thisMonth: string;
    lastMonth: string;
    older: string;
    title: string;
    status: string;
    welcomeMessage: string;
    loadedSession: string;
    notFound: string;
    placeholder: string;
    allDeleted: string;
    deleteError: string;
    deleteConfirm: string;
    noTitle: string;
    serviceError: string;
    thinking: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    knowledgeBase: string;
    ragActive: string;
    uploadError: string;
    uploadSuccess: string;
    deleteSuccess: string;
    errorLoading: string;
    errorDeleting: string;
    pdfUploadError: string;
    pdfUploadSuccess: string;
    copy: string;
    copied: string;
    download: string;
    downloaded: string;
    downloadReportLabel: string;
    analysisNotFound: string;
    analyzeFile: string;
    fileUploaded: string;
    analysisComplete: string;
    formatAccepted: string;
    pdfFormatAccepted: string;
    kb: string;
    mb: string;
    quickOneLabel: string;
    quickOnePrompt: string;
    quickTwoLabel: string;
    quickTwoPrompt: string;
    quickThreeLabel: string;
    quickThreePrompt: string;
    quickFourLabel: string;
    quickFourPrompt: string;
}

const dict: Record<string, T> = {
    Français: {
        history: "Historique",
        search: "Rechercher une analyse...",
        newAnalysis: "Nouvelle analyse",
        noItems: "Aucune analyse trouvée !",
        noItemsSub: "Démarrez votre première analyse<br />dans le panneau de droite.",
        deleteAll: "Supprimer toutes les analyses",
        loading: "Chargement...",
        today: "Aujourd'hui",
        yesterday: "Hier",
        thisWeek: "Cette semaine",
        lastWeek: "Semaine dernière",
        thisMonth: "Ce mois-ci",
        lastMonth: "Mois dernier",
        older: "Plus ancien",
        title: "Agent Financier",
        status: "Intelligence Pro",
        welcomeMessage: "Bonjour ! Je suis votre Agent Financier, spécialisé dans l'analyse de données et la visualisation interactive.",
        loadedSession: "**Session chargée**\n\nVous pouvez continuer votre analyse.",
        notFound: "Analyse introuvable.\n\nDémarrons une nouvelle analyse.",
        placeholder: "Posez votre question financière ici...",
        allDeleted: "Toutes les analyses ont été supprimées",
        deleteError: "Erreur lors de la suppression",
        deleteConfirm: "Voulez-vous vraiment supprimer cette analyse ?",
        noTitle: "Analyse sans titre",
        serviceError: "Service temporairement indisponible. Veuillez réessayer.",
        thinking: "Analyse en cours...",
        welcomeTitle: "Bienvenue dans votre Espace d'Intelligence Financière",
        welcomeSubtitle: "Comment puis-je vous aider aujourd'hui ?",
        knowledgeBase: "Base de Connaissance",
        ragActive: "Intelligence Pro",
        uploadError: "Seuls les fichiers Excel/CSV sont acceptés",
        uploadSuccess: "uploadé avec succès",
        deleteSuccess: "supprimé",
        errorLoading: "Impossible de charger les analyses",
        errorDeleting: "Erreur lors de la suppression",
        pdfUploadError: "Échec de l'indexation du PDF",
        pdfUploadSuccess: "indexé avec succès",
        copy: "Copier",
        copied: "Copié !",
        download: "Télécharger",
        downloaded: "Téléchargé",
        downloadReportLabel: "Télécharger le rapport PDF",
        analysisNotFound: "Analyse introuvable.",
        analyzeFile: "Analyse ce fichier",
        fileUploaded: "Fichier uploadé",
        analysisComplete: "Analyse complétée avec succès.",
        formatAccepted: "Excel/CSV: .xlsx, .xls, .csv",
        pdfFormatAccepted: "Base de Connaissance: .pdf",
        kb: "Ko",
        mb: "Mo",
        quickOneLabel: "Analyse des risques",
        quickOnePrompt: "Réalise une analyse complète des risques financiers de mon entreprise.",
        quickTwoLabel: "Ratios financiers",
        quickTwoPrompt: "Calcule et analyse les principaux ratios financiers (rentabilité, liquidité, solvabilité).",
        quickThreeLabel: "Prévisions",
        quickThreePrompt: "Génère des prévisions financières basées sur les tendances actuelles.",
        quickFourLabel: "Audit financier",
        quickFourPrompt: "Effectue un audit financier rapide et identifie les points d'amélioration."
    },
    English: {
        history: "History",
        search: "Search an analysis...",
        newAnalysis: "New analysis",
        noItems: "No analysis found!",
        noItemsSub: "Start your first analysis<br />in the right panel.",
        deleteAll: "Delete all analyses",
        loading: "Loading...",
        today: "Today",
        yesterday: "Yesterday",
        thisWeek: "This week",
        lastWeek: "Last week",
        thisMonth: "This month",
        lastMonth: "Last month",
        older: "Older",
        title: "Financial Agent",
        status: "Pro Intelligence",
        welcomeMessage: "Hello! I'm your Financial Agent, specialized in data analysis and interactive visualization.",
        loadedSession: "**Session loaded**\n\nYou can continue your analysis.",
        notFound: "Analysis not found.\n\nLet's start a new analysis.",
        placeholder: "Ask your financial question here...",
        allDeleted: "All analyses have been deleted",
        deleteError: "Deletion error",
        deleteConfirm: "Do you really want to delete this analysis?",
        noTitle: "Untitled analysis",
        serviceError: "Service temporarily unavailable. Please try again.",
        thinking: "Analyzing...",
        welcomeTitle: "Welcome to your Financial Intelligence Space",
        welcomeSubtitle: "How can I help you today?",
        knowledgeBase: "Knowledge Base",
        ragActive: "Pro Intelligence",
        uploadError: "Only Excel/CSV files are accepted",
        uploadSuccess: "uploaded successfully",
        deleteSuccess: "deleted",
        errorLoading: "Unable to load analysis",
        errorDeleting: "Error while deleting",
        pdfUploadError: "PDF indexing failed",
        pdfUploadSuccess: "indexed successfully",
        copy: "Copy",
        copied: "Copied!",
        download: "Download",
        downloaded: "Downloaded",
        downloadReportLabel: "Download PDF report",
        analysisNotFound: "Analysis not found.",
        analyzeFile: "Analyze this file",
        fileUploaded: "File uploaded",
        analysisComplete: "Analysis completed successfully.",
        formatAccepted: "Excel/CSV: .xlsx, .xls, .csv",
        pdfFormatAccepted: "Knowledge Base: .pdf",
        kb: "KB",
        mb: "MB",
        quickOneLabel: "Risk analysis",
        quickOnePrompt: "Perform a comprehensive financial risk analysis of my company.",
        quickTwoLabel: "Financial ratios",
        quickTwoPrompt: "Calculate and analyze key financial ratios (profitability, liquidity, solvency).",
        quickThreeLabel: "Forecasts",
        quickThreePrompt: "Generate financial forecasts based on current trends.",
        quickFourLabel: "Financial audit",
        quickFourPrompt: "Perform a quick financial audit and identify areas for improvement."
    }
};

const langKey = (raw: string | null) => {
    if (raw && dict[raw]) return raw;
    if (raw === "Français" || raw === "Francais") return "Français";
    return "Français";
};

// Avatar pour l'agent financier
const FinanceAgentAvatar = ({ large = false }: { large?: boolean }) => (
    <div className={`fa-agent-avatar ${large ? "fa-avatar-large" : ""}`}>
        <svg
            width={large ? 32 : 24}
            height={large ? 32 : 24}
            viewBox="0 0 38 38"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="fa-avatar-svg"
        >
            <g clipPath="url(#clip0_finance)">
                <path d="M14.25 19V12.6667" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M23.75 19V15.8333" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M19 19V17.4167" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4.75 6.33334H33.25" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6.33337 6.33334V22.1667C6.33337 23.0065 6.667 23.812 7.26087 24.4058C7.85473 24.9997 8.66019 25.3333 9.50004 25.3333H28.5C29.3399 25.3333 30.1453 24.9997 30.7392 24.4058C31.3331 23.812 31.6667 23.0065 31.6667 22.1667V6.33334" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M19 25.3333V31.6667" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M14.25 31.6667H23.75" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <defs>
                <clipPath id="clip0_finance">
                    <rect width="38" height="38" fill="white" />
                </clipPath>
            </defs>
        </svg>
    </div>
);

// Avatar utilisateur
const UserAvatar = ({ profileImage, initials }: { profileImage?: string | null; initials: string }) => (
    <div className=" fa-avatar-user">
        {profileImage ? (
            <img src={profileImage} alt="Profile" className="fa-avatar-image" />
        ) : (
            <div className="fa-avatar-initials fa-avatar-initials-user">{initials}</div>
        )}
    </div>
);

// ===== COMPOSANTS DE FICHIER EXACTEMENT COMME INSIGHT =====

// Carte de fichier uploadé (exactement comme Insight)
const UploadedFileCard: React.FC<{
    filename: string;
    fileSize: number;
    rowCount?: number;
    colCount?: number;
}> = ({ filename, fileSize, rowCount, colCount }) => {
    const formatSize = (bytes: number) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <div className="fa-file-row">
            <div className="fa-file-card">
                <div className="fa-file-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                            d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-6Z"
                            stroke="currentColor"
                            strokeWidth="2"
                        />
                        <path d="M14 2v6h6" stroke="currentColor" strokeWidth="2" />
                    </svg>
                </div>
                <div className="fa-file-meta">
                    <div className="fa-file-name" title={filename}>
                        {filename.length > 40 ? filename.substring(0, 40) + '...' : filename}
                    </div>
                    <div className="fa-file-details">
                        <span className="fa-file-size">{formatSize(fileSize)}</span>
                        {rowCount && colCount && (
                            <span className="fa-file-dimensions"> • {rowCount} lignes • {colCount} colonnes</span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Carte de rapport PDF (exactement comme Insight)
const ReportFileCard: React.FC<{
    filename: string;
    href: string;
    onView: () => void;
    onDownload: () => void;
}> = ({ filename, href, onView, onDownload }) => {
    return (
        <div className="fa-report-row">
            <div className="fa-report-card">
                <div className="fa-report-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-6Z" stroke="currentColor" strokeWidth="2" />
                        <path d="M14 2v6h6" stroke="currentColor" strokeWidth="2" />
                    </svg>
                </div>
                <div className="fa-report-meta">
                    <div className="fa-report-name" title={filename}>{filename}</div>
                </div>
            </div>
            <div className="fa-report-actions">
                <button type="button" className="fa-report-actionbtn" onClick={onView} title="Voir">
                    <ExternalLink size={16} />
                </button>
                <button type="button" className="fa-report-actionbtn" onClick={onDownload} title="Télécharger">
                    <Download size={16} />
                </button>
            </div>
        </div>
    );
};

// ===== FIN COMPOSANTS DE FICHIER =====

// Code Block avec copie
const CodeBlock: React.FC<{
    children: any;
    className?: string;
    copyLabel: string;
    copiedLabel: string;
}> = ({ children, className, copyLabel, copiedLabel }) => {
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
        <div className="fa-codeblock-relative fa-codeblock-group">
            <button
                className="fa-codeblock-copybtn"
                onClick={handleCopy}
                title={copied ? copiedLabel : copyLabel}
            >
                {copied ? <CheckCircle className="fa-codeblock-check" size={14} /> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>}
            </button>
            <pre className="fa-codeblock-pre">
                <code className={className}>{children}</code>
            </pre>
        </div>
    );
};

// Chart Renderer
const ChartRenderer: React.FC<{ type: string; data: any[] }> = ({ type, data }) => {
    if (!data || data.length === 0) return null;
    const keys = Object.keys(data[0]);
    const nameKey = keys[0];
    const valueKeys = keys.slice(1);

    return (
        <div className="fa-chart-container">
            <ResponsiveContainer width="100%" height="100%">
                {type === 'pie' ? (
                    <RePieChart>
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
                    </RePieChart>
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

// Fonctions utilitaires
const parseMarkers = (content: string): {
    cleanContent: string;
    charts?: any[];
    sources?: string[]
} => {
    let cleanContent = content;
    let charts: any[] | undefined;
    let sources: string[] | undefined;

    if (cleanContent.includes("[FINANCE_CHARTS:")) {
        const parts = cleanContent.split("[FINANCE_CHARTS:");
        const textPart = parts[0];
        const markerPart = parts[1];

        if (markerPart.includes("]")) {
            const lastIndex = markerPart.lastIndexOf("]");
            const jsonStr = markerPart.substring(0, lastIndex).trim();
            try {
                charts = JSON.parse(jsonStr);
                cleanContent = textPart.trim();
                const remaining = markerPart.substring(lastIndex + 1).trim();
                if (remaining) cleanContent += "\n\n" + remaining;
            } catch (e) {
                cleanContent = textPart.trim();
            }
        } else {
            cleanContent = textPart.trim();
        }
    }

    if (cleanContent.includes("[FINANCE_SOURCES:")) {
        const parts = cleanContent.split("[FINANCE_SOURCES:");
        const textPart = parts[0];
        const markerPart = parts[1];

        if (markerPart.includes("]")) {
            const lastIndex = markerPart.lastIndexOf("]");
            const jsonStr = markerPart.substring(0, lastIndex).trim();
            try {
                const parsedSources = JSON.parse(jsonStr);
                sources = parsedSources.map((s: any) => s.filename);
                cleanContent = textPart.trim();
                const remaining = markerPart.substring(lastIndex + 1).trim();
                if (remaining) cleanContent += "\n\n" + remaining;
            } catch (e) {
                cleanContent = textPart.trim();
            }
        } else {
            cleanContent = textPart.trim();
        }
    }

    return { cleanContent, charts, sources };
};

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

const groupByDate = (sessions: SessionInfo[], t: T) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const y = new Date(today);
    y.setDate(y.getDate() - 1);

    const ws = new Date(today);
    ws.setDate(today.getDate() - today.getDay());

    const lws = new Date(ws);
    lws.setDate(ws.getDate() - 7);

    const ms = new Date(now.getFullYear(), now.getMonth(), 1);
    const lms = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const groups: Record<string, SessionInfo[]> = {
        [t.today]: [],
        [t.yesterday]: [],
        [t.thisWeek]: [],
        [t.lastWeek]: [],
        [t.thisMonth]: [],
        [t.lastMonth]: [],
        [t.older]: [],
    };

    sessions.forEach((s) => {
        const d = new Date(s.lastActivity);
        const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        if (dd.getTime() === today.getTime()) groups[t.today].push(s);
        else if (dd.getTime() === y.getTime()) groups[t.yesterday].push(s);
        else if (d >= ws && d < today) groups[t.thisWeek].push(s);
        else if (d >= lws && d < ws) groups[t.lastWeek].push(s);
        else if (d >= ms && d < ws) groups[t.thisMonth].push(s);
        else if (d >= lms && d < ms) groups[t.lastMonth].push(s);
        else groups[t.older].push(s);
    });

    return Object.entries(groups).filter(([_, list]) => list.length > 0);
};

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
            className={`fa-entry ${isActive ? 'fa-entry-active' : ''}`}
            onClick={onSelect}
        >
            <div className="fa-entry-content">
                {isActive && <div className="fa-entry-indicator" />}
                <div className="fa-entry-title-text">{session.title || noTitleText}</div>
            </div>

            <button
                type="button"
                className="fa-entry-menu-btn"
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(e);
                }}
            >
                <div className="fa-menu-dot" />
                <div className="fa-menu-dot" />
                <div className="fa-menu-dot" />
            </button>
        </div>
    );
};

// Knowledge Doc Item Component
const KnowledgeDocItem: React.FC<{
    doc: any;
    onDelete: (e: React.MouseEvent) => void;
}> = ({ doc, onDelete }) => {
    return (
        <div className="fa-doc-entry">
            <div className="fa-doc-info">
                <FileText size={18} className="fa-doc-icon" />
                <div className="fa-doc-details">
                    <span className="fa-doc-name">{doc.filename}</span>
                    <span className="fa-doc-size">{(doc.size_kb).toFixed(1)} KB</span>
                </div>
            </div>

            <button
                type="button"
                className="fa-doc-trash"
                onClick={onDelete}
            >
                <Trash2 size={16} color="#D02B23" />
            </button>
        </div>
    );
};

// Icône trois points pour historique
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

// Icône X SVG
const XIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <g clipPath="url(#clip0_1920_8992)">
            <path d="M12 2C17.523 2 22 6.477 22 12C22 17.523 17.523 22 12 22C6.477 22 2 17.523 2 12C2 6.477 6.477 2 12 2ZM15.6 7.2C15.4949 7.12121 15.3754 7.06388 15.2482 7.03129C15.121 6.99869 14.9886 6.99148 14.8586 7.01005C14.7286 7.02862 14.6035 7.07262 14.4905 7.13953C14.3775 7.20643 14.2788 7.29494 14.2 7.4L12 10.333L9.8 7.4C9.72121 7.29494 9.62249 7.20643 9.50949 7.13953C9.39649 7.07262 9.27142 7.02862 9.14142 7.01005C9.01142 6.99148 8.87903 6.99869 8.75182 7.03129C8.62461 7.06388 8.50506 7.12121 8.4 7.2C8.29494 7.27879 8.20643 7.37751 8.13953 7.49051C8.07262 7.60351 8.02862 7.72858 8.01005 7.85858C7.99148 7.98858 7.99869 8.12097 8.03129 8.24818C8.06388 8.37539 8.12121 8.49494 8.2 8.6L10.75 12L8.2 15.4C8.04087 15.6122 7.97254 15.8789 8.01005 16.1414C8.04756 16.404 8.18783 16.6409 8.4 16.8C8.61217 16.9591 8.87887 17.0275 9.14142 16.99C9.40397 16.9524 9.64087 16.8122 9.8 16.6L12 13.667L14.2 16.6C14.3591 16.8122 14.596 16.9524 14.8586 16.99C15.1211 17.0275 15.3878 16.9591 15.6 16.8C15.8122 16.6409 15.9524 16.404 15.9899 16.1414C16.0275 15.8789 15.9591 15.6122 15.8 15.4L13.25 12L15.8 8.6C15.8788 8.49494 15.9361 8.37539 15.9687 8.24818C16.0013 8.12097 16.0085 7.98858 15.9899 7.85858C15.9714 7.72858 15.9274 7.60351 15.8605 7.49051C15.7936 7.37751 15.7051 7.27879 15.6 7.2Z" fill="#262626" />
        </g>
        <defs>
            <clipPath id="clip0_1920_8992">
                <rect width="24" height="24" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

// Cartes d'actions rapides
const QuickActionCards = ({
                              onActionClick,
                              riskLabel,
                              riskPrompt,
                              auditLabel,
                              auditPrompt
                          }: {
    onActionClick: (action: string) => void;
    riskLabel: string;
    riskPrompt: string;
    auditLabel: string;
    auditPrompt: string;
}) => (
    <div className="fa-quick-actions-grid">
        <button
            onClick={() => onActionClick(riskPrompt)}
            className="fa-quick-action-card"
        >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M14 2V8H20" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 13H8" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 17H8" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10 9H9H8" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="fa-quick-action-label">{riskLabel}</span>
        </button>

        <button
            onClick={() => onActionClick(auditPrompt)}
            className="fa-quick-action-card"
        >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M22 11.08V12C21.9988 14.1564 21.3005 16.2547 20.0093 17.9818C18.7182 19.709 16.9033 20.9725 14.8354 21.5839C12.7674 22.1953 10.5573 22.1219 8.53447 21.3746C6.51168 20.6273 4.78465 19.2461 3.61096 17.4371C2.43727 15.628 1.87979 13.4881 2.02168 11.3363C2.16356 9.18455 2.99721 7.13631 4.39828 5.49706C5.79935 3.85781 7.69279 2.71537 9.79619 2.24013C11.8996 1.7649 14.1003 1.98232 16.07 2.85999" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M22 4L12 14.01L9 11.01" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="fa-quick-action-label">{auditLabel}</span>
        </button>
    </div>
);

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const translations = {
    Français: {
        loading: "Chargement...",
        history: "Historique",
        knowledgeBase: "Base de Connaissance",
        searchPlaceholder: "Rechercher une analyse...",
        newConversation: "Nouvelle analyse",
        today: "Aujourd'hui",
        yesterday: "Hier",
        thisWeek: "Cette semaine",
        lastWeek: "Semaine dernière",
        thisMonth: "Ce mois-ci",
        lastMonth: "Mois dernier",
        older: "Plus ancien",
        noConversations: "Aucune analyse trouvée !",
        noDocuments: "Aucun document trouvé !",
        startConversation: "Démarrez votre première analyse<br />dans le panneau de droite.",
        deleteAllConversations: "Supprimer toutes les analyses",
        welcomeMessage: "Bonjour ! Je suis votre Agent Financier, spécialisé dans l'analyse de données et la visualisation interactive.",
        placeholder: "Posez votre question financière ici...",
        agentTitle: "Agent Financier",
        thinking: "Analyse en cours...",
        thinkingSteps: [
            "Analyse de votre demande...",
            "Recherche de contexte...",
            "Vérification des données...",
            "Consultation de la base RAG...",
            "Génération de la réponse..."
        ],
        processing: "Traitement du fichier...",
        download: "Télécharger",
        downloaded: "Téléchargé",
        deleteConversation: "Voulez-vous vraiment supprimer cette analyse ?",
        noTitle: "Analyse sans titre",
        error: "Erreur",
        serviceUnavailable: "Service temporairement indisponible. Veuillez réessayer.",
        downloadError: "Échec du téléchargement",
        uploadError: "Seuls les fichiers Excel/CSV sont acceptés",
        uploadSuccess: "uploadé avec succès",
        deleteSuccess: "supprimé",
        errorLoading: "Impossible de charger les analyses",
        errorDeleting: "Erreur lors de la suppression",
        ragActive: "Intelligence Pro",
        copy: "Copier",
        copied: "Copié !",
        quickActionRiskLabel: "Détection des risques",
        quickActionRiskPrompt: "Analyser un état financier",
        quickActionAuditLabel: "Audit des ratios",
        quickActionAuditPrompt: "Audit financier",
        welcomeTitle: "Bienvenue dans votre Espace d'Intelligence Financière !",
        welcomeSubtitle: "Comment puis-je vous aider aujourd'hui ?",
        profileAlt: "Profil",
        attachFileTitle: "Attacher un fichier Excel/CSV",
        attachPdfTitle: "Alimenter la Base de Connaissance (PDF)",
        sendMessageTitle: "Envoyer le message",
        removeFileTitle: "Supprimer le fichier",
        formatAccepted: "Excel/CSV: .xlsx, .xls, .csv",
        pdfFormatAccepted: "Base de Connaissance: .pdf",
        pdfUploadSuccess: "indexé avec succès dans la base de connaissance",
        pdfUploadError: "Échec de l'indexation du PDF",
        analysisNotFound: "Analyse introuvable.",
        analyzeFile: "Analyse ce fichier",
        fileUploaded: "Fichier uploadé",
        analysisComplete: "Analyse complétée avec succès.",
        reportFilename: (date: string) => `Rapport_Finance_${date}.pdf`,
        reportFilenameDetailed: (date: string) => `Rapport_Finance_Intelligence_${date}.pdf`,
        downloadReportLabel: "Télécharger le rapport PDF",
        reportHeaderLabel: "Finance Intelligence Pro",
        chartMetricsLabel: "Métriques financières",
        kb: "Ko",
        mb: "Mo"
    },
    English: {
        loading: "Loading...",
        history: "History",
        knowledgeBase: "Knowledge Base",
        searchPlaceholder: "Search an analysis...",
        newConversation: "New analysis",
        today: "Today",
        yesterday: "Yesterday",
        thisWeek: "This week",
        lastWeek: "Last week",
        thisMonth: "This month",
        lastMonth: "Last month",
        older: "Older",
        noConversations: "No analysis found!",
        noDocuments: "No documents found !",
        startConversation: "Start your first analysis<br />in the right panel.",
        deleteAllConversations: "Delete all analyses",
        welcomeMessage: "Hello! I'm your Financial Agent, specialized in data analysis and interactive visualization.",
        placeholder: "Ask your financial question here...",
        agentTitle: "Financial Agent",
        thinking: "Analyzing...",
        thinkingSteps: [
            "Analyzing your request...",
            "Checking context...",
            "Verifying data...",
            "Consulting RAG database...",
            "Finalizing response..."
        ],
        processing: "File processing...",
        download: "Download",
        downloaded: "Downloaded",
        deleteConversation: "Do you really want to delete this analysis?",
        noTitle: "Untitled analysis",
        error: "Error",
        serviceUnavailable: "Service temporarily unavailable. Please try again.",
        downloadError: "Download failed",
        uploadError: "Only Excel/CSV files are accepted",
        uploadSuccess: "uploaded successfully",
        deleteSuccess: "deleted",
        errorLoading: "Unable to load analysis",
        errorDeleting: "Error while deleting",
        ragActive: "Pro Intelligence",
        copy: "Copy",
        copied: "Copied!",
        quickActionRiskLabel: "Risk detection",
        quickActionRiskPrompt: "Analyze a financial statement",
        quickActionAuditLabel: "Ratio audit",
        quickActionAuditPrompt: "Financial audit",
        welcomeTitle: "Welcome to your Financial Intelligence Space!",
        welcomeSubtitle: "How can I help you today?",
        profileAlt: "Profile",
        attachFileTitle: "Attach Excel/CSV file",
        attachPdfTitle: "Feed Knowledge Base (PDF)",
        sendMessageTitle: "Send message",
        removeFileTitle: "Remove file",
        formatAccepted: "Excel/CSV: .xlsx, .xls, .csv",
        pdfFormatAccepted: "Knowledge Base: .pdf",
        pdfUploadSuccess: "successfully indexed in knowledge base",
        pdfUploadError: "PDF indexing failed",
        analysisNotFound: "Analysis not found.",
        analyzeFile: "Analyze this file",
        fileUploaded: "File uploaded",
        analysisComplete: "Analysis completed successfully.",
        reportFilename: (date: string) => `Finance_Report_${date}.pdf`,
        reportFilenameDetailed: (date: string) => `Finance_Intelligence_Report_${date}.pdf`,
        downloadReportLabel: "Download PDF report",
        reportHeaderLabel: "Finance Intelligence Pro",
        chartMetricsLabel: "Financial metrics",
        kb: "KB",
        mb: "MB"
    }
};

const FinanceAgentInterface: React.FC = () => {
    const { userId, isAuthenticated } = useKeycloakUser();

    const [lang, setLang] = useState(() => langKey(localStorage.getItem("selectedLanguage")));
    const t = dict[lang] || dict.Français;

    const [messages, setMessages] = useState<Message[]>([
        { role: "assistant", content: t.welcomeMessage, timestamp: new Date() },
    ]);
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [pdfFile, setPdfFile] = useState<File | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadingPdf, setUploadingPdf] = useState(false);
    const [streaming, setStreaming] = useState(false);
    const [thinking, setThinking] = useState(false);

    const [showWelcome, setShowWelcome] = useState(true);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [showHistorySidebar, setShowHistorySidebar] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set([t.today]));
    const [showHistoryMenu, setShowHistoryMenu] = useState(false);

    const [activeSidebarTab, setActiveSidebarTab] = useState<'history' | 'knowledge'>('history');
    const [ragDocs, setRagDocs] = useState<RagDocument[]>([]);
    const [isLoadingRag, setIsLoadingRag] = useState(false);

    const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);
    const [userProfile, setUserProfile] = useState<{ firstName?: string; lastName?: string }>({});
    const [profileImage, setProfileImage] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const pdfInputRef = useRef<HTMLInputElement>(null);

    const quickActions = useMemo(() => [
        { label: t.quickOneLabel, prompt: t.quickOnePrompt, icon: TrendingUp },
        { label: t.quickTwoLabel, prompt: t.quickTwoPrompt, icon: BarChart3 },
        { label: t.quickThreeLabel, prompt: t.quickThreePrompt, icon: DollarSign },
        { label: t.quickFourLabel, prompt: t.quickFourPrompt, icon: PieChart },
    ], [t]);

    const initials = () =>
        ((userProfile.firstName?.[0] || "") + (userProfile.lastName?.[0] || "")).toUpperCase() || "U";

    const notify = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
    };

    const loadSessions = async () => {
        try {
            const sessionList = await financeAgentService.getSessions();
            setSessions(sessionList);
        } catch (error) {
            console.log("Erreur chargement sessions:", error);
        }
    };

    const loadRagDocs = async () => {
        setIsLoadingRag(true);
        try {
            const docs = await financeAgentService.listRagDocuments();
            setRagDocs(docs);
        } catch (error) {
            console.error("Error loading RAG docs:", error);
        } finally {
            setIsLoadingRag(false);
        }
    };

    const createNewSession = async () => {
        setSessionId(null);
        setShowWelcome(true);
        setShowHistorySidebar(false);
        setMessages([{ role: "assistant", content: t.welcomeMessage, timestamp: new Date() }]);
        await loadSessions();
    };

    const loadSession = async (sessionIdToLoad: string) => {
        if (sessionIdToLoad === "new") {
            await createNewSession();
            return;
        }

        setLoadingHistory(true);
        setShowHistorySidebar(false);
        setShowWelcome(false);

        try {
            const history = await financeAgentService.getHistory(sessionIdToLoad);
            const formattedMessages: Message[] = history.messages.map((msg: any) => {
                // Vérifier si c'est un message de fichier
                if (msg.file_info) {
                    return {
                        role: msg.role as "user" | "assistant",
                        content: msg.content,
                        timestamp: new Date(),
                        isFileMessage: true,
                        fileInfo: msg.file_info
                    };
                }

                // Message normal
                const { cleanContent, charts, sources } = parseMarkers(msg.content || "");
                return {
                    role: msg.role as "user" | "assistant",
                    content: cleanContent,
                    fullContent: msg.content,
                    kpis: msg.kpis,
                    pdfUrl: msg.pdf_url,
                    timestamp: new Date(),
                    charts: charts,
                    sources: sources,
                    downloadUrl: msg.download_url,
                    filename: msg.filename
                };
            });

            if (history.charts && history.charts.length > 0 && formattedMessages.length > 0) {
                for (let i = formattedMessages.length - 1; i >= 0; i--) {
                    if (formattedMessages[i].role === 'assistant') {
                        if (!formattedMessages[i].charts || formattedMessages[i].charts?.length === 0) {
                            formattedMessages[i].charts = history.charts;
                        }
                        break;
                    }
                }
            }

            setMessages(formattedMessages.length > 0 ? formattedMessages : [{
                role: "assistant",
                content: t.welcomeMessage,
                timestamp: new Date()
            }]);
            setSessionId(sessionIdToLoad);
        } catch {
            setMessages([{ role: "assistant", content: t.analysisNotFound, timestamp: new Date() }]);
            setSessionId(null);
        } finally {
            setLoadingHistory(false);
        }
    };

    const deleteSession = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(t.deleteConfirm)) return;

        try {
            const updated = sessions.filter(s => s.id !== id);
            setSessions(updated);
            if (sessionId === id) await createNewSession();
            notify("success", t.deleteSuccess);
        } catch (error) {
            notify("error", t.deleteError);
        }
    };

    const deleteAll = async () => {
        try {
            setSessions([]);
            if (sessionId) await createNewSession();
            setShowHistoryMenu(false);
            notify("success", t.allDeleted);
        } catch (error) {
            notify("error", t.deleteError);
        }
    };

    const handleStreamChunk = (chunk: string, assistantMsgId: number) => {
        setMessages(prev => {
            const next = [...prev];
            const msgIndex = next.findIndex(m => m.id === assistantMsgId);
            if (msgIndex === -1) return next;

            const msg = { ...next[msgIndex] };
            let currentFullContent = msg.fullContent || "";
            let newFullContent = currentFullContent + chunk;
            msg.fullContent = newFullContent;

            const { cleanContent, charts, sources } = parseMarkers(newFullContent);
            msg.content = cleanContent;
            if (charts) msg.charts = charts;
            if (sources) msg.sources = sources;

            next[msgIndex] = msg;
            return next;
        });
    };

    const sendMessage = async () => {
        if ((!input.trim() && !file) || uploading || thinking || streaming) return;

        setShowWelcome(false);

        if (file) {
            // Pour un fichier seul, on appelle handleFileUpload sans paramètre
            handleFileUpload();
            return;
        }

        const userMsg = input.trim();
        setMessages(prev => [...prev, {
            role: "user",
            content: userMsg,
            timestamp: new Date(),
        }]);
        setInput("");

        const assistantMsgId = Date.now();
        const placeholderMsg: Message = {
            role: "assistant",
            content: "",
            timestamp: new Date(),
            id: assistantMsgId
        };
        setMessages(prev => [...prev, placeholderMsg]);
        setStreaming(true);
        setThinking(true);

        try {
            if (!sessionId) {
                const response = await financeAgentService.startSession(
                    userMsg,
                    undefined,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
                setSessionId(response.conversation_id);
                await loadSessions();
            } else {
                await financeAgentService.sendMessage(
                    userMsg,
                    sessionId,
                    undefined,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
            }

            setMessages(prev => {
                const next = [...prev];
                const idx = next.findIndex(m => m.id === assistantMsgId);
                if (idx !== -1) {
                    delete next[idx].id;
                }
                return next;
            });

        } catch (error: any) {
            const errorMsg = error.message || t.serviceError;
            setMessages(prev => {
                const filtered = prev.filter(m => m.id !== assistantMsgId);
                return [...filtered, {
                    role: "assistant",
                    content: `❌ Erreur\n\n${errorMsg}`,
                    timestamp: new Date(),
                }];
            });
        } finally {
            setStreaming(false);
            setThinking(false);
        }
    };

    const handleFileUpload = async (userMessage?: string) => {
        if (!file || uploading || streaming) return;

        const fileToUpload = file;
        // On garde t.analyzeFile pour l'API uniquement
        const apiMessage = t.analyzeFile;

        setUploading(true);
        setFile(null);
        setInput("");

        // Créer un message utilisateur avec les infos du fichier - SANS contenu texte
        const userMsg: Message = {
            role: "user",
            timestamp: new Date(),
            isFileMessage: true,
            fileInfo: {
                name: fileToUpload.name,
                size: fileToUpload.size,
                type: fileToUpload.name.endsWith('.csv') ? 'csv' : 'excel',
                rowCount: 1051, // Ces valeurs viendraient de l'API
                colCount: 31
            }
        };
        // NE PAS AJOUTER de contenu texte

        setMessages(prev => [...prev, userMsg]);

        const assistantMsgId = Date.now();
        const placeholderMsg: Message = {
            role: "assistant",
            content: "",
            timestamp: new Date(),
            id: assistantMsgId
        };
        setMessages(prev => [...prev, placeholderMsg]);
        setStreaming(true);
        setThinking(true);

        try {
            let response;
            if (sessionId) {
                response = await financeAgentService.sendMessage(
                    apiMessage, // On envoie t.analyzeFile à l'API
                    sessionId,
                    fileToUpload,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
            } else {
                response = await financeAgentService.startSession(
                    apiMessage, // On envoie t.analyzeFile à l'API
                    fileToUpload,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
                setSessionId(response.conversation_id);
                await loadSessions();
            }

            setMessages(prev => {
                const next = [...prev];
                const idx = next.findIndex(m => m.id === assistantMsgId);
                if (idx !== -1) {
                    delete next[idx].id;
                }
                return next;
            });

            notify("success", `${fileToUpload.name} ${t.uploadSuccess}`);

        } catch (error: any) {
            const errorMsg = error.message || t.uploadError;
            setMessages(prev => {
                const filtered = prev.filter(m => m.id !== assistantMsgId);
                return [...filtered, {
                    role: "assistant",
                    content: `❌ Erreur\n\n${errorMsg}`,
                    timestamp: new Date(),
                }];
            });
            notify("error", errorMsg);
        } finally {
            setUploading(false);
            setStreaming(false);
            setThinking(false);
        }
    };

    const handlePdfUpload = async (pdfToUpload: File) => {
        if (uploadingPdf) return;
        setUploadingPdf(true);

        try {
            const result = await financeAgentService.uploadRagDocument(pdfToUpload);
            notify("success", `${pdfToUpload.name} — ${result.chunks_created} chunks ${t.pdfUploadSuccess}`);
            await loadRagDocs();
        } catch (error: any) {
            const errorMsg = error.message || t.pdfUploadError;
            notify("error", `❌ ${errorMsg}`);
        } finally {
            setUploadingPdf(false);
            if (pdfInputRef.current) pdfInputRef.current.value = "";
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            const selectedFile = e.target.files[0];
            const allowed = [
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "application/vnd.ms-excel",
                "text/csv",
                "application/csv"
            ];

            if (!allowed.includes(selectedFile.type)) {
                notify("error", t.uploadError);
                e.target.value = "";
                return;
            }

            setFile(selectedFile);
            e.target.value = "";
        }
    };

    const handlePdfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            const selectedFile = e.target.files[0];
            if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
                notify("error", t.pdfUploadError);
                e.target.value = "";
                return;
            }
            handlePdfUpload(selectedFile);
            e.target.value = "";
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const quick = (text: string) => {
        setInput(text);
        setTimeout(() => {
            if (!textareaRef.current) return;
            textareaRef.current.focus();
            textareaRef.current.selectionStart = text.length;
            textareaRef.current.selectionEnd = text.length;
        }, 40);
    };

    const truncateFileName = (filename: string, maxLength: number = 20) => {
        if (filename.length <= maxLength) return filename;
        const extension = filename.split('.').pop();
        const nameWithoutExt = filename.substring(0, filename.lastIndexOf('.'));
        const truncated = nameWithoutExt.substring(0, maxLength - 3 - (extension?.length || 0));
        return `${truncated}...${extension ? `.${extension}` : ''}`;
    };

    const formatFileSize = (sizeKb: number) => {
        if (sizeKb < 1024) {
            return `${Math.round(sizeKb)} ${t.kb}`;
        }
        return `${(sizeKb / 1024).toFixed(1)} ${t.mb}`;
    };

    const filtered = searchQuery.trim()
        ? sessions.filter((s) => `${s.title} ${s.preview}`.toLowerCase().includes(searchQuery.toLowerCase()))
        : sessions;

    const grouped = useMemo(() => groupByDate(filtered, t), [filtered, t]);

    // Load initial data
    useEffect(() => {
        loadSessions();
        loadRagDocs();
    }, []);

    // Load user profile
    useEffect(() => {
        const loadUserProfile = async () => {
            if (!userId) return;
            try {
                const data = await getUser(userId);
                setUserProfile({
                    firstName: data.first_name,
                    lastName: data.last_name,
                });
                setProfileImage((data as any).profile_image_url || null);
            } catch (err) {
                console.error("Erreur chargement profil:", err);
            }
        };
        loadUserProfile();
    }, [userId]);

    // Scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, showWelcome]);

    // Language sync
    useEffect(() => {
        const onStorage = () => setLang(langKey(localStorage.getItem("selectedLanguage")));
        window.addEventListener("storage", onStorage);
        const i = setInterval(() => onStorage(), 500);
        return () => {
            window.removeEventListener("storage", onStorage);
            clearInterval(i);
        };
    }, []);

    useEffect(() => {
        setExpandedGroups(new Set([t.today]));
        if (!sessionId && showWelcome) {
            setMessages([{ role: "assistant", content: t.welcomeMessage, timestamp: new Date() }]);
        }
    }, [t.today, t.welcomeMessage, sessionId, showWelcome]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const menuContainer = document.getElementById('fa-history-menu-container');
            if (menuContainer && !menuContainer.contains(event.target as Node)) {
                setShowHistoryMenu(false);
            }
        };
        if (showHistoryMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showHistoryMenu]);

    const handleDownload = (url: string, filename: string) => {
        window.open(url, '_blank');
    };

    // Fonction pour détecter si un contenu est une URL de rapport
    const isReportUrl = (href: string) => {
        if (!href) return false;
        return href.includes('/api/finance/') && href.toLowerCase().includes('.pdf');
    };

    const getFilenameFromHref = (href: string) => {
        try {
            const url = new URL(href, window.location.origin);
            const last = url.pathname.split('/').pop() || 'rapport.pdf';
            return decodeURIComponent(last);
        } catch {
            const last = href.split('/').pop() || 'rapport.pdf';
            return decodeURIComponent(last);
        }
    };

    return (
        <div className="fa-root">
            {notification && (
                <div className={`fa-toast ${notification.type === "success" ? "fa-toast-success" : "fa-toast-error"}`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="fa-toast-icon" />
                    ) : (
                        <AlertCircle className="fa-toast-icon" />
                    )}
                    <span className="fa-toast-text">{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="fa-toast-close">
                        <X size={16} />
                    </button>
                </div>
            )}

            <div className="fa-dialog-orbit">
                {/* Drawer overlay */}
                <div
                    className={`fa-drawer-dim ${showHistorySidebar ? "fa-state-open" : ""}`}
                    onClick={() => setShowHistorySidebar(false)}
                />

                {/* History/Knowledge Drawer */}
                <aside className={`fa-drawer-panel ${showHistorySidebar ? "fa-state-open" : ""}`}>
                    <div className="fa-drawer-header">
                        <h2 className="fa-drawer-title">
                            {activeSidebarTab === 'history' ? t.history : t.knowledgeBase}
                        </h2>
                        <div className="fa-drawer-header-actions">
                            <div className="fa-drawer-tabs">
                                <button
                                    onClick={() => setActiveSidebarTab('history')}
                                    className={`fa-drawer-tab ${activeSidebarTab === 'history' ? 'fa-drawer-tab-active' : ''}`}
                                >
                                    {t.history}
                                </button>
                                <button
                                    onClick={() => setActiveSidebarTab('knowledge')}
                                    className={`fa-drawer-tab ${activeSidebarTab === 'knowledge' ? 'fa-drawer-tab-active' : ''}`}
                                >
                                    {t.knowledgeBase}
                                </button>
                            </div>
                            <button
                                className="fa-drawer-close"
                                onClick={() => setShowHistorySidebar(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    <div className="fa-drawer-body">
                        <div className="fa-searchbar">
                            <Search size={16} className="fa-searchbar-icon" />
                            <input
                                type="text"
                                placeholder={t.search}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="fa-searchbar-input"
                            />
                        </div>

                        {activeSidebarTab === 'history' ? (
                            <>
                                <button
                                    type="button"
                                    className="fa-createbtn"
                                    onClick={() => loadSession("new")}
                                >
                                    <Plus size={18} />
                                    <span>{t.newAnalysis}</span>
                                </button>

                                <div className="fa-menu-container" id="fa-history-menu-container">
                                    <button
                                        className="fa-menu-trigger"
                                        onClick={() => setShowHistoryMenu(!showHistoryMenu)}
                                    >
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                            <circle cx="12" cy="5" r="2" fill="#8C8C8C" />
                                            <circle cx="12" cy="12" r="2" fill="#8C8C8C" />
                                            <circle cx="12" cy="19" r="2" fill="#8C8C8C" />
                                        </svg>
                                    </button>

                                    {showHistoryMenu && (
                                        <div className="fa-menu-dropdown">
                                            <button onClick={deleteAll} className="fa-menu-delete">
                                                <Trash2 size={16} color="#D02B23" />
                                                <span className="fa-delete-text">{t.deleteAll}</span>
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="fa-list">
                                    {sessions.length === 0 ? (
                                        <div className="fa-empty">
                                            <div className="fa-empty-title">{t.noItems}</div>
                                            <div className="fa-empty-sub" dangerouslySetInnerHTML={{ __html: t.noItemsSub }} />
                                        </div>
                                    ) : (
                                        grouped.map(([groupName, groupSessions]) => {
                                            const isExpanded = expandedGroups.has(groupName);
                                            return (
                                                <div key={groupName} className="fa-cluster">
                                                    <button
                                                        type="button"
                                                        className="fa-cluster-header"
                                                        onClick={() => setExpandedGroups(prev => {
                                                            const n = new Set(prev);
                                                            n.has(groupName) ? n.delete(groupName) : n.add(groupName);
                                                            return n;
                                                        })}
                                                    >
                                                        <span className="fa-cluster-title">{groupName}</span>
                                                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                    </button>

                                                    {isExpanded && (
                                                        <div className="fa-cluster-items">
                                                            {groupSessions.map(s => (
                                                                <div
                                                                    key={s.id}
                                                                    className={`fa-entry ${sessionId === s.id ? "fa-entry-active" : ""}`}
                                                                    onClick={() => loadSession(s.id)}
                                                                >
                                                                    <span className="fa-entry-title">{s.title || t.noTitle}</span>
                                                                    <button
                                                                        className="fa-entry-trash"
                                                                        onClick={(e) => deleteSession(s.id, e)}
                                                                    >
                                                                        <Trash2 size={16} />
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="fa-list">
                                {isLoadingRag ? (
                                    <div className="fa-loading-center">
                                        <Loader2 className="fa-spinner" />
                                    </div>
                                ) : ragDocs.length === 0 ? (
                                    <div className="fa-empty">
                                        <FileText size={48} className="fa-empty-icon" />
                                        <div className="fa-empty-title">Aucun document</div>
                                    </div>
                                ) : (
                                    ragDocs
                                        .filter(doc => doc.filename.toLowerCase().includes(searchQuery.toLowerCase()))
                                        .map((doc, idx) => (
                                            <div key={idx} className="fa-entry fa-doc-entry">
                                                <div className="fa-doc-info">
                                                    <FileText size={18} className="fa-doc-icon" />
                                                    <div className="fa-doc-details">
                                                        <div className="fa-doc-name">{doc.filename}</div>
                                                        <div className="fa-doc-size">{formatFileSize(doc.size_kb)}</div>
                                                    </div>
                                                </div>
                                                <button
                                                    className="fa-doc-trash"
                                                    onClick={async (e) => {
                                                        e.stopPropagation();
                                                        if (!window.confirm(t.deleteConfirm)) return;
                                                        try {
                                                            await financeAgentService.deleteRagDocument(doc.filename);
                                                            notify("success", t.deleteSuccess);
                                                            loadRagDocs();
                                                        } catch (error: any) {
                                                            notify("error", error.message || t.deleteError);
                                                        }
                                                    }}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        ))
                                )}
                            </div>
                        )}
                    </div>
                </aside>

                <div className="fa-shell">
                    <div className="fa-main">
                        {/* Header */}
                        <div className="fa-topbar">
                            <div className="fa-topbar-grid">
                                <div className="fa-topbar-left">
                                    <div className="fa-brand-title">{t.title}</div>
                                </div>

                                <div className="fa-session-title">
                                    {sessions.find(s => s.id === sessionId)?.title || t.noTitle}
                                </div>

                                <div className="fa-topbar-actions">
                                    <button
                                        className="fa-topbar-btn"
                                        onClick={createNewSession}
                                        title={t.newAnalysis}
                                    >
                                        <Plus size={22} color="#595959" />
                                    </button>
                                    <button
                                        className="fa-topbar-btn"
                                        onClick={() => setShowHistorySidebar(v => !v)}
                                        title={t.history}
                                    >
                                        <History size={22} color="#595959" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Messages Area */}
                        <div className="fa-scroll">
                            {loadingHistory ? (
                                <div className="fa-loading">
                                    <div className="fa-loading-inline">
                                        <Loader2 className="fa-spinner-glyph" />
                                        <span className="fa-loading-text">{t.loading}</span>
                                    </div>
                                </div>
                            ) : showWelcome ? (
                                <div className="fa-welcome">
                                    <div className="fa-welcome-glow" />
                                    <div className="fa-welcome-avatar">
                                        <FinanceAgentAvatar large />
                                    </div>

                                    <h2 className="fa-welcome-title">{t.welcomeTitle}</h2>
                                    <p className="fa-welcome-subtitle">{t.welcomeSubtitle}</p>

                                    <div className="fa-welcome-actions">
                                        {quickActions.map(action => {
                                            const Icon = action.icon;
                                            return (
                                                <button
                                                    key={action.label}
                                                    className="fa-welcome-chip"
                                                    onClick={() => quick(action.prompt)}
                                                >
                                                    <Icon className="fa-welcome-icon" size={16} />
                                                    <span className="fa-welcome-label">{action.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="fa-thread">
                                    {messages.map((msg, i) => {
                                        const last = i === messages.length - 1;
                                        const showTyping = thinking && last && msg.role === "assistant" && !msg.content;
                                        const chartInfo = msg.content ? detectChartData(msg.content) : null;

                                        return (
                                            <div
                                                key={`${msg.role}-${i}`}
                                                className={`fa-message-row ${msg.role === "user" ? "fa-message-row-user" : "fa-message-row-agent"}`}
                                            >
                                                <div className={`fa-message-payload ${msg.role === "user" ? "fa-message-user" : "fa-message-agent"}`}>
                                                    {/* Avatar */}
                                                    <div className={`fa-avatar ${msg.role === "user" ? "fa-avatar-user" : ""}`}>
                                                        {msg.role === "user" ? (
                                                            <UserAvatar profileImage={profileImage} initials={initials()} />
                                                        ) : (
                                                            <FinanceAgentAvatar />
                                                        )}
                                                    </div>

                                                    <div className="fa-bubble-wrap">
                                                        {msg.role === "user" ? (
                                                            <div className="fa-bubble-user-wrap">
                                                                <div className="fa-bubble-user">
                                                                    {/* Afficher la carte de fichier si c'est un message de fichier */}
                                                                    {msg.isFileMessage && msg.fileInfo && (
                                                                        <UploadedFileCard
                                                                            filename={msg.fileInfo.name}
                                                                            fileSize={msg.fileInfo.size}
                                                                            rowCount={msg.fileInfo.rowCount}
                                                                            colCount={msg.fileInfo.colCount}
                                                                        />
                                                                    )}

                                                                    {/* Afficher le contenu texte s'il existe */}
                                                                    {msg.content && (
                                                                        <p className="fa-user-text">{msg.content}</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="fa-bubble-agent-wrap">
                                                                <div className="fa-markdown-content">
                                                                    {showTyping ? (
                                                                        <div className="fa-typing">
                                                                            <div className="fa-typing-dots">
                                                                                <div className="fa-typing-dot" />
                                                                                <div className="fa-typing-dot" />
                                                                                <div className="fa-typing-dot" />
                                                                            </div>
                                                                            <span>{t.thinking}</span>
                                                                        </div>
                                                                    ) : (
                                                                        <>
                                                                            {/* Rendu du markdown avec détection des URLs de rapport */}
                                                                            <ReactMarkdown
                                                                                remarkPlugins={[remarkGfm]}
                                                                                components={{
                                                                                    code: (props) => (
                                                                                        <CodeBlock {...props} copyLabel={t.copy} copiedLabel={t.copied} />
                                                                                    ),
                                                                                    a: ({ href = "", children, ...props }) => {
                                                                                        if (isReportUrl(href)) {
                                                                                            const arr = Children.toArray(children);
                                                                                            const text = arr.map((n) => (typeof n === "string" ? n : "")).join("").trim();
                                                                                            const filenameRaw = text || getFilenameFromHref(href);
                                                                                            const filename = filenameRaw.toLowerCase().endsWith(".pdf") ? filenameRaw : `${filenameRaw}.pdf`;

                                                                                            return (
                                                                                                <ReportFileCard
                                                                                                    filename={filename}
                                                                                                    href={href}
                                                                                                    onView={() => window.open(href, "_blank")}
                                                                                                    onDownload={() => window.open(href, "_blank")}
                                                                                                />
                                                                                            );
                                                                                        }
                                                                                        return (
                                                                                            <a href={href} target="_blank" rel="noreferrer" {...props}>
                                                                                                {children}
                                                                                            </a>
                                                                                        );
                                                                                    },
                                                                                    p: ({ children }) => <div className="fa-md-paragraph">{children}</div>,
                                                                                }}
                                                                            >
                                                                                {msg.content || ''}
                                                                            </ReactMarkdown>

                                                                            {msg.charts && msg.charts.length > 0 && (
                                                                                <div className="fa-charts">
                                                                                    {/* Plotly charts would go here */}
                                                                                </div>
                                                                            )}

                                                                            {msg.kpis && Object.keys(msg.kpis).length > 0 && (
                                                                                <div className="fa-kpis">
                                                                                    {Object.entries(msg.kpis).map(([key, value]) => (
                                                                                        <div key={key} className="fa-kpi-card">
                                                                                            <div className="fa-kpi-label">{key.replace(/_/g, ' ')}</div>
                                                                                            <div className="fa-kpi-value">
                                                                                                {typeof value === 'number' ? value.toLocaleString() : String(value)}
                                                                                            </div>
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                            )}

                                                                            {msg.sources && msg.sources.length > 0 && (
                                                                                <div className="fa-sources">
                                                                                    {msg.sources.slice(0, 3).map((src, idx) => (
                                                                                        <span key={idx} className="fa-source-tag">
                                                                                            <FileText size={12} />
                                                                                            {src.length > 20 ? src.substring(0, 20) + '...' : src}
                                                                                        </span>
                                                                                    ))}
                                                                                    {msg.sources.length > 3 && (
                                                                                        <span className="fa-source-more">
                                                                                            +{msg.sources.length - 3}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </>
                                                                    )}
                                                                </div>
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
                        </div>

                        {/* Input Area */}
                        <div className="fa-input-shell">
                            <div className="fa-input-row">
                                <div className="fa-input-wrap">
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={(e) => {
                                            setInput(e.target.value);
                                            if (textareaRef.current) {
                                                textareaRef.current.style.height = "auto";
                                                textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
                                            }
                                        }}
                                        onKeyDown={handleKeyPress}
                                        placeholder={t.placeholder}
                                        className="fa-input"
                                        rows={1}
                                    />
                                </div>

                                <div className="fa-actions">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        className="fa-hidden"
                                        accept=".xlsx,.xls,.csv"
                                        onChange={handleFileChange}
                                    />
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="fa-action-btn"
                                        title={t.formatAccepted}
                                        disabled={uploading}
                                    >
                                        {uploading ? (
                                            <Loader2 className="fa-spinner-small" />
                                        ) : (
                                            <Paperclip size={20} color="#595959" />
                                        )}
                                    </button>

                                    <input
                                        ref={pdfInputRef}
                                        type="file"
                                        className="fa-hidden"
                                        accept=".pdf"
                                        onChange={handlePdfFileChange}
                                    />
                                    <button
                                        onClick={() => pdfInputRef.current?.click()}
                                        className="fa-action-btn"
                                        title={t.pdfFormatAccepted}
                                        disabled={uploadingPdf}
                                    >
                                        {uploadingPdf ? (
                                            <Loader2 className="fa-spinner-small" />
                                        ) : (
                                            <FileText size={20} color="#595959" />
                                        )}
                                    </button>

                                    <button
                                        onClick={sendMessage}
                                        disabled={uploading || thinking || (!input.trim() && !file)}
                                        className="fa-send-btn"
                                        title="Envoyer"
                                    >
                                        {uploading || thinking ? (
                                            <Loader2 className="fa-send-icon fa-spin" />
                                        ) : (
                                            <svg className="fa-send-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
                                                <path
                                                    d="M58.5 8.7 7.7 30.8c-2 .9-1.9 3.8.1 4.6l13.3 5.4c.7.3 1.5.2 2.1-.3L46 22.7c.8-.6 1.8.4 1.2 1.2L29.4 46.8c-.5.6-.6 1.4-.3 2.1l5.4 13.3c.8 2 3.7 2.1 4.6.1L61.3 11.5c.7-1.7-.9-3.4-2.8-2.8Z"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="6"
                                                    strokeLinejoin="round"
                                                    strokeLinecap="round"
                                                />
                                            </svg>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {file && (
                                <div className="fa-file-row" style={{ marginTop: '12px' }}>
                                    <div className="fa-file-card">
                                        <div className="fa-file-icon">
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                                <path
                                                    d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-6Z"
                                                    stroke="currentColor"
                                                    strokeWidth="2"
                                                />
                                                <path d="M14 2v6h6" stroke="currentColor" strokeWidth="2" />
                                            </svg>
                                        </div>
                                        <div className="fa-file-meta">
                                            <div className="fa-file-name" title={file.name}>
                                                {truncateFileName(file.name, 40)}
                                            </div>
                                            <div className="fa-file-details">
                                                <span className="fa-file-size">{(file.size / 1024).toFixed(1)} KB</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="fa-file-actions">
                                        <button
                                            type="button"
                                            className="fa-file-actionbtn"
                                            onClick={() => setFile(null)}
                                            title="Supprimer"
                                        >
                                            <X size={16} />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FinanceAgentInterface;