import React, { useEffect, useRef, useState, useMemo } from "react";
import {
    Download,
    FileSpreadsheet,
    FileText,
    Loader2,
    Plus,
    X,
    Send,
    Trash2,
    Paperclip,
    History,
    Search,
    ChevronDown,
    ChevronRight,
    AlertCircle,
    CheckCircle
} from "lucide-react";
import { useNavigate } from "react-router-dom";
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
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import { getUser } from "../../../api/users";
import keycloak from "../../../auth/keycloak";
import { buildApiUrl } from "../../../api/client/apiClient";

// Chart colors matching the theme
const CHART_COLORS = ['#059669', '#10B981', '#34D399', '#6EE7B7', '#A7F3D0', '#D1FAE5'];

interface RagDocument {
    filename: string;
    size_kb: number;
    indexed_at?: string;
}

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
        <div className="relative group">
            <button
                className="absolute right-2 top-2 p-1.5 bg-gray-800/10 hover:bg-gray-800/20 rounded-md transition-colors opacity-0 group-hover:opacity-100"
                onClick={handleCopy}
                title={copied ? copiedLabel : copyLabel}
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
    fullContent?: string;
    file?: File;
    kpis?: Record<string, any>;
    pdfUrl?: string;
    timestamp?: Date;
    charts?: ChartData[];
    sources?: { filename: string }[];
    downloadUrl?: string;
    filename?: string;
    id?: number;
}

interface SessionInfo {
    id: string;
    title: string;
    preview: string;
    lastActivity: string;
    messageCount: number;
}

// Avatar pour l'utilisateur (modifié pour utiliser la photo de profil)
const UserAvatar = ({
    profileImage,
    initials = "U",
    profileAlt = "Profile"
}: {
    profileImage?: string;
    initials?: string;
    profileAlt?: string;
}) => {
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
                    alt={profileAlt}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
            ) : (
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#595959' }}>{initials}</div>
            )}
        </div>
    );
};

// Avatar pour l'agent financier (avec le nouveau SVG)
const FinanceAgentAvatar = () => (
    <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '20px',
        background: '#007C9F',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: 'inset 4px 0 4px 0 rgba(0, 0, 0, 0.25)'
    }}>
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 38 38" fill="none">
            <g clipPath="url(#clip0_1434_3452)">
                <path d="M14.25 19V12.6667" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                      strokeLinejoin="round" />
                <path d="M23.75 19V15.8333" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                      strokeLinejoin="round" />
                <path d="M19 19V17.4167" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                      strokeLinejoin="round" />
                <path d="M4.75 6.33334H33.25" stroke="white" strokeWidth="2" strokeLinecap="round"
                      strokeLinejoin="round" />
                <path
                    d="M6.33337 6.33334V22.1667C6.33337 23.0065 6.667 23.812 7.26087 24.4058C7.85473 24.9997 8.66019 25.3333 9.50004 25.3333H28.5C29.3399 25.3333 30.1453 24.9997 30.7392 24.4058C31.3331 23.812 31.6667 23.0065 31.6667 22.1667V6.33334"
                    stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M19 25.3333V31.6667" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                      strokeLinejoin="round" />
                <path d="M14.25 31.6667H23.75" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                      strokeLinejoin="round" />
            </g>
            <defs>
                <clipPath id="clip0_1434_3452">
                    <rect width="38" height="38" fill="white" />
                </clipPath>
            </defs>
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
                background: isActive ? '#F0F9FF' : 'transparent',
            }}
        >
            <div className="conversation-item-content">
                {isActive && <div className="conversation-indicator" style={{ background: '#059669' }} />}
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

// Knowledge Doc Item Component
const KnowledgeDocItem: React.FC<{
    doc: any;
    onDelete: (e: React.MouseEvent) => void;
}> = ({ doc, onDelete }) => {
    return (
        <div className="conversation-item-new group hover:bg-[#F5F5F5] transition-colors rounded-lg mb-1 mx-2">
            <div className="conversation-item-content py-3 px-2">
                <FileText size={18} className="text-[#8C8C8C] flex-shrink-0" />
                <div className="flex flex-col min-w-0 ml-3">
                    <span className="conversation-title-text truncate font-medium text-[14px] text-[#262626]">
                        {doc.filename}
                    </span>
                    <span className="text-[12px] text-[#8C8C8C]">
                        {(doc.size_kb).toFixed(1)} KB
                    </span>
                </div>
            </div>

            <button
                type="button"
                className="p-2 mr-2 opacity-0 group-hover:opacity-100 hover:bg-red-50 rounded-full transition-all"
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

// Icône File upload SVG
const FileUploadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
        <g clipPath="url(#clip0_1920_8985)">
            <path d="M15 2.5L15.1462 2.50875C15.4253 2.54165 15.6851 2.6676 15.8837 2.86626C16.0824 3.06493 16.2083 3.32473 16.2413 3.60375L16.25 3.75V8.75L16.2563 8.9375C16.301 9.53271 16.5572 10.0923 16.9786 10.515C17.4 10.9378 17.9587 11.1958 18.5538 11.2425L18.75 11.25H23.75L23.8963 11.2587C24.1753 11.2917 24.4351 11.4176 24.6337 11.6163C24.8324 11.8149 24.9583 12.0747 24.9912 12.3538L25 12.5V23.75C25.0001 24.7065 24.6346 25.6269 23.9784 26.3228C23.3222 27.0188 22.4249 27.4376 21.47 27.4938L21.25 27.5H8.75C7.79349 27.5001 6.87311 27.1346 6.17717 26.4784C5.48124 25.8222 5.06237 24.9249 5.00625 23.97L5 23.75V6.25C4.99995 5.29349 5.36541 4.37311 6.0216 3.67717C6.6778 2.98124 7.57513 2.56237 8.53 2.50625L8.75 2.5H15Z" fill="#BFBFBF" />
            <path d="M23.75 8.74978H18.75L18.7488 3.74854L23.75 8.74978Z" fill="#BFBFBF" />
        </g>
        <defs>
            <clipPath id="clip0_1920_8985">
                <rect width="30" height="30" fill="white" />
            </clipPath>
        </defs>
    </svg>
);

const extractPdfUrlFromContent = (content?: string): string | null => {
    if (!content) return null;
    const match = content.match(/\((https?:\/\/[^\s)]+\.pdf[^\s)]*)\)/i);
    if (match) return match[1];
    const plain = content.match(/(https?:\/\/[^\s]+\.pdf[^\s]*)/i);
    if (plain) return plain[1];
    return null;
};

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
    <div className="grid grid-cols-2 gap-4 max-w-2xl">
        <button
            onClick={() => onActionClick(riskPrompt)}
            className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition text-left"
        >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M14 2V8H20" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M16 13H8" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M16 17H8" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M10 9H9H8" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span className="text-sm text-gray-700">{riskLabel}</span>
        </button>




        <button
            onClick={() => onActionClick(auditPrompt)}
            className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition text-left"
        >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M22 11.08V12C21.9988 14.1564 21.3005 16.2547 20.0093 17.9818C18.7182 19.709 16.9033 20.9725 14.8354 21.5839C12.7674 22.1953 10.5573 22.1219 8.53447 21.3746C6.51168 20.6273 4.78465 19.2461 3.61096 17.4371C2.43727 15.628 1.87979 13.4881 2.02168 11.3363C2.16356 9.18455 2.99721 7.13631 4.39828 5.49706C5.79935 3.85781 7.69279 2.71537 9.79619 2.24013C11.8996 1.7649 14.1003 1.98232 16.07 2.85999" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M22 4L12 14.01L9 11.01" stroke="#595959" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span className="text-sm text-gray-700">{auditLabel}</span>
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
        welcomeMessage: "Bonjour ! Je suis votre Agent Financier, un Assistant Intelligent d'Analyse de Données spécialisé dans le business analytics et la visualisation interactive. 👋",
        placeholder: "Posez votre question financière ici...",
        agentTitle: "Agent Financier",
        thinking: "Analyse en cours...",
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
        welcomeMessage: "Hello! I'm your Finance Agent, an Intelligent Financial Data Analysis Assistant specializing in business analytics and interactive visualization. 👋",
        placeholder: "Ask your financial question here...",
        agentTitle: "Financial Agent",
        thinking: "Analysis in progress...",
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
    },
    Espagnol: {
        loading: "Cargando...",
        history: "Historial",
        searchPlaceholder: "Buscar un análisis...",
        knowledgeBase: "Base de Conocimiento",
        newConversation: "Nuevo análisis",
        today: "Hoy",
        yesterday: "Ayer",
        thisWeek: "Esta semana",
        lastWeek: "La semana pasada",
        thisMonth: "Este mes",
        lastMonth: "Mes pasado",
        older: "Más antiguo",
        noConversations: "¡No se encontraron análisis!",
        startConversation: "Inicie su primer análisis<br />en el panel derecho.",
        deleteAllConversations: "Eliminar todos los análisis",
        welcomeMessage: "¡Hola! Soy su Agente Financiero, un Asistente Inteligente de Análisis de Datos especializado en analítica de negocios y visualización interactiva. 👋",
        placeholder: "Haga su pregunta financiera aquí...",
        agentTitle: "Agente Financiero",
        thinking: "Análisis en curso...",
        processing: "Procesando archivo...",
        download: "Descargar",
        downloaded: "Descargado",
        deleteConversation: "¿Realmente desea eliminar este análisis?",
        noTitle: "Análisis sin título",
        noDocuments: "¡No se encontraron documentos!",
        error: "Error",
        serviceUnavailable: "Servicio temporalmente no disponible. Inténtelo de nuevo.",
        downloadError: "Error al descargar",
        uploadError: "Solo se aceptan archivos Excel/CSV",
        uploadSuccess: "cargado correctamente",
        deleteSuccess: "eliminado",
        errorLoading: "No se pudieron cargar los análisis",
        errorDeleting: "Error al eliminar",
        ragActive: "Inteligencia Pro",
        copy: "Copiar",
        copied: "¡Copiado!",
        quickActionRiskLabel: "Detección de riesgos",
        quickActionRiskPrompt: "Analizar un estado financiero",
        quickActionAuditLabel: "Auditoría de ratios",
        quickActionAuditPrompt: "Auditoría financiera",
        welcomeTitle: "¡Bienvenido a su Espacio de Inteligencia Financiera!",
        welcomeSubtitle: "¿Cómo puedo ayudarle hoy?",
        profileAlt: "Perfil",
        attachFileTitle: "Adjuntar archivo Excel/CSV",
        attachPdfTitle: "Alimentar Base de Conocimiento (PDF)",
        sendMessageTitle: "Enviar mensaje",
        removeFileTitle: "Eliminar archivo",
        formatAccepted: "Excel/CSV: .xlsx, .xls, .csv",
        pdfFormatAccepted: "Base de Conocimiento: .pdf",
        pdfUploadSuccess: "indexado con éxito en la base de conocimiento",
        pdfUploadError: "Error al indexar el PDF",
        analysisNotFound: "Análisis no encontrado.",
        analyzeFile: "Analiza este archivo",
        fileUploaded: "Archivo cargado",
        analysisComplete: "Análisis completado con éxito.",
        reportFilename: (date: string) => `Informe_Finanzas_${date}.pdf`,
        reportFilenameDetailed: (date: string) => `Informe_Inteligencia_Finanzas_${date}.pdf`,
        downloadReportLabel: "Descargar informe PDF",
        reportHeaderLabel: "Finance Intelligence Pro",
        chartMetricsLabel: "Métricas financieras",
        kb: "KB",
        mb: "MB",
        thinkingSteps: [
            "Analizando su solicitud...",
            "Consultando datos financieros...",
            "Calculando indicadores clave...",
            "Generando gráficos...",
            "Finalizando respuesta..."
        ]
    },
    Deutsch: {
        loading: "Wird geladen...",
        history: "Verlauf",
        knowledgeBase: "Wissensdatenbank",
        searchPlaceholder: "Analyse suchen...",
        newConversation: "Neue Analyse",
        today: "Heute",
        yesterday: "Gestern",
        thisWeek: "Diese Woche",
        lastWeek: "Letzte Woche",
        thisMonth: "Dieser Monat",
        lastMonth: "Letzter Monat",
        older: "Älter",
        noConversations: "Keine Analysen gefunden!",
        noDocuments: "Keine Dokumente gefunden !",
        startConversation: "Starten Sie Ihre erste Analyse<br />im rechten Bereich.",
        deleteAllConversations: "Alle Analysen löschen",
        welcomeMessage: "Hallo! Ich bin Ihr Finanzagent, ein intelligenter Assistent für die Finanzdatenanalyse, spezialisiert auf Business Analytics und interaktive Visualisierung. 👋",
        placeholder: "Stellen Sie hier Ihre Finanzfrage...",
        agentTitle: "Finanzagent",
        thinking: "Finanzagent denkt nach...",
        thinkingSteps: [
            "Anfrage wird analysiert...",
            "Finanzdaten werden konsultiert...",
            "Kennzahlen werden berechnet...",
            "Grafiken werden erstellt...",
            "Antwort wird finalisiert..."
        ],
        processing: "Datei wird verarbeitet...",
        download: "Herunterladen",
        downloaded: "Heruntergeladen",
        deleteConversation: "Möchten Sie diese Analyse wirklich löschen?",
        noTitle: "Analyse ohne Titel",
        error: "Fehler",
        serviceUnavailable: "Dienst vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut.",
        downloadError: "Download fehlgeschlagen",
        uploadError: "Nur Excel/CSV-Dateien werden akzeptiert",
        uploadSuccess: "erfolgreich hochgeladen",
        deleteSuccess: "gelöscht",
        errorLoading: "Analysen konnten nicht geladen werden",
        errorDeleting: "Fehler beim Löschen",
        ragActive: "Pro Intelligence",
        copy: "Kopieren",
        copied: "Kopiert!",
        quickActionRiskLabel: "Risikoerkennung",
        quickActionRiskPrompt: "Analysiere einen Geschäftsbericht",
        quickActionAuditLabel: "Kennzahlen-Audit",
        quickActionAuditPrompt: "Finanzaudit",
        welcomeTitle: "Willkommen in Ihrem Bereich für Finanzintelligenz!",
        welcomeSubtitle: "Wie kann ich Ihnen heute helfen?",
        profileAlt: "Profil",
        attachFileTitle: "Excel/CSV-Datei anhängen",
        attachPdfTitle: "Wissensdatenbank füttern (PDF)",
        sendMessageTitle: "Nachricht senden",
        removeFileTitle: "Datei entfernen",
        formatAccepted: "Excel/CSV: .xlsx, .xls, .csv",
        pdfFormatAccepted: "Wissensdatenbank: .pdf",
        pdfUploadSuccess: "erfolgreich in der Wissensdatenbank indexiert",
        pdfUploadError: "PDF-Indexierung fehlgeschlagen",
        analysisNotFound: "Analyse nicht gefunden.",
        analyzeFile: "Diese Datei analysieren",
        fileUploaded: "Datei hochgeladen",
        analysisComplete: "Analyse erfolgreich abgeschlossen.",
        reportFilename: (date: string) => `Finanzbericht_${date}.pdf`,
        reportFilenameDetailed: (date: string) => `Finanz_Intelligenz_Bericht_${date}.pdf`,
        downloadReportLabel: "PDF-Bericht herunterladen",
        reportHeaderLabel: "Finance Intelligence Pro",
        chartMetricsLabel: "Finanzkennzahlen",
        kb: "KB",
        mb: "MB"
    }
};

export default function FinanceAgentInterface() {
    // Auth
    const { userId, isAuthenticated } = useKeycloakUser();
    const navigate = useNavigate();

    const [messages, setMessages] = useState<Message[]>(() => {
        const language = getSelectedLanguage();
        const initialTranslations = translations[language as keyof typeof translations] || translations.Français;
        return [
            {
                role: "assistant",
                content: initialTranslations.welcomeMessage,
                timestamp: new Date(),
            },
        ];
    });
    const [input, setInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [pdfFile, setPdfFile] = useState<File | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [streaming, setStreaming] = useState(false);
    const [uploadingPdf, setUploadingPdf] = useState(false);
    const [activeSidebarTab, setActiveSidebarTab] = useState<'history' | 'knowledge'>('history');
    const [ragDocs, setRagDocs] = useState<RagDocument[]>([]);
    const [isLoadingRag, setIsLoadingRag] = useState(false);
    const [thinking, setThinking] = useState(false);
    const [sessions, setSessions] = useState<SessionInfo[]>([]);
    const [showHistorySidebar, setShowHistorySidebar] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
        () => new Set([translations[getSelectedLanguage() as keyof typeof translations]?.today || translations.Français.today])
    );
    const [showHistoryMenu, setShowHistoryMenu] = useState(false);
    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);
    const [downloadingFiles, setDownloadingFiles] = useState<Set<string>>(new Set());
    const [downloadedFiles, setDownloadedFiles] = useState<Set<string>>(new Set());
    const [isFirstUserMessage, setIsFirstUserMessage] = useState(true);
    const [showWelcomeScreen, setShowWelcomeScreen] = useState(true);

    // État pour la photo de profil de l'utilisateur
    const [userProfile, setUserProfile] = useState<{
        firstName?: string;
        lastName?: string;
    }>({});
    const [profileImage, setProfileImage] = useState<string | null>(null);

    // État pour la langue actuelle
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const pdfInputRef = useRef<HTMLInputElement>(null);

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    const renderCodeBlock = (props: any) => (
        <CodeBlock {...props} copyLabel={t.copy} copiedLabel={t.copied} />
    );

    // Fonction helper pour obtenir les initiales
    const getInitialsFromName = () => {
        if (!userProfile.firstName && !userProfile.lastName) return 'U';
        const first = userProfile.firstName?.charAt(0) || '';
        const last = userProfile.lastName?.charAt(0) || '';
        return (first + last).toUpperCase() || 'U';
    };

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = getSelectedLanguage();
            setCurrentLanguage(lang);
            setExpandedGroups(new Set([translations[lang as keyof typeof translations]?.today || translations.Français.today]));
        };

        window.addEventListener('storage', handleStorageChange);

        const interval = setInterval(() => {
            const lang = getSelectedLanguage();
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
                setExpandedGroups(new Set([translations[lang as keyof typeof translations]?.today || translations.Français.today]));
            }
        }, 500);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, uploading]);

    useEffect(() => {
        loadSessions();
        loadRagDocs();
    }, []);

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

    const handleDeleteRagDoc = async (filename: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(t.deleteConversation)) return; // reusing deleteConversation translation for now or could add new one

        try {
            await financeAgentService.deleteRagDocument(filename);
            showNotification("success", (t as any).deleteSuccess || "Deleted successfully");
            loadRagDocs();
        } catch (error: any) {
            showNotification("error", error.message || "Error deleting document");
        }
    };

    // Charger le profil utilisateur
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

    // Fermer le menu si on clique ailleurs
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const menuContainer = document.getElementById('history-menu-container');
            if (menuContainer && !menuContainer.contains(event.target as Node)) {
                setShowHistoryMenu(false);
            }
        };

        if (showHistoryMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        } else {
            document.removeEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showHistoryMenu]);

    const loadSessions = async () => {
        try {
            const sessionList = await financeAgentService.getSessions();
            setSessions(sessionList);
        } catch (error) {
            console.log("Erreur chargement sessions:", error);
        }
    };

    const showNotification = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
    };

    const groupSessionsByDate = (sessions: SessionInfo[]) => {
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

        const groups: { [key: string]: SessionInfo[] } = {
            [t.today]: [],
            [t.yesterday]: [],
            [t.thisWeek]: [],
            [t.lastWeek]: [],
            [t.thisMonth]: [],
            [t.lastMonth]: [],
            [t.older]: []
        };

        sessions.forEach(session => {
            const sessionDate = new Date(session.lastActivity);
            const sessionDateOnly = new Date(sessionDate.getFullYear(), sessionDate.getMonth(), sessionDate.getDate());

            if (sessionDateOnly.getTime() === today.getTime()) {
                groups[t.today].push(session);
            } else if (sessionDateOnly.getTime() === yesterday.getTime()) {
                groups[t.yesterday].push(session);
            } else if (sessionDate >= thisWeekStart && sessionDate < today) {
                groups[t.thisWeek].push(session);
            } else if (sessionDate >= lastWeekStart && sessionDate < thisWeekStart) {
                groups[t.lastWeek].push(session);
            } else if (sessionDate >= thisMonthStart && sessionDate < thisWeekStart) {
                groups[t.thisMonth].push(session);
            } else if (sessionDate >= lastMonthStart && sessionDate < thisMonthStart) {
                groups[t.lastMonth].push(session);
            } else {
                groups[t.older].push(session);
            }
        });

        return Object.entries(groups).filter(([_, sessions]) => sessions.length > 0);
    };

    const filterSessions = (sessions: SessionInfo[]) => {
        if (!searchQuery.trim()) return sessions;

        const query = searchQuery.toLowerCase();
        return sessions.filter(session =>
            session.title.toLowerCase().includes(query) ||
            session.preview.toLowerCase().includes(query)
        );
    };

    const createNewSession = async () => {
        setShowHistorySidebar(false);
        setSessionId(null);
        setIsFirstUserMessage(true);
        setShowWelcomeScreen(true);
        setMessages([{
            role: "assistant",
            content: t.welcomeMessage,
            timestamp: new Date(),
        }]);
        await loadSessions();
    };

    const loadSession = async (sessionIdToLoad: string) => {
        if (sessionIdToLoad === "new") {
            await createNewSession();
            return;
        }

        setShowHistorySidebar(false);
        setIsFirstUserMessage(false);
        setShowWelcomeScreen(false);

        try {
            const history = await financeAgentService.getHistory(sessionIdToLoad);
            const formattedMessages: Message[] = history.messages.map(msg => ({
                role: msg.role as "user" | "assistant",
                content: msg.content,
                kpis: msg.kpis,
                pdfUrl: msg.pdf_url,
                timestamp: new Date(),
            }));

            // Attach persisted charts to the last assistant message so they re-render
            if (history.charts && history.charts.length > 0 && formattedMessages.length > 0) {
                // Find the last assistant message and attach all charts to it
                for (let i = formattedMessages.length - 1; i >= 0; i--) {
                    if (formattedMessages[i].role === 'assistant') {
                        formattedMessages[i].charts = history.charts;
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
        }
    };

    const handleDownload = async (url: string, filename: string, kpis?: Record<string, any>) => {
        if (downloadingFiles.has(filename)) return;

        setDownloadingFiles(prev => new Set(prev).add(filename));
        setDownloadedFiles(prev => new Set(prev));

        try {
            const headers: HeadersInit = {};
            if (keycloak.authenticated && keycloak.token) {
                headers["Authorization"] = `Bearer ${keycloak.token}`;
            }

            const response = await fetch(url, { headers });
            const contentType = response.headers.get("content-type");

            if (contentType && contentType.includes("application/json")) {
                const json = await response.json();
                throw new Error(json.detail || t.downloadError);
            }

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const blob = await response.blob();

            // Ajouter le logo MSAI si c'est un PDF et générer des graphiques si KPIs existent
            if (blob.type === 'application/pdf') {
                try {
                    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
                    const arrayBuffer = await blob.arrayBuffer();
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
                            firstPage.drawText(t.reportHeaderLabel, {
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
                                            label: t.chartMetricsLabel,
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

                    const modifiedPdfBytes = await pdfDoc.save();
                    const modifiedBlob = new Blob([modifiedPdfBytes], { type: 'application/pdf' });

                    const date = new Date();
                    const formattedDate = date.toISOString().split('T')[0];
                    const customFileName = t.reportFilenameDetailed(formattedDate);

                    const fileUrl = window.URL.createObjectURL(modifiedBlob);
                    const link = document.createElement('a');
                    link.href = fileUrl;
                    link.download = customFileName;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    window.URL.revokeObjectURL(fileUrl);

                } catch (error) {
                    console.error("Erreur modification PDF:", error);
                    // Fallback to original download
                    const fileUrl = window.URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = fileUrl;
                    link.download = filename;
                    link.click();
                    window.URL.revokeObjectURL(fileUrl);
                }
            } else {
                // Téléchargement normal pour les autres types de fichiers
                const fileUrl = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = fileUrl;
                link.download = filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.URL.revokeObjectURL(fileUrl);
            }

            setDownloadedFiles(prev => new Set(prev).add(filename));
        } catch (error: any) {
            console.error("Download error:", error);
            showNotification("error", `${t.error}: ${error.message || t.downloadError}`);
        } finally {
            setDownloadingFiles(prev => {
                const next = new Set(prev);
                next.delete(filename);
                return next;
            });
        }
    };

    const handleFileUpload = async (userMessage?: string) => {
        if (!file || uploading || streaming) return;

        const fileToUpload = file;
        const messageContent = userMessage?.trim();

        setUploading(true);
        setShowWelcomeScreen(false);
        setFile(null);
        setInput("");

        const userMsg: Message = {
            role: "user",
            timestamp: new Date(),
            file: fileToUpload
        };
        if (messageContent) userMsg.content = messageContent;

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

        try {
            let response;
            if (sessionId) {
                response = await financeAgentService.sendMessage(
                    userMessage || t.analyzeFile,
                    sessionId,
                    fileToUpload,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
            } else {
                response = await financeAgentService.startSession(
                    messageContent || t.analyzeFile,
                    fileToUpload,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
                setSessionId(response.conversation_id);
                loadSessions();
            }

            setMessages(prev => {
                const next = [...prev];
                const idx = next.findIndex(m => m.id === assistantMsgId);
                if (idx !== -1) {
                    // Update any final fields if necessary (charts might have been handled in stream)
                    if (response.charts && !next[idx].charts) {
                        next[idx].charts = response.charts;
                    }
                    delete next[idx].id; // Remove temporary ID
                }
                return next;
            });

            showNotification("success", `${file.name} ${t.uploadSuccess}`);

        } catch (error: any) {
            const errorMsg = error.message || t.uploadError;
            setMessages(prev => {
                const filtered = prev.filter(m => m.id !== assistantMsgId);
                return [...filtered, {
                    role: "assistant",
                    content: `❌ ${t.error}\n\n${errorMsg}`,
                    timestamp: new Date(),
                }];
            });
            showNotification("error", errorMsg);
        } finally {
            setUploading(false);
            setStreaming(false);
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

            let displayedContent = newFullContent;

            // Detect chart marker: [FINANCE_CHARTS: [{"id":..., "plotly_json":...}]]
            if (newFullContent.includes("[FINANCE_CHARTS:")) {
                const parts = newFullContent.split("[FINANCE_CHARTS:");
                const textPart = parts[0];
                const markerPart = parts[1];

                if (markerPart.includes("]")) {
                    const jsonStr = markerPart.substring(0, markerPart.lastIndexOf("]")).trim();
                    try {
                        const charts = JSON.parse(jsonStr);
                        msg.charts = charts;
                        displayedContent = textPart.trim();
                    } catch (e) {
                        // If parse fails (maybe partial JSON), keep hiding it
                        console.error("Chart parse error:", e, "JSON string:", jsonStr);
                        displayedContent = textPart.trim();
                    }
                } else {
                    // Marker is being received, hide it from the text view
                    displayedContent = textPart.trim();
                }
            }

            // Detect RAG sources marker: [FINANCE_SOURCES: [{"filename":"..."}]]
            if (displayedContent.includes("[FINANCE_SOURCES:")) {
                const srcParts = displayedContent.split("[FINANCE_SOURCES:");
                const srcTextPart = srcParts[0];
                const srcMarkerPart = srcParts[1];

                if (srcMarkerPart && srcMarkerPart.includes("]")) {
                    const srcJsonStr = srcMarkerPart.substring(0, srcMarkerPart.lastIndexOf("]")).trim();
                    try {
                        const sources = JSON.parse(srcJsonStr);
                        msg.sources = sources;
                        displayedContent = srcTextPart.trim();
                    } catch (e) {
                        console.error("Sources parse error:", e);
                        displayedContent = srcTextPart.trim();
                    }
                } else {
                    displayedContent = srcTextPart.trim();
                }
            }

            msg.content = displayedContent;
            next[msgIndex] = msg;
            return next;
        });
    };

    const sendMessage = async () => {
        if ((!input.trim() && !file) || uploading || thinking || streaming) return;

        if (isFirstUserMessage) {
            setIsFirstUserMessage(false);
        }

        setShowWelcomeScreen(false);

        if (file) {
            const userMsg = input.trim();
            handleFileUpload(userMsg);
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

        try {
            if (!sessionId) {
                const response = await financeAgentService.startSession(
                    userMsg,
                    undefined,
                    true,
                    (chunk) => handleStreamChunk(chunk, assistantMsgId)
                );
                setSessionId(response.conversation_id);
                loadSessions();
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
            const errorMsg = error.message || t.serviceUnavailable;
            setMessages(prev => {
                const filtered = prev.filter(m => m.id !== assistantMsgId);
                return [...filtered, {
                    role: "assistant",
                    content: `❌ ${t.error}\n\n${errorMsg}`,
                    timestamp: new Date(),
                }];
            });
        } finally {
            setStreaming(false);
        }
    };

    const handleQuickAction = (action: string) => {
        // 1. Écrire l'action dans la zone de texte
        setInput(action);

        // 2. NE PAS cacher l'écran d'accueil (enlever cette ligne)
        // setShowWelcomeScreen(false); ← RETIRER CETTE LIGNE

        // 3. Optionnel : Mettre le focus sur le textarea
        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                // Placer le curseur à la fin du texte
                const length = action.length;
                textareaRef.current.selectionStart = length;
                textareaRef.current.selectionEnd = length;
            }
        }, 50);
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
                showNotification("error", t.uploadError);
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
                showNotification("error", (t as any).pdfUploadError || "Only PDF files are accepted for Knowledge Base");
                e.target.value = "";
                return;
            }
            handlePdfUpload(selectedFile);
            e.target.value = "";
        }
    };

    const handlePdfUpload = async (pdfToUpload: File) => {
        if (uploadingPdf) return;
        setUploadingPdf(true);

        try {
            const result = await financeAgentService.uploadRagDocument(pdfToUpload);
            showNotification(
                "success",
                `${pdfToUpload.name} — ${result.chunks_created} chunks indexed`
            );
            loadRagDocs();
        } catch (error: any) {
            const errorMsg = error.message || "PDF upload failed";
            showNotification("error", `❌ ${errorMsg}`);
        } finally {
            setUploadingPdf(false);
            if (pdfInputRef.current) pdfInputRef.current.value = "";
        }
    };

    const resetFileInput = () => {
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const deleteSession = async (sessionIdToDelete: string, e: React.MouseEvent) => {
        e.stopPropagation();

        if (!window.confirm(t.deleteConversation)) {
            return;
        }

        try {
            const updated = sessions.filter(s => s.id !== sessionIdToDelete);
            setSessions(updated);
            if (sessionId === sessionIdToDelete) {
                createNewSession();
            }
            showNotification("success", `${t.deleteSuccess}`);
        } catch (error) {
            console.error("Erreur suppression:", error);
            showNotification("error", t.errorDeleting);
        }
    };

    const deleteAllConversations = async () => {
        try {
            setSessions([]);
            if (sessionId) {
                createNewSession();
            }
            setShowHistoryMenu(false);
            showNotification("success", t.deleteAllConversations);
        } catch (error) {
            console.error("Erreur suppression toutes les analyses:", error);
            showNotification("error", t.errorDeleting);
        }
    };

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

    const formatFileSize = (sizeKb: number) => {
        if (sizeKb < 1024) {
            return `${Math.round(sizeKb)} ${t.kb}`;
        }
        return `${(sizeKb / 1024).toFixed(1)} ${t.mb}`;
    };

    const truncateFileName = (filename: string, maxLength: number = 20) => {
        if (filename.length <= maxLength) return filename;
        const extension = filename.split('.').pop();
        const nameWithoutExt = filename.substring(0, filename.lastIndexOf('.'));
        const truncated = nameWithoutExt.substring(0, maxLength - 3 - (extension?.length || 0));
        return `${truncated}...${extension ? `.${extension}` : ''}`;
    };

    const filteredSessions = filterSessions(sessions);
    const groupedSessions = useMemo(() => groupSessionsByDate(filteredSessions), [filteredSessions, t]);

    // Fonction pour afficher le fichier attaché dans les messages (APRÈS envoi)
    const renderFileInMessage = (fileName: string, fileSize: number) => {
        const truncatedName = truncateFileName(fileName, 25);

        return (
            <div className="file-message-container">
                <div className="file-icon-new">
                    <FileUploadIcon />
                </div>
                <div className="file-details-new">
                    <div className="file-name-new">{truncatedName}</div>
                    <div className="file-size-new">{formatFileSize(fileSize / 1024)}</div>
                </div>
            </div>
        );
    };

    const styles = `
        .conversations-sidebar-new {
            width: 320px;
            min-width: 320px;
            max-width: 320px;
            background: white;
            border-radius: 16px;
            border: 1px solid #F0F0F0;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            transition: all 0.3s ease;
            height: 96%;
            position: absolute;
            right: 0;
            top: 16px;
            z-index: 40;
            box-shadow: -4px 0 20px rgba(0, 0, 0, 0.1);
            transform: translateX(${showHistorySidebar ? '0' : '100%'});
            opacity: ${showHistorySidebar ? '1' : '0'};
            visibility: ${showHistorySidebar ? 'visible' : 'hidden'};
        }

        .sidebar-header {
            min-height: 49px;
            padding: 12px 24px;
            border-bottom: 0.5px solid #D9D9D9;
            background: white;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .sidebar-title {
            color: #262626;
            font-size: 20px;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
            margin: 0;
        }

        .sidebar-collapse-btn {
            width: 24px;
            height: 24px;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #595959;
            transition: all 0.2s ease;
        }

        .sidebar-collapse-btn:hover {
            color: #059669;
            transform: scale(1.1);
        }

        .sidebar-content {
            flex: 1;
            padding: 24px;
            display: flex;
            flex-direction: column;
            gap: 16px;
            overflow: hidden;
        }

        .search-box {
            height: 44px;
            padding: 0 8px;
            background: white;
            border-radius: 12px;
            border: 0.7px solid #D9D9D9;
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        .search-icon2 {
            flex-shrink: 0;
        }

        .sidebar-tabs {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 16px;
            border-bottom: 1px solid #F0F0F0;
            gap: 8px;
            background: white;
        }

        .sidebar-tab-group {
            display: flex;
            gap: 4px;
            flex: 1;
        }

        .sidebar-tab-btn {
            padding: 6px 12px;
            font-size: 14px;
            font-weight: 600;
            color: #8C8C8C;
            background: transparent;
            border: none;
            cursor: pointer;
            border-radius: 8px;
            transition: all 0.2s;
        }

        .sidebar-tab-btn:hover {
            background: #F5F5F5;
            color: #595959;
        }

        .sidebar-tab-btn.active {
            background: #F0F7F4;
            color: #059669;
        }

        .search-input2 {
            flex: 1;
            height: 100%;
            padding: 12px 0;
            margin: 0;
            border: none;
            outline: none;
            background: transparent;
            font-family: 'Inter', sans-serif;
            font-size: 14px;
            font-weight: 500;
            line-height: 20px;
            color: #595959;
            box-shadow: none !important;
            appearance: none;
        }

        .search-input2::placeholder {
            color: #BFBFBF;
            font-size: small;
        }

        .new-conversation-button {
            padding: 12px 16px;
            background: #007C9F;
            border: none;
            border-radius: 16px;
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
            flex-shrink: 0;
            margin-top: 4px;
        }

        .new-conversation-button:hover {
            background:#007C9F ;
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(5, 150, 105, 0.2);
        }

        .new-conversation-button span {
            color: white;
            font-size: 16px;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
        }

        .conversations-scroll {
            flex: 1;
            overflow-y: auto;
            padding: 12px 0;
            display: flex;
            flex-direction: column;
            scrollbar-width: none;
            -ms-overflow-style: none;
        }

        .conversations-scroll::-webkit-scrollbar {
            display: none;
        }

        .conversations-container {
            display: flex;
            height: 100vh;
            background: #FCFCFC;
            padding: 16px;
            gap: 8px;
            padding-top: 24px;
            overflow: hidden;
            position: relative;
        }

        .chat-area {
            flex: 1;
            background: #ffffff;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            border-radius: 16px;
            border: 1px solid #F0F0F0;
            margin: 0;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
            height: 100%;
            transition: margin-right 0.3s ease;
            margin-right: ${showHistorySidebar ? '320px' : '0'};
        }

        .message-input-container {
            display: flex;
            width: 100%;
            max-width: 1000px;
            padding: 5px;
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
            border-radius: 16px;
            background: #F5F5F5;
            margin: 0 auto 24px auto;
            box-sizing: border-box;
            position: relative;
            border: 1px solid #E5E5E5;
        }

        .input-content {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            gap: 12px;
        }

        .input-left-section {
            display: flex;
            align-items: center;
            gap: 12px;
            flex: 1;
        }

        .file-attach-button {
            background: none;
            cursor: pointer;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }

        .message-textarea {
            flex: 1;
            background: transparent;
            border: none;
            outline: none;
            font-family: 'Inter', sans-serif;
            font-size: 14px;
            font-weight: 500;
            line-height: 1.5;
            color: #262626;
            resize: none;
            min-height: 24px;
            max-height: 120px;
            overflow-y: auto;
            padding: 0;
            margin: 0;
            width: 100%;
            box-sizing: border-box;
        }

        .message-textarea::placeholder {
            color: #8c8c8c;
            font-weight: 400;
        }

        .send-button {
            width: 48px;
            height: 48px;
            background: #059669;
            border: none;
            border-radius: 50%;
            cursor: pointer;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2px 4px rgba(5, 150, 105, 0.2);
            flex-shrink: 0;
        }

        .send-button:hover:not(:disabled) {
            background: #047857;
            transform: translateY(-1px);
            box-shadow: 0 4px 8px rgba(5, 150, 105, 0.3);
        }

        .send-button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        .input-info-text {
            position: absolute;
            left: 16px;
            bottom: 80px;
            color: #8C8C8C;
            font-size: 12px;
            font-family: 'Inter', sans-serif;
            font-weight: 400;
            display: flex;
            align-items: center;
            gap: 4px;
            pointer-events: none;
        }

        .info-icon {
            color: #BFBFBF;
            font-size: 10px;
        }

        .info-text {
            color: #8C8C8C;
        }

        .input-wrapper {
            width: 100%;
            display: flex;
            justify-content: center;
            padding: 0 24px;
            box-sizing: border-box;
            position: relative;
        }

        .messages-container {
            flex: 1;
            overflow-y: auto;
            padding: 24px;
            min-height: 0;
            position: relative;
        }

   .messages-container::before {
    content: '';
    position: absolute;
    width: 300px;
    height: 200px;
    background: radial-gradient(
        circle,
        rgba(5, 150, 105, 0.6) 0%,
        rgba(5, 150, 105, 0.4) 30%,
        rgba(5, 150, 105, 0.2) 50%,
        transparent 70%
    );
    border-radius: 50%;
    filter: blur(60px);
    opacity: 0;
    top: 20%; 
    left: 50%;
    transform: translateX(-50%);
    z-index: 0;
    pointer-events: none;
    transition: opacity 0.5s ease;
}

        .messages-container:has(> :nth-child(2))::before {
            opacity: 0;
        }

        .messages-container:has(.message-wrapper:only-child)::before {
            opacity: 0.8;
            animation: floatGreen 8s ease-in-out infinite;
        }

        @keyframes floatGreen {
            0%, 100% {
                transform: translateX(-50%) scale(1);
            }
            50% {
                transform: translateX(-50%) scale(1.05);
            }
        }

        .message-wrapper {
            position: relative;
            z-index: 1;
        }

        .messages-container::-webkit-scrollbar {
            display: none;
        }

        .main-container {
            overflow: hidden;
            max-width: 100%;
            height: 100vh;
        }

        .message-wrapper {
            margin-bottom: 24px;
            display: flex;
            flex-direction: column;
        }

        .user-message-wrapper {
            align-items: flex-end;
        }

        .assistant-message-wrapper {
            align-items: flex-start;
        }
        
        .message-content {
            display: flex;
            gap: 12px;
            max-width: 80%;
            align-items: flex-start;
        }
        
        .user-message {
            justify-content: flex-end;
        }

        .assistant-message {
            justify-content: flex-start;
        }

        .message-avatar {
            flex-shrink: 0;
            margin-top: 0px;
            width: 40px;
            height: 40px;
            border-radius: 20px;
            overflow: hidden;
            display: flex;
            align-items: center;
            justifyContent: center;
            background: #F0F0F0;
            boxShadow: inset 4px 0 4px 0 rgba(0, 0, 0, 0.25);
        }

        .user-message-avatar {
            background: #059669;
            order: 1;
            margin-top: 8px;
        }

        .avatar-image-in-message {
            width: '100%';
            height: '100%';
            object-fit: 'cover';
        }

        .avatar-initials-in-message {
            font-size: 14px;
            font-weight: 600;
            color: #595959;
        }

        .user-avatar-initials {
            color: white;
        }

        .message-bubble-container {
            max-width: calc(100% - 52px);
            margin-top: 0px;
        }

        .user-message-bubble {
            background: transparent;
            color: #262626;
            padding: 0;
            border-radius: 0;
            max-width: 100%;
            order: 0;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
        }

        .assistant-message-bubble {
            background: transparent;
            color: #262626;
            padding: 0;
            border-radius: 0;
            max-width: 100%;
            border: none;
        }

        .assistant-content {
            font-size: 14px;
            line-height: 1.5;
            color: #262626;
            padding-top: 4px;
        }
        
        .welcome-message {
            font-size: 14px;
            line-height: 1.5;
            color: #262626;
        }

        .user-message-content {
            background: #F5F5F5;
            color: #262626;
            padding: 12px 16px;
            border-radius: 16px;
            width: fit-content;
            max-width: 100%;
            margin-top: 8px;
        }

        .attached-file-preview {
            width: 100%;
            margin-top: 12px;
        }

        .file-preview-container {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: white;
            border: 1px solid #D9D9D9;
            border-radius: 12px;
            width: fit-content;
            max-width: 100%;
        }

        .file-message-container {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: white;
            border: 1px solid #D9D9D9;
            border-radius: 12px;
            margin-bottom: 8px;
            width: fit-content;
            max-width: 100%;
        }

        .file-icon-new {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .file-details-new {
            flex: 1;
            min-width: 0;
        }

        .file-name-new {
            color: #374151;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .file-size-new {
            color: #A1A1AA;
            font-size: 12px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            margin-top: 2px;
        }

        .file-remove-btn-new {
            flex-shrink: 0;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 4px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #262626;
            transition: all 0.2s ease;
            border-radius: 4px;
        }

        .grouped-conversations {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }

        .conversation-group {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .group-header {
            padding: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: pointer;
            user-select: none;
        }

        .group-header:hover {
            background: #FCFCFC;
            border-radius: 8px;
        }

        .group-title {
            color: #8C8C8C;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
        }

        .group-toggle-btn {
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #595959;
            transition: transform 0.2s ease;
        }

        .group-items {
            display: flex;
            flex-direction: column;
            gap: 8px;
            padding-left: 0;
        }

        .conversation-item-new {
            padding: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            cursor: pointer;
            border-radius: 8px;
            background: transparent;
            transition: all 0.2s ease;
        }

        .conversation-item-new:hover {
            background: #F0F9FF;
        }

        .conversation-item-content {
            flex: 1;
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        .conversation-indicator {
            width: 8px;
            height: 8px;
            background: #059669;
            flex-shrink: 0;
            border-radius: 50%;
        }

        .conversation-title-text {
            flex: 1;
            color: #595959;
            font-size: 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .conversation-menu-button {
            width: 20px;
            height: 20px;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 3px;
            position: relative;
        }

        .menu-dot {
            width: 1.67px;
            height: 1.67px;
            border-radius: 50%;
            background: #BFBFBF;
            border: 2px solid #BFBFBF;
        }

        .history-menu {
            position: absolute;
            right: 0;
            top: 100%;
            margin-top: 4px;
            z-index: 50;
            display: inline-flex;
            padding: 6px;
            flex-direction: column;
            align-items: flex-start;
            gap: 2px;
            border-radius: 8px;
            border: 0.7px solid #D9D9D9;
            background: #FFF;
            box-shadow: 0 2px 6px 0 rgba(0, 0, 0, 0.06);
            min-width: 140px;
        }

        .menu-delete-btn {
            width: 100%;
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 4px 6px;
            border-radius: 4px;
            background: transparent;
            border: none;
            cursor: pointer;
            transition: all 0.2s ease;
        }

        .delete-text {
            color: #D02B23;
            font-size: 12px;
            font-family: 'Inter', sans-serif;
            font-weight: 500;
            white-space: nowrap;
        }

        .menu-delete-btn:hover {
            background: #FEF2F2;
        }

        @keyframes spin {
            from {
                transform: rotate(0deg);
            }
            to {
                transform: rotate(360deg);
            }
        }

        .animate-spin {
            animation: spin 1s linear infinite;
        }

        /* BOUTON HISTORIQUE À DROITE - SANS BOX */
        .floating-history-button {
            position: absolute;
            right: 24px;
            top: 35px;
            z-index: 30;
            width: 48px;
            height: 48px;
            background: transparent !important;
            border: none !important;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: none !important;
        }

        .floating-history-button:hover {
            background: rgba(245, 245, 245, 0.8) !important;
            transform: translateY(-2px);
        }

        .floating-history-button:active {
            transform: translateY(0);
        }

        /* BOUTON NOUVELLE CONVERSATION À DROITE */
        .floating-new-conversation-button {
            position: absolute;
            right: 80px;
            top: 35px;
            z-index: 30;
            width: 48px;
            height: 48px;
            background: transparent !important;
            border: none !important;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: none !important;
        }

        .floating-new-conversation-button:hover {
            background: rgba(245, 245, 245, 0.8) !important;
            transform: translateY(-2px);
        }

        .floating-new-conversation-button:active {
            transform: translateY(0);
        }
        
        .history-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.3);
            z-index: 35;
            display: ${showHistorySidebar ? 'block' : 'none'};
        }

        .messages-container:has(.message-wrapper:only-child) {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 60vh;
        }

        .messages-container:has(.message-wrapper:only-child) .message-wrapper {
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 60vh;
            margin-bottom: 0;
        }

        .messages-container:has(.message-wrapper:only-child) .message-content {
            flex-direction: column;
            align-items: center;
            text-align: center;
            max-width: 100%;
        }

        .messages-container:has(.message-wrapper:only-child) 
        .message-bubble-container {
            max-width: 600px;
            margin-top: -20px;
            display: flex;
            justify-content: center;
        }

        .messages-container:has(.message-wrapper:only-child) 
        .message-avatar {
            margin-bottom: 16px;
        }

        .messages-container:has(.message-wrapper:only-child) .assistant-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            padding-top: 20px;
        }

        .conversations-scroll:empty {
            overflow-y: hidden;
        }

        .messages-container::-webkit-scrollbar,
        .conversations-scroll::-webkit-scrollbar {
            width: 4px;
        }

        .messages-container::-webkit-scrollbar-track,
        .conversations-scroll::-webkit-scrollbar-track {
            background: #f1f1f1;
            border-radius: 2px;
        }

        .messages-container::-webkit-scrollbar-thumb,
        .conversations-scroll::-webkit-scrollbar-thumb {
            background: #c1c1c1;
            border-radius: 2px;
        }

        .messages-container::-webkit-scrollbar-thumb:hover,
        .conversations-scroll::-webkit-scrollbar-thumb:hover {
            background: #a1a1a1;
        }

        .bg-emerald-50 {
            background-color: rgb(240 253 244);
        }

        .text-emerald-700 {
            color: rgb(4 120 87);
        }

        .text-emerald-800 {
            color: rgb(6 95 70);
        }

        .border-emerald-300 {
            border-color: rgb(110 231 183);
        }

        .text-emerald-800 {
            color: rgb(6 95 70);
        }

        .bg-emerald-600 {
            background-color: rgb(5 150 105);
        }

        .hover\\:bg-emerald-700:hover {
            background-color: rgb(4 120 87);
        }

        /* Style pour le loader dans la zone de sortie */
        .typing-loader {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 12px 16px;
            background: #f8fafc;
            border-radius: 16px;
            border: 1px solid #e2e8f0;
            margin-top: 8px;
        }

        .typing-dots {
            display: flex;
            gap: 4px;
        }

        .typing-dot {
            width: 8px;
            height: 8px;
            background: #059669;
            border-radius: 50%;
            animation: typing-dot 1.4s infinite ease-in-out both;
        }

        .typing-dot:nth-child(1) {
            animation-delay: -0.32s;
        }

        .typing-dot:nth-child(2) {
            animation-delay: -0.16s;
        }

        @keyframes typing-dot {
            0%, 80%, 100% {
                transform: scale(0);
                opacity: 0.5;
            }
            40% {
                transform: scale(1);
                opacity: 1;
            }
        }

        /* Styles pour le loader d'avatar utilisateur */
        .avatar-loader-overlay {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(5, 150, 105, 0.7);
            border-radius: 50%;
        }

        .avatar-image-in-message.opacity-30 {
            opacity: 0.3;
        }

        .avatar-initials-in-message.opacity-30 {
            opacity: 0.3;
        }

        .avatar-loading-spinner {
            width: 20px;
            height: 20px;
            border: 2px solid rgba(255, 255, 255, 0.3);
            border-radius: 50%;
            border-top-color: white;
            animation: spin 0.8s linear infinite;
        }

        /* Styles pour l'écran d'accueil */
        .welcome-screen {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-height: 60vh;
            text-align: center;
        }

        .welcome-glow {
            position: absolute;
            width: 600px;
            height: 300px;
            background: radial-gradient(
                ellipse,
                rgba(5, 150, 105, 0.8) 0%,
                rgba(5, 150, 105, 0.6) 20%,
                rgba(5, 150, 105, 0.4) 40%,
                rgba(5, 150, 105, 0.2) 60%,
                transparent 80%
            );
            filter: blur(80px);
            opacity: 1;
            top: 40%;
            left: 50%;
            transform: translate(-50%, -50%);
            z-index: 0;
            pointer-events: none;
        }

        .welcome-avatar-container {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 48px;
        }

        .welcome-avatar {
            position: relative;
            z-index: 10;
            width: 64px;
            height: 64px;
            border-radius: 32px;
            background: #007C9F;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 4px 20px rgba(0, 124, 159, 0.3);
        }

        .welcome-title {
            font-size: 24px;
            font-weight: 600;
            color: #262626;
            margin-bottom: 8px;
        }

        .welcome-subtitle {
            font-size: 16px;
            color: #595959;
            margin-bottom: 48px;
        }

        .quick-actions-container {
            width: 100%;
            max-width: 600px;
        }

        /* RAG Sources */
        .rag-sources-container {
            margin-top: 16px;
            padding-top: 12px;
            border-top: 1px solid #E5E7EB;
        }

        .rag-sources-label {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 12px;
            font-weight: 600;
            color: #6B7280;
            margin-bottom: 8px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }

        .rag-sources-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }

        .rag-source-chip {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            background: #F0FDF4;
            border: 1px solid #BBF7D0;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 500;
            color: #166534;
            font-family: 'Inter', sans-serif;
            transition: all 0.2s ease;
            cursor: default;
        }

        .rag-source-chip:hover {
            background: #DCFCE7;
            border-color: #86EFAC;
        }

        .rag-source-chip svg {
            flex-shrink: 0;
            color: #059669;
        }
    `;

    return (
        <div className="main-container">
            <style>{styles}</style>

            {/* Notification */}
            {notification && (
                <div className={`fixed top-24 right-6 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-xl border-2 animate-in slide-in-from-top-4 duration-300 ${notification.type === "success"
                    ? "bg-emerald-50/95 border-emerald-300 text-emerald-800"
                    : "bg-red-50/95 border-red-300 text-red-800"
                }`}>
                    {notification.type === "success" ? (
                        <CheckCircle className="w-5 h-5 flex-shrink-0" />
                    ) : (
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    )}
                    <span className="font-medium text-sm">{notification.message}</span>
                    <button
                        onClick={() => setNotification(null)}
                        className="ml-2 hover:opacity-70 transition-opacity"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div className="conversations-container">
                {/* Bouton Nouvelle Conversation à côté du bouton Historique */}
                <button
                    className="floating-new-conversation-button"
                    onClick={createNewSession}
                    title={t.newConversation}
                >
                    <Plus size={24} color="#595959" />
                </button>

                {/* Bouton flottant pour ouvrir l'historique */}
                <button
                    className="floating-history-button"
                    onClick={() => setShowHistorySidebar(!showHistorySidebar)}
                    title={t.history}
                >
                    <History size={24} color="#595959" />
                </button>

                {/* Overlay pour fermer l'historique en cliquant à côté */}
                {showHistorySidebar && (
                    <div
                        className="history-overlay"
                        onClick={() => setShowHistorySidebar(false)}
                    />
                )}

                {/* SIDEBAR HISTORIQUE */}
                <div className="conversations-sidebar-new">
                    {/* Header */}
                    <div className="sidebar-header">
                        <div className="sidebar-tab-group">
                            <button
                                onClick={() => setActiveSidebarTab('history')}
                                className={`sidebar-tab-btn ${activeSidebarTab === 'history' ? 'active' : ''}`}
                            >
                                <div className="flex items-center gap-2">
                                    <History size={16} />
                                    {t.history}
                                </div>
                            </button>
                            <button
                                onClick={() => setActiveSidebarTab('knowledge')}
                                className={`sidebar-tab-btn ${activeSidebarTab === 'knowledge' ? 'active' : ''}`}
                            >
                                <div className="flex items-center gap-2">
                                    <FileText size={16} />
                                    {t.knowledgeBase}
                                </div>
                            </button>
                        </div>
                        <div className="relative" id="history-menu-container">
                            <button
                                className="p-1 hover:bg-gray-100 rounded transition-colors"
                                onClick={() => setShowHistoryMenu(!showHistoryMenu)}
                            >
                                <ThreeDotsIcon />
                            </button>

                            {/* Menu déroulant */}
                            {showHistoryMenu && (
                                <div className="history-menu">
                                    <button
                                        onClick={deleteAllConversations}
                                        className="menu-delete-btn"
                                    >
                                        <Trash2 size={16} color="#D02B23" />
                                        <span className="delete-text">{t.deleteAllConversations}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    <div className="sidebar-content">
                        {/* Search (Global for both tabs) */}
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

                        {activeSidebarTab === 'history' ? (
                            <>
                                {/* Bouton Nouvelle Conversation */}
                                <button
                                    type="button"
                                    className="new-conversation-button"
                                    onClick={() => loadSession("new")}
                                >
                                    <Plus size={20} strokeWidth={2.5} />
                                    <span>{t.newConversation}</span>
                                </button>

                                {/* Conversations List */}
                                <div className="conversations-scroll">
                                    {sessions.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center gap-2 py-10">
                                            <div className="text-lg font-medium text-[#595959]">
                                                {t.noConversations}
                                            </div>
                                            <div
                                                className="text-[16px] font-medium text-[#BFBFBF] text-center max-w-[298px]"
                                                dangerouslySetInnerHTML={{ __html: t.startConversation }}
                                            />
                                        </div>
                                    ) : (
                                        <div className="grouped-conversations">
                                            {groupedSessions.map(([groupName, groupSessions]) => {
                                                const isExpanded = expandedGroups.has(groupName);

                                                return (
                                                    <div key={groupName} className="conversation-group">
                                                        <div
                                                            className="group-header"
                                                            onClick={() => toggleGroup(groupName)}
                                                        >
                                                            <span className="group-title">{groupName}</span>
                                                            <button type="button" className="group-toggle-btn">
                                                                {isExpanded ? (
                                                                    <ChevronDown size={18} />
                                                                ) : (
                                                                    <ChevronRight size={18} />
                                                                )}
                                                            </button>
                                                        </div>
                                                        {isExpanded && (
                                                            <div className="group-items">
                                                                {groupSessions.map(session => (
                                                                    <ConversationItem
                                                                        key={session.id}
                                                                        session={session}
                                                                        isActive={sessionId === session.id}
                                                                        onSelect={() => loadSession(session.id)}
                                                                        onDelete={(e: React.MouseEvent) => deleteSession(session.id, e)}
                                                                        noTitleText={t.noTitle}
                                                                    />
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <>
                                {/* Knowledge Base List */}
                                <div className="conversations-scroll pt-2">
                                    {isLoadingRag ? (
                                        <div className="flex items-center justify-center py-10">
                                            <Loader2 className="animate-spin text-[#059669]" />
                                        </div>
                                    ) : ragDocs.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-10 text-[#8C8C8C]">
                                            <FileText size={48} className="opacity-20 mb-4" />
                                            <p>{t.noDocuments}</p>
                                        </div>
                                    ) : (
                                        ragDocs
                                            .filter((doc: RagDocument) => doc.filename.toLowerCase().includes(searchQuery.toLowerCase()))
                                            .map((doc: RagDocument, idx: number) => (
                                                <KnowledgeDocItem
                                                    key={idx}
                                                    doc={doc}
                                                    onDelete={(e) => handleDeleteRagDoc(doc.filename, e)}
                                                />
                                            ))
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* CONTENEUR DROITE */}
                <div className="flex-1 h-full relative">
                    {/* ZONE CHAT PRINCIPALE */}
                    <div className="chat-area">
                        {/* HEADER du chat principal */}
                        <div className="p-6 border-b border-[#F0F0F0] flex-shrink-0">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="text-xl font-semibold text-[#262626]">
                                        {t.agentTitle}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 bg-[#10B981] rounded-full"></div>
                                        <div className="text-[16px] font-medium text-[#8C8C8C]">
                                            {t.ragActive}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* ZONE MESSAGES */}
                        <div className="messages-container" ref={messagesEndRef}>
                            {showWelcomeScreen ? (
                                /* ÉCRAN D'ACCUEIL AVEC CARTES D'ACTIONS RAPIDES */
                                <div className="welcome-screen">
                                    <div className="welcome-glow"></div>

                                    <div className="welcome-avatar-container">
                                        <div className="welcome-avatar">
                                            <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 38 38" fill="none">
                                                <g clipPath="url(#clip0_1434_3452)">
                                                    <path d="M14.25 19V12.6667" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                                                          strokeLinejoin="round" />
                                                    <path d="M23.75 19V15.8333" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                                                          strokeLinejoin="round" />
                                                    <path d="M19 19V17.4167" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                                                          strokeLinejoin="round" />
                                                    <path d="M4.75 6.33334H33.25" stroke="white" strokeWidth="2" strokeLinecap="round"
                                                          strokeLinejoin="round" />
                                                    <path
                                                        d="M6.33337 6.33334V22.1667C6.33337 23.0065 6.667 23.812 7.26087 24.4058C7.85473 24.9997 8.66019 25.3333 9.50004 25.3333H28.5C29.3399 25.3333 30.1453 24.9997 30.7392 24.4058C31.3331 23.812 31.6667 23.0065 31.6667 22.1667V6.33334"
                                                        stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                                    <path d="M19 25.3333V31.6667" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                                                          strokeLinejoin="round" />
                                                    <path d="M14.25 31.6667H23.75" stroke="white" strokeWidth="2.5" strokeLinecap="round"
                                                          strokeLinejoin="round" />
                                                </g>
                                                <defs>
                                                    <clipPath id="clip0_1434_3452">
                                                        <rect width="38" height="38" fill="white" />
                                                    </clipPath>
                                                </defs>
                                            </svg>
                                        </div>
                                    </div>

                                    <h2 className="welcome-title">
                                        {t.welcomeTitle}
                                    </h2>
                                    <p className="welcome-subtitle">{t.welcomeSubtitle}</p>

                                    <div className="quick-actions-container">
                                        <QuickActionCards
                                            onActionClick={handleQuickAction}
                                            riskLabel={t.quickActionRiskLabel}
                                            riskPrompt={t.quickActionRiskPrompt}
                                            auditLabel={t.quickActionAuditLabel}
                                            auditPrompt={t.quickActionAuditPrompt}
                                        />
                                    </div>
                                </div>
                            ) : (
                                /* MESSAGES NORMAUX */
                                <div className="messages-inner">
                                    <div className="space-y-6 pb-4">
                                        {messages.map((msg, i) => {
                                            const pdfLink = msg.pdfUrl || extractPdfUrlFromContent(msg.content);
                                            const chartInfo = msg.content ? detectChartData(msg.content) : null;
                                            const isFirstMessage = i === 0;
                                            const isLastMessage = i === messages.length - 1;
                                            const isFirstUserMsgAndThinking = isFirstUserMessage && (thinking || streaming) && msg.role === "user" && isLastMessage;

                                        return (
                                            <div
                                                key={i}
                                                className={`message-wrapper ${msg.role === "user" ? "user-message-wrapper" : "assistant-message-wrapper"}`}
                                            >
                                                <div className={`message-content ${msg.role === "user" ? "user-message" : "assistant-message"}`}>
                                                    {/* Avatar */}
                                                    <div className={`message-avatar ${msg.role === "user" ? "user-message-avatar" : ""}`}>
                                                        {msg.role === "user" ? (
                                                            <>
                                                                {/* Afficher le loader pour le premier message utilisateur en cours d'envoi */}
                                                                {isFirstUserMsgAndThinking ? (
                                                                    <div className="relative w-full h-full flex items-center justify-center">
                                                                        <div className="avatar-loader-overlay">
                                                                            <div className="avatar-loading-spinner"></div>
                                                                        </div>
                                                                    ) : (
                                                                        <UserAvatar profileImage={profileImage} initials={getInitialsFromName()} />
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <FinanceAgentAvatar />
                                                            )}
                                                        </div>

                                                        {/* Message */}
                                                        <div className="message-bubble-container">
                                                            {msg.role === "user" ? (
                                                                <div className="user-message-bubble">
                                                                    {msg.file && (
                                                                        renderFileInMessage(msg.file.name, msg.file.size)
                                                                    )}
                                                                    {msg.content && (
                                                                        <div className="user-message-content">
                                                                            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <div className="assistant-message-bubble">
                                                                    <div className="assistant-content">
                                                                        {/* Afficher le loader si c'est le dernier message et le bot est en train de réfléchir ou de streamer sans contenu encore */}
                                                                        {(thinking || (streaming && !msg.content)) && isLastMessage ? (
                                                                            <div className="typing-loader">
                                                                                <div className="typing-dots">
                                                                                    <div className="typing-dot"></div>
                                                                                    <div className="typing-dot"></div>
                                                                                    <div className="typing-dot"></div>
                                                                                </div>
                                                                                <span className="text-sm text-gray-600 ml-2">
                                                                                    {t.thinking}
                                                                                </span>
                                                                            </div>
                                                                        ) : (
                                                                            <>
                                                                                {(() => {
                                                                                    if (chartInfo) {
                                                                                        const textWithoutChart = msg.content?.replace(/```json[\s\S]*?```/gi, '').trim() || '';
                                                                                        return (
                                                                                            <>
                                                                                                {textWithoutChart && (
                                                                                                    <ReactMarkdown
                                                                                                        remarkPlugins={[remarkGfm]}
                                                                                                        components={{
                                                                                                            code: renderCodeBlock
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
                                                                                                code: renderCodeBlock
                                                                                            }}
                                                                                        >
                                                                                            {msg.content?.replace(/\[.*\]\(https?:\/\/[^\s)]+\.pdf[^\s)]*\)/gi, '') || ''}
                                                                                        </ReactMarkdown>
                                                                                    );
                                                                                })()}
                                                                            </>
                                                                        )}

                                                                        {msg.kpis && !isFirstMessage && (
                                                                            <div className="mt-4 pt-4 border-t border-gray-200">
                                                                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                                                                    {Object.entries(msg.kpis).map(([k, v]) => {
                                                                                        const formatValue = (val: any) => {
                                                                                            if (typeof val !== "number") return val;

                                                                                            if (k.toLowerCase().includes("percent")) {
                                                                                                return `${val.toFixed(1)}%`;
                                                                                            }

                                                                                            if (k.toLowerCase().includes("year")) {
                                                                                                return val.toString();
                                                                                            }

                                                                                            // Abbreviate large numbers
                                                                                            const absVal = Math.abs(val);
                                                                                            if (absVal >= 1.0e+9) {
                                                                                                return (val / 1.0e+9).toFixed(2) + "B";
                                                                                            }
                                                                                            if (absVal >= 1.0e+6) {
                                                                                                return (val / 1.0e+6).toFixed(2) + "M";
                                                                                            }
                                                                                            if (absVal >= 1.0e+3) {
                                                                                                return (val / 1.0e+3).toFixed(1) + "k";
                                                                                            }

                                                                                            return val.toLocaleString();
                                                                                        };
                                                                                        return (
                                                                                            <div key={k} className="bg-emerald-50 rounded-xl p-3 text-center">
                                                                                                <p className="text-xs text-emerald-700 truncate" title={k.replace(/_/g, " ")}>
                                                                                                    {k.replace(/_/g, " ")}
                                                                                                </p>
                                                                                                <p className="text-lg font-bold text-emerald-800">
                                                                                                    {formatValue(v)}
                                                                                                </p>
                                                                                            </div>
                                                                                        );
                                                                                    })}
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        {msg.charts && !isFirstMessage && msg.charts.length > 0 && (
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

                                                                        {msg.sources && msg.sources.length > 0 && (
                                                                            <div className="rag-sources-container">
                                                                                <div className="rag-sources-label">
                                                                                    <FileText size={14} />
                                                                                    <span>Sources</span>
                                                                                </div>
                                                                                <div className="rag-sources-chips">
                                                                                    {msg.sources.map((src, idx) => (
                                                                                        <div key={idx} className="rag-source-chip">
                                                                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                                                                                <polyline points="14 2 14 8 20 8"></polyline>
                                                                                            </svg>
                                                                                            <span>{src.filename}</span>
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        {pdfLink && !isFirstMessage && (
                                                                            <div className="mt-4 pt-4 border-t border-gray-200 text-center">
                                                                                <button onClick={() => handleDownload(pdfLink, t.reportFilename(new Date().toISOString().split('T')[0]), msg.kpis)}
                                                                                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition">
                                                                                    <Download size={18} /> {t.downloadReportLabel}
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <>
                                                                        {profileImage ? (
                                                                            <img
                                                                                src={profileImage}
                                                                                alt={t.profileAlt}
                                                                                className="avatar-image-in-message"
                                                                            />
                                                                        ) : (
                                                                            <div className="avatar-initials-in-message user-avatar-initials">
                                                                                {getInitialsFromName()}
                                                                            </div>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </>
                                                        ) : (
                                                            <FinanceAgentAvatar />
                                                        )}
                                                    </div>

                                                    {/* Message */}
                                                    <div className="message-bubble-container">
                                                        {msg.role === "user" ? (
                                                            <div className="user-message-bubble">
                                                                {msg.file && (
                                                                    renderFileInMessage(msg.file.name, msg.file.size)
                                                                )}
                                                                {msg.content && (
                                                                    <div className="user-message-content">
                                                                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div className="assistant-message-bubble">
                                                                <div className="assistant-content">
                                                                    {/* Afficher le loader si c'est le dernier message et le bot est en train de réfléchir */}
                                                                    {thinking && isLastMessage ? (
                                                                        <div className="typing-loader">
                                                                            <div className="typing-dots">
                                                                                <div className="typing-dot"></div>
                                                                                <div className="typing-dot"></div>
                                                                                <div className="typing-dot"></div>
                                                                            </div>
                                                                            <span className="text-sm text-gray-600 ml-2">
                                                                                {t.thinking}
                                                                            </span>
                                                                        </div>
                                                                    ) : (
                                                                        <>
                                                                            {(() => {
                                                                                if (chartInfo) {
                                                                                    const textWithoutChart = msg.content?.replace(/```json[\s\S]*?```/gi, '').trim() || '';
                                                                                    return (
                                                                                        <>
                                                                                            {textWithoutChart && (
                                                                                                <ReactMarkdown
                                                                                                    remarkPlugins={[remarkGfm]}
                                                                                                    components={{
                                                                                                        code: renderCodeBlock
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
                                                                                            code: renderCodeBlock
                                                                                        }}
                                                                                    >
                                                                                        {msg.content?.replace(/\[.*\]\(https?:\/\/[^\s)]+\.pdf[^\s)]*\)/gi, '') || ''}
                                                                                    </ReactMarkdown>
                                                                                );
                                                                            })()}
                                                                        </>
                                                                    )}

                                                                    {msg.kpis && !isFirstMessage && (
                                                                        <div className="mt-4 pt-4 border-t border-gray-200">
                                                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                                                                {Object.entries(msg.kpis).map(([k, v]) => (
                                                                                    <div key={k} className="bg-emerald-50 rounded-xl p-3 text-center">
                                                                                        <p className="text-xs text-emerald-700 truncate">{k.replace(/_/g, " ")}</p>
                                                                                        <p className="text-lg font-bold text-emerald-800">
                                                                                            {typeof v === "number" ? (k.includes("percent") ? `${v.toFixed(1)}%` : v.toLocaleString()) : v}
                                                                                        </p>
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {msg.charts && !isFirstMessage && msg.charts.length > 0 && (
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

                                                                    {pdfLink && !isFirstMessage && (
                                                                        <div className="mt-4 pt-4 border-t border-gray-200 text-center">
                                                                            <button onClick={() => handleDownload(pdfLink, t.reportFilename(new Date().toISOString().split('T')[0]), msg.kpis)}
                                                                                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition">
                                                                                <Download size={18} /> {t.downloadReportLabel}
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {uploading && (
                                        <div className="flex justify-start">
                                            <div className="bg-gray-50 border border-gray-200 rounded-2xl px-6 py-4">
                                                <div className="flex items-center gap-4">
                                                    <div className="flex space-x-2">
                                                        {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                                                    </div>
                                                    <span className="text-gray-600">
                                                        {t.processing}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* INPUT - ZONE DE TEXTE IDENTIQUE */}
                        <div className="message-input-container">
                            <div className="input-content">
                                <div className="input-left-section">
                                    {/* Bouton Attacher fichier */}
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="file-attach-button"
                                        title={t.attachFileTitle}
                                        disabled={uploading}
                                    >
                                        {uploading ? <Loader2 className="animate-spin w-5 h-5 text-[#595959]" /> : <Paperclip className="w-5 h-5 text-[#595959]" />}
                                    </button>

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        className="hidden"
                                        accept=".xlsx,.xls,.csv"
                                        onChange={handleFileChange}
                                    />

                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        onKeyPress={handleKeyPress}
                                        placeholder={t.placeholder}
                                        className="message-textarea"
                                        rows={1}
                                    />
                                </div>

                                <button
                                    onClick={sendMessage}
                                    disabled={uploading || thinking || (!input.trim() && !file)}
                                    className="send-button"
                                    title={t.sendMessageTitle}
                                >
                                    {uploading || thinking ? (
                                        <Loader2 className="w-5 h-5 animate-spin text-white" />
                                    ) : (
                                        <Send className="w-5 h-5 text-white" />
                                    )}
                                </button>
                            </div>

                            {/* Afficher le fichier attaché dans l'input AVANT envoi */}
                            {file && (
                                <div className="attached-file-preview">
                                    <div className="file-preview-container">
                                        <div className="file-icon-new">
                                            <FileSpreadsheet className="text-emerald-600" size={24} />
                                        </div>
                                        <div className="file-details-new">
                                            <div className="file-name-new">{truncateFileName(file.name, 25)}</div>
                                            <div className="file-size-new">{(file.size / 1024 / 1024).toFixed(1)} {t.mb}</div>
                                        </div>
                                        <button
                                            className="file-remove-btn-new"
                                            onClick={resetFileInput}
                                            title={t.removeFileTitle}
                                        >
                                            <XIcon />
                                        </button>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* INPUT WRAPPER - Centered like messages */}
                        <div className="input-wrapper">
                            <div className="message-input-container">
                                <div className="input-content">
                                    <div className="input-left-section">
                                        {/* Bouton Attacher fichier */}
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="file-attach-button"
                                            title={t.attachFileTitle}
                                            disabled={uploading}
                                        >
                                            {uploading ? <Loader2 className="animate-spin w-5 h-5 text-[#595959]" /> : <Paperclip className="w-5 h-5 text-[#595959]" />}
                                        </button>

                                        <button
                                            onClick={() => pdfInputRef.current?.click()}
                                            className="file-attach-button"
                                            title={t.attachPdfTitle}
                                            disabled={uploadingPdf}
                                        >
                                            {uploadingPdf ? <Loader2 className="animate-spin w-5 h-5 text-[#595959]" /> : <FileText className="w-5 h-5 text-[#595959]" />}
                                        </button>

                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            className="hidden"
                                            accept=".xlsx,.xls,.csv"
                                            onChange={handleFileChange}
                                        />

                                        <input
                                            ref={pdfInputRef}
                                            type="file"
                                            className="hidden"
                                            accept=".pdf"
                                            onChange={handlePdfFileChange}
                                        />

                                        <textarea
                                            ref={textareaRef}
                                            value={input}
                                            onChange={(e) => setInput(e.target.value)}
                                            onKeyPress={handleKeyPress}
                                            placeholder={t.placeholder}
                                            className="message-textarea"
                                            rows={1}
                                        />
                                    </div>

                                    <button
                                        onClick={sendMessage}
                                        disabled={uploading || thinking || (!input.trim() && !file)}
                                        className="send-button"
                                        title={t.sendMessageTitle}
                                    >
                                        {uploading || thinking ? (
                                            <Loader2 className="w-5 h-5 animate-spin text-white" />
                                        ) : (
                                            <Send className="w-5 h-5 text-white" />
                                        )}
                                    </button>
                                </div>

                                {/* Afficher le fichier attaché dans l'input AVANT envoi */}
                                {file && (
                                    <div className="attached-file-preview">
                                        <div className="file-preview-container">
                                            <div className="file-icon-new">
                                                <FileSpreadsheet className="text-emerald-600" size={24} />
                                            </div>
                                            <div className="file-details-new">
                                                <div className="file-name-new">{truncateFileName(file.name, 25)}</div>
                                                <div className="file-size-new">{(file.size / 1024 / 1024).toFixed(1)} {t.mb}</div>
                                            </div>
                                            <button
                                                className="file-remove-btn-new"
                                                onClick={resetFileInput}
                                                title={t.removeFileTitle}
                                            >
                                                <XIcon />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* TEXTE D'INFORMATION EN BAS */}
                            <div className="input-info-text">
                                <span className="info-icon">ⓘ</span>
                                <span className="info-text">{t.formatAccepted} | {t.pdfFormatAccepted}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
