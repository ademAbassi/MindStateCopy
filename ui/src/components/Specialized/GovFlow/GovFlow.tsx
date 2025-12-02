// src/components/Specialized/GovFlow/GovFlow.tsx

import React, { useState, useRef, useEffect } from "react";
import {
    FiSend,
    FiPaperclip,
    FiFileText,
    FiPlus,
    FiMenu,
    FiCheckCircle,
    FiAlertTriangle,
    FiDownload,
    FiCalendar,
    FiPercent,
    FiTrendingUp,
    FiMessageSquare,
    FiClock,
    FiUser
} from "react-icons/fi";
import { format } from "date-fns";

interface Message {
    id: string;
    text: string;
    sender: "user" | "ai" | "system";
    timestamp: Date;
    files?: string[];
    analysis?: {
        anomalies?: number;
        compliance?: number;
        suggestions?: string[];
        type?: "vat" | "corporate_tax" | "payroll" | "customs";
    };
}

interface TaxFile {
    id: string;
    name: string;
    type: "IS" | "VAT" | "CVAE" | "DAS2" | "PAYROLL" | "CUSTOMS";
    company: string;
    fiscalYear: number;
    status: "processing" | "validated" | "anomalies" | "archived";
    submissionDate: Date;
    complianceRate: number;
    amount?: number;
    messageHistory?: Message[]; // Historique des messages pour ce fichier
}

interface ChatHistoryItem {
    id: string;
    title: string;
    preview: string;
    timestamp: Date;
    fileId?: string;
    unread?: boolean;
}

export default function GovFlow() {
    const [messages, setMessages] = useState<Message[]>([
        {
            id: "1",
            text: "Welcome to GovFlow Tax Assistant. I can help you with:\n• VAT declarations & control\n• Corporate tax calculations (IS)\n• Payroll tax compliance\n• Customs duties analysis\n• Tax credit optimization\n\nUpload your documents or ask me a question.",
            sender: "ai",
            timestamp: new Date(),
        }
    ]);
    const [input, setInput] = useState("");
    const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<"chat" | "files" | "history">("chat");

    // Initialisation des fichiers avec historique
    const [taxFiles, setTaxFiles] = useState<TaxFile[]>([
        {
            id: "12345",
            name: "SARL Dupont - Annual VAT 2024",
            type: "VAT",
            company: "SARL Dupont",
            fiscalYear: 2024,
            status: "processing",
            submissionDate: new Date(2024, 11, 15),
            complianceRate: 98.7,
            amount: 125430.50,
            messageHistory: [
                {
                    id: "1",
                    text: "Uploaded VAT declaration for 2024",
                    sender: "system",
                    timestamp: new Date(2024, 11, 15, 10, 30),
                },
                {
                    id: "2",
                    text: "I've detected a potential irregularity in invoice #FAC-2024-045. Would you like me to analyze further?",
                    sender: "ai",
                    timestamp: new Date(2024, 11, 15, 10, 35),
                    analysis: {
                        anomalies: 1,
                        compliance: 95,
                        type: "vat"
                    }
                }
            ]
        },
        {
            id: "12346",
            name: "EURL Martin - Corporate Tax 2023",
            type: "IS",
            company: "EURL Martin",
            fiscalYear: 2023,
            status: "validated",
            submissionDate: new Date(2024, 10, 30),
            complianceRate: 100,
            amount: 87500.00,
            messageHistory: [
                {
                    id: "1",
                    text: "Corporate tax calculation completed",
                    sender: "system",
                    timestamp: new Date(2024, 10, 30, 14, 20),
                },
                {
                    id: "2",
                    text: "All calculations verified. Tax optimization suggestions available.",
                    sender: "ai",
                    timestamp: new Date(2024, 10, 30, 14, 25),
                }
            ]
        },
        {
            id: "12347",
            name: "SA TechCorp - Q4 VAT 2024",
            type: "VAT",
            company: "SA TechCorp",
            fiscalYear: 2024,
            status: "anomalies",
            submissionDate: new Date(2024, 11, 10),
            complianceRate: 89.2,
            amount: 215600.75,
            messageHistory: [
                {
                    id: "1",
                    text: "Multiple anomalies detected in Q4 VAT declaration",
                    sender: "system",
                    timestamp: new Date(2024, 11, 10, 9, 15),
                }
            ]
        }
    ]);

    const [activeFile, setActiveFile] = useState<TaxFile>(taxFiles[0]);
    const [chatHistory, setChatHistory] = useState<ChatHistoryItem[]>([
        {
            id: "chat-1",
            title: "General Assistance",
            preview: "Welcome to GovFlow Tax Assistant...",
            timestamp: new Date(),
            unread: false
        },
        {
            id: "chat-2",
            title: "VAT Declaration Analysis",
            preview: "Uploaded VAT declaration for 2024...",
            timestamp: new Date(2024, 11, 15, 10, 30),
            fileId: "12345"
        },
        {
            id: "chat-3",
            title: "Corporate Tax Optimization",
            preview: "All calculations verified...",
            timestamp: new Date(2024, 10, 30, 14, 25),
            fileId: "12346"
        }
    ]);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Scroll to bottom when messages change
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const sendMessage = () => {
        if (!input.trim() && attachedFiles.length === 0) return;

        const userMessage: Message = {
            id: Date.now().toString(),
            text: input || "Please analyze the attached tax documents",
            sender: "user",
            timestamp: new Date(),
            files: attachedFiles.length > 0 ? attachedFiles : undefined
        };

        setMessages(prev => [...prev, userMessage]);

        // Add to file history if there's an active file
        if (activeFile) {
            const updatedFiles = taxFiles.map(file =>
                file.id === activeFile.id
                    ? {
                        ...file,
                        messageHistory: [...(file.messageHistory || []), userMessage]
                    }
                    : file
            );
            setTaxFiles(updatedFiles);

            // Update active file
            setActiveFile(prev => ({
                ...prev,
                messageHistory: [...(prev.messageHistory || []), userMessage]
            }));
        }

        setInput("");
        setAttachedFiles([]);

        // Simulate AI response based on context
        setTimeout(() => {
            let aiResponse = "";
            const hasFiles = attachedFiles.length > 0;
            const lowerInput = input.toLowerCase();

            if (hasFiles) {
                if (attachedFiles.some(f => f.includes("TVA") || f.includes("VAT"))) {
                    aiResponse = "✅ VAT analysis complete:\n• 3 invoices processed\n• Total VAT due: €12,450.00\n• 1 irregularity detected: Invoice #FAC-2024-045 missing VAT number\n• Recommendations: Request missing VAT number from supplier";
                } else if (attachedFiles.some(f => f.includes("IS") || f.includes("tax"))) {
                    aiResponse = "📊 Corporate tax analysis:\n• Taxable profit: €245,800.00\n• Calculated IS: €36,870.00\n• Tax credits available: €5,200.00\n• Optimization suggestion: Consider CIR declaration for R&D expenses";
                } else {
                    aiResponse = "📄 Document analysis complete — 1 minor warning on amortization line 24.\n\nWould you like me to:\n1. Generate corrected Form 2065?\n2. Calculate potential tax savings?\n3. Prepare compliance report?";
                }
            } else {
                if (lowerInput.includes("vat") || lowerInput.includes("tva")) {
                    aiResponse = "I can help you with VAT declarations. Please upload:\n• CA3 forms\n• Purchase/sales invoices\n• VAT credit statements\n• Previous declarations";
                } else if (lowerInput.includes("corporate") || lowerInput.includes("is")) {
                    aiResponse = "For corporate tax (IS) analysis, I need:\n• Annual accounts\n• Tax calculation worksheets\n• Amortization tables\n• Tax credit documentation";
                } else if (lowerInput.includes("deadline")) {
                    aiResponse = "📅 Upcoming French tax deadlines:\n• VAT monthly: 19th of following month\n• VAT quarterly: 19th after quarter end\n• IS installment: 15th of March, June, Sept, Dec\n• Annual IS: April 30th (following year)\n• CVAE: May 15th";
                } else {
                    aiResponse = "I can assist with French tax matters. Please specify:\n• VAT declarations & control\n• Corporate tax calculations\n• Payroll taxes\n• Customs duties\n• Tax optimization\n\nOr upload your documents for automated analysis.";
                }
            }

            const aiMessage: Message = {
                id: (Date.now() + 1).toString(),
                text: aiResponse,
                sender: "ai",
                timestamp: new Date(),
                analysis: {
                    anomalies: 1,
                    compliance: 98.7,
                    suggestions: ["Request missing VAT number", "Optimize tax credits"],
                    type: hasFiles ? (attachedFiles.some(f => f.includes("TVA")) ? "vat" : "corporate_tax") : undefined
                }
            };

            setMessages(prev => [...prev, aiMessage]);

            // Add AI response to file history
            if (activeFile) {
                const updatedFiles = taxFiles.map(file =>
                    file.id === activeFile.id
                        ? {
                            ...file,
                            messageHistory: [...(file.messageHistory || []), aiMessage]
                        }
                        : file
                );
                setTaxFiles(updatedFiles);

                setActiveFile(prev => ({
                    ...prev,
                    messageHistory: [...(prev.messageHistory || []), aiMessage]
                }));
            }

            // Add to chat history
            const historyItem: ChatHistoryItem = {
                id: `chat-${Date.now()}`,
                title: activeFile ? `Discussion: ${activeFile.name}` : "New Discussion",
                preview: aiMessage.text.substring(0, 60) + "...",
                timestamp: new Date(),
                fileId: activeFile?.id
            };

            setChatHistory(prev => [historyItem, ...prev]);

        }, 1200);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const names = Array.from(e.target.files).map(f => f.name);
            setAttachedFiles(prev => [...prev, ...names]);
        }
    };

    const handleFileClick = (file: TaxFile) => {
        setActiveFile(file);
        setActiveTab("chat");
        // Load file's message history into main chat
        if (file.messageHistory && file.messageHistory.length > 0) {
            setMessages(file.messageHistory);
        } else {
            setMessages([{
                id: "1",
                text: `Starting discussion about ${file.name}. Upload documents or ask questions about this file.`,
                sender: "ai",
                timestamp: new Date(),
            }]);
        }
        setSidebarOpen(false);
    };

    const startNewChat = () => {
        setActiveFile({
            id: "new",
            name: "New Discussion",
            type: "VAT",
            company: "",
            fiscalYear: new Date().getFullYear(),
            status: "processing",
            submissionDate: new Date(),
            complianceRate: 0
        });
        setMessages([{
            id: "1",
            text: "Starting a new discussion. How can I help you today?",
            sender: "ai",
            timestamp: new Date(),
        }]);
        setActiveTab("chat");
    };

    const loadChatHistory = (historyItem: ChatHistoryItem) => {
        if (historyItem.fileId) {
            const file = taxFiles.find(f => f.id === historyItem.fileId);
            if (file) {
                handleFileClick(file);
            }
        } else {
            // General chat
            setActiveFile({
                id: "general",
                name: "General Assistance",
                type: "VAT",
                company: "",
                fiscalYear: new Date().getFullYear(),
                status: "processing",
                submissionDate: new Date(),
                complianceRate: 0
            });
            setMessages([{
                id: "1",
                text: "Welcome back to our discussion. How can I assist you further?",
                sender: "ai",
                timestamp: new Date(),
            }]);
        }
        setActiveTab("chat");
    };

    const getStatusColor = (status: TaxFile["status"]) => {
        switch(status) {
            case "validated": return "text-green-600 bg-green-50";
            case "processing": return "text-blue-600 bg-blue-50";
            case "anomalies": return "text-amber-600 bg-amber-50";
            case "archived": return "text-gray-600 bg-gray-50";
            default: return "text-gray-600 bg-gray-50";
        }
    };

    const getStatusIcon = (status: TaxFile["status"]) => {
        switch(status) {
            case "validated": return <FiCheckCircle className="text-green-500" />;
            case "processing": return <FiAlertTriangle className="text-blue-500" />;
            case "anomalies": return <FiAlertTriangle className="text-amber-500" />;
            case "archived": return <FiFileText className="text-gray-500" />;
        }
    };

    const getTypeColor = (type: TaxFile["type"]) => {
        switch(type) {
            case "VAT": return "bg-purple-100 text-purple-700";
            case "IS": return "bg-blue-100 text-blue-700";
            case "PAYROLL": return "bg-amber-100 text-amber-700";
            case "CUSTOMS": return "bg-emerald-100 text-emerald-700";
            case "CVAE": return "bg-indigo-100 text-indigo-700";
            case "DAS2": return "bg-pink-100 text-pink-700";
            default: return "bg-gray-100 text-gray-700";
        }
    };

    return (
        <div className="h-screen flex flex-col bg-gradient-to-br from-slate-50 to-indigo-50">
            <div className="flex-1 flex flex-col max-w-7xl mx-auto w-full h-full px-4 py-4 sm:px-6 lg:px-8">
                <div className="bg-white rounded-2xl shadow-xl flex flex-col h-full overflow-hidden border border-gray-200">

                    {/* Header */}
                    <div className="border-b border-gray-200 px-6 py-4 bg-gradient-to-r from-indigo-50 to-white">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <button
                                    onClick={() => setSidebarOpen(!sidebarOpen)}
                                    className="lg:hidden text-gray-600 hover:text-gray-900"
                                >
                                    <FiMenu size={22} />
                                </button>
                                <div className="w-12 h-12 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
                                    <FiTrendingUp className="text-white" size={24} />
                                </div>
                                <div>
                                    <h1 className="text-2xl font-bold text-gray-900">GovFlow Tax</h1>
                                    <p className="text-sm text-gray-600">French Tax & Accounting Intelligence</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <div className="hidden md:block text-right">
                                    <div className="text-xs text-gray-500">Next deadline</div>
                                    <div className="text-sm font-semibold text-gray-900">Mar 15 - IS Installment</div>
                                </div>
                                <button
                                    onClick={startNewChat}
                                    className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-medium rounded-xl transition shadow-md hover:shadow-lg"
                                >
                                    <FiPlus size={18} /> <span>New Chat</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                        {/* Sidebar with tabs */}
                        <div className={`${
                            sidebarOpen ? "absolute inset-x-0 top-16 z-40 h-full" : "hidden"
                        } lg:relative lg:block w-full lg:w-80 xl:w-96 bg-gray-50 border-r border-gray-200 flex flex-col`}>
                            <div className="p-5 border-b border-gray-200 lg:hidden flex justify-between items-center bg-white">
                                <h3 className="text-sm font-semibold text-gray-700">Navigation</h3>
                                <button onClick={() => setSidebarOpen(false)} className="text-gray-500">✕</button>
                            </div>

                            {/* Tab navigation */}
                            <div className="flex border-b border-gray-200">
                                <button
                                    onClick={() => setActiveTab("chat")}
                                    className={`flex-1 py-3 text-center text-sm font-medium transition-colors ${
                                        activeTab === "chat"
                                            ? "text-indigo-600 border-b-2 border-indigo-600 bg-white"
                                            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                    }`}
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <FiMessageSquare size={16} />
                                        <span>Chats</span>
                                    </div>
                                </button>
                                <button
                                    onClick={() => setActiveTab("files")}
                                    className={`flex-1 py-3 text-center text-sm font-medium transition-colors ${
                                        activeTab === "files"
                                            ? "text-indigo-600 border-b-2 border-indigo-600 bg-white"
                                            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                    }`}
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <FiFileText size={16} />
                                        <span>Files</span>
                                    </div>
                                </button>
                                <button
                                    onClick={() => setActiveTab("history")}
                                    className={`flex-1 py-3 text-center text-sm font-medium transition-colors ${
                                        activeTab === "history"
                                            ? "text-indigo-600 border-b-2 border-indigo-600 bg-white"
                                            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                    }`}
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <FiClock size={16} />
                                        <span>History</span>
                                    </div>
                                </button>
                            </div>

                            {/* Content based on active tab */}
                            <div className="flex-1 overflow-y-auto">
                                {activeTab === "chat" && (
                                    <div className="p-5">
                                        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4">Active Discussions</h3>
                                        <div className="space-y-3">
                                            {chatHistory.map((item) => (
                                                <div
                                                    key={item.id}
                                                    onClick={() => loadChatHistory(item)}
                                                    className={`p-4 rounded-xl cursor-pointer transition-all border ${
                                                        activeFile?.id === item.fileId
                                                            ? "bg-white border-indigo-300 shadow-sm"
                                                            : "bg-white border-gray-200 hover:border-indigo-200 hover:shadow-sm"
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-3">
                                                        <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center flex-shrink-0">
                                                            <FiMessageSquare className="text-indigo-600" size={16} />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <h4 className="font-semibold text-gray-900 text-sm truncate">{item.title}</h4>
                                                            <p className="text-xs text-gray-500 mt-1 truncate">{item.preview}</p>
                                                            <div className="flex items-center justify-between mt-2">
                                                                <span className="text-xs text-gray-400">
                                                                    {format(item.timestamp, "MMM d, HH:mm")}
                                                                </span>
                                                                {item.unread && (
                                                                    <span className="w-2 h-2 bg-indigo-500 rounded-full"></span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {activeTab === "files" && (
                                    <div className="p-5">
                                        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4">Tax Files</h3>
                                        <div className="space-y-3">
                                            {taxFiles.map((file) => (
                                                <div
                                                    key={file.id}
                                                    onClick={() => handleFileClick(file)}
                                                    className={`p-4 rounded-xl cursor-pointer transition-all border ${
                                                        activeFile.id === file.id
                                                            ? "bg-white border-indigo-300 shadow-sm"
                                                            : "bg-white border-gray-200 hover:border-indigo-200 hover:shadow-sm"
                                                    }`}
                                                >
                                                    <div className="flex justify-between items-start mb-2">
                                                        <div className="flex items-center gap-2">
                                                            {getStatusIcon(file.status)}
                                                            <span className={`px-2 py-1 rounded-lg text-xs font-medium ${getTypeColor(file.type)}`}>
                                                                {file.type}
                                                            </span>
                                                        </div>
                                                        <div className={`px-2 py-1 rounded-lg text-xs font-medium ${getStatusColor(file.status)}`}>
                                                            {file.status}
                                                        </div>
                                                    </div>
                                                    <h4 className="font-semibold text-gray-900 text-sm mb-1">{file.name}</h4>
                                                    <div className="flex justify-between items-center text-xs text-gray-500 mt-3">
                                                        <div className="flex items-center gap-1">
                                                            <FiCalendar size={12} />
                                                            <span>{format(file.submissionDate, "MMM d, yyyy")}</span>
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                            <FiPercent size={12} />
                                                            <span className="font-medium">{file.complianceRate}%</span>
                                                        </div>
                                                    </div>
                                                    {file.messageHistory && file.messageHistory.length > 0 && (
                                                        <div className="flex items-center gap-1 text-xs text-gray-500 mt-2">
                                                            <FiMessageSquare size={10} />
                                                            <span>{file.messageHistory.length} messages</span>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {activeTab === "history" && (
                                    <div className="p-5">
                                        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4">Recent Activity</h3>
                                        <div className="space-y-4">
                                            {[
                                                { action: "VAT declaration submitted", time: "2 hours ago", type: "VAT" },
                                                { action: "Corporate tax calculated", time: "Yesterday", type: "IS" },
                                                { action: "Compliance check completed", time: "Dec 28", type: "system" },
                                                { action: "New document uploaded", time: "Dec 27", type: "upload" },
                                            ].map((activity, index) => (
                                                <div key={index} className="flex items-start gap-3 p-3 bg-white rounded-lg border border-gray-200">
                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                                        activity.type === "VAT" ? "bg-purple-100" :
                                                            activity.type === "IS" ? "bg-blue-100" :
                                                                "bg-gray-100"
                                                    }`}>
                                                        {activity.type === "VAT" && <FiFileText className="text-purple-600" size={16} />}
                                                        {activity.type === "IS" && <FiTrendingUp className="text-blue-600" size={16} />}
                                                        {activity.type === "system" && <FiCheckCircle className="text-gray-600" size={16} />}
                                                        {activity.type === "upload" && <FiDownload className="text-gray-600" size={16} />}
                                                    </div>
                                                    <div>
                                                        <p className="text-sm text-gray-900">{activity.action}</p>
                                                        <p className="text-xs text-gray-500 mt-1">{activity.time}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Quick actions */}
                            <div className="p-5 border-t border-gray-200 mt-auto">
                                <h4 className="text-sm font-semibold text-gray-700 mb-3">Quick Actions</h4>
                                <div className="grid grid-cols-2 gap-2">
                                    <button className="p-3 bg-white border border-gray-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50 transition text-center">
                                        <div className="text-indigo-600 font-medium text-xs">VAT Return</div>
                                    </button>
                                    <button className="p-3 bg-white border border-gray-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50 transition text-center">
                                        <div className="text-indigo-600 font-medium text-xs">IS Calculation</div>
                                    </button>
                                    <button className="p-3 bg-white border border-gray-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50 transition text-center">
                                        <div className="text-indigo-600 font-medium text-xs">Compliance</div>
                                    </button>
                                    <button className="p-3 bg-white border border-gray-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50 transition text-center">
                                        <div className="text-indigo-600 font-medium text-xs">Report</div>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Main chat area */}
                        <div className="flex-1 flex flex-col">
                            {/* Active file header */}
                            <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-white">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <div className="flex items-center gap-3 mb-1">
                                            <h2 className="text-xl font-bold text-gray-900">{activeFile.name}</h2>
                                            {activeFile.id !== "new" && activeFile.id !== "general" && (
                                                <span className={`px-3 py-1 rounded-full text-xs font-medium ${getTypeColor(activeFile.type)}`}>
                                                    {activeFile.type}
                                                </span>
                                            )}
                                        </div>
                                        {activeFile.company && (
                                            <div className="flex items-center gap-4 text-sm text-gray-600">
                                                <span>{activeFile.company}</span>
                                                <span>•</span>
                                                <span>Fiscal Year {activeFile.fiscalYear}</span>
                                                {activeFile.complianceRate > 0 && (
                                                    <>
                                                        <span>•</span>
                                                        <span className="flex items-center gap-1">
                                                            <FiCheckCircle className="text-green-500" size={14} />
                                                            <span className="font-medium text-green-600">{activeFile.complianceRate}% compliant</span>
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {activeFile.id !== "new" && activeFile.id !== "general" && (
                                            <button className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 hover:border-indigo-300 hover:bg-indigo-50 text-gray-700 font-medium rounded-lg transition">
                                                <FiDownload size={16} />
                                                <span>Export</span>
                                            </button>
                                        )}
                                        {activeFile.messageHistory && activeFile.messageHistory.length > 0 && (
                                            <div className="text-sm text-gray-500">
                                                {activeFile.messageHistory.length} messages
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Messages area */}
                            <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6 bg-gradient-to-b from-white to-gray-50/30">
                                {messages.map(msg => (
                                    <div key={msg.id} className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}>
                                        <div className={`max-w-2xl rounded-2xl px-5 py-4 shadow-sm ${
                                            msg.sender === "user"
                                                ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white"
                                                : msg.sender === "system"
                                                    ? "bg-gray-100 text-gray-700 border border-gray-200"
                                                    : "bg-white text-gray-800 border border-gray-200 shadow-md"
                                        }`}>
                                            {msg.sender === "ai" && msg.analysis && (
                                                <div className="flex items-center gap-3 mb-3 pb-3 border-b border-gray-200/50">
                                                    {msg.analysis.anomalies && msg.analysis.anomalies > 0 ? (
                                                        <div className="flex items-center gap-1 text-amber-600 text-xs font-medium">
                                                            <FiAlertTriangle size={14} />
                                                            <span>{msg.analysis.anomalies} anomaly detected</span>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-1 text-green-600 text-xs font-medium">
                                                            <FiCheckCircle size={14} />
                                                            <span>All checks passed</span>
                                                        </div>
                                                    )}
                                                    {msg.analysis.compliance && (
                                                        <div className="text-xs text-gray-500">
                                                            Compliance: {msg.analysis.compliance}%
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {msg.files && (
                                                <div className="flex flex-wrap gap-2 mb-4">
                                                    {msg.files.map((name, i) => (
                                                        <div key={i} className="flex items-center gap-2 bg-white/20 px-3 py-2 rounded-lg">
                                                            <FiFileText size={14} />
                                                            <span className="text-sm truncate max-w-40">{name}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            <div className="whitespace-pre-wrap text-sm leading-relaxed">
                                                {msg.text.split('\n').map((line, i) => (
                                                    <React.Fragment key={i}>
                                                        {line}
                                                        {i < msg.text.split('\n').length - 1 && <br />}
                                                    </React.Fragment>
                                                ))}
                                            </div>

                                            <div className={`flex justify-between items-center mt-4 pt-3 border-t ${
                                                msg.sender === "user" ? "border-indigo-400/30" : "border-gray-200"
                                            }`}>
                                                <div className="flex items-center gap-2">
                                                    <p className={`text-xs ${msg.sender === "user" ? "text-indigo-200" : "text-gray-500"}`}>
                                                        {format(msg.timestamp, "HH:mm")}
                                                    </p>
                                                    {msg.sender === "user" && (
                                                        <FiUser size={12} className="text-indigo-200" />
                                                    )}
                                                </div>
                                                {msg.sender === "ai" && (
                                                    <span className="text-xs text-gray-500">Tax Assistant</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Input area */}
                            <div className="border-t border-gray-200 bg-white px-6 py-5">
                                <div className="max-w-3xl mx-auto">
                                    {attachedFiles.length > 0 && (
                                        <div className="flex flex-wrap gap-2 mb-4">
                                            {attachedFiles.map((name, i) => (
                                                <div key={i} className="inline-flex items-center gap-2 bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 text-sm px-4 py-2.5 rounded-xl border border-indigo-100">
                                                    <FiFileText size={14} />
                                                    <span className="truncate max-w-48">{name}</span>
                                                    <button
                                                        onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))}
                                                        className="hover:text-indigo-900 font-bold text-lg leading-none"
                                                    >×</button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="flex items-center gap-3 bg-gradient-to-r from-gray-50 to-white rounded-xl px-4 py-3 focus-within:ring-2 focus-within:ring-indigo-500 transition border border-gray-200">
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="text-gray-500 hover:text-indigo-600 transition-colors"
                                            title="Attach tax documents"
                                        >
                                            <FiPaperclip size={20} />
                                        </button>

                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            multiple
                                            onChange={handleFileChange}
                                            className="hidden"
                                            accept=".pdf,.xlsx,.xls,.csv,.xml,.docx,.txt,.jpg,.jpeg,.png"
                                        />

                                        <input
                                            type="text"
                                            value={input}
                                            onChange={e => setInput(e.target.value)}
                                            onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendMessage()}
                                            placeholder="Ask about VAT, corporate tax, deadlines, or upload documents..."
                                            className="flex-1 bg-transparent outline-none text-base text-gray-800 placeholder-gray-500"
                                        />

                                        <button
                                            onClick={sendMessage}
                                            className={`p-3 rounded-xl transition-all ${
                                                input || attachedFiles.length > 0
                                                    ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 shadow-md hover:shadow-lg"
                                                    : "text-gray-400 cursor-not-allowed"
                                            }`}
                                            disabled={!input && attachedFiles.length === 0}
                                        >
                                            <FiSend size={20} />
                                        </button>
                                    </div>

                                    {/* Quick prompts */}
                                    <div className="flex flex-wrap gap-2 mt-4">
                                        <button
                                            onClick={() => setInput("Analyze VAT declarations")}
                                            className="text-xs px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
                                        >
                                            Analyze VAT
                                        </button>
                                        <button
                                            onClick={() => setInput("Check corporate tax calculation")}
                                            className="text-xs px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
                                        >
                                            Check IS
                                        </button>
                                        <button
                                            onClick={() => setInput("What are the upcoming deadlines?")}
                                            className="text-xs px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
                                        >
                                            Deadlines
                                        </button>
                                        <button
                                            onClick={() => setInput("Generate compliance report")}
                                            className="text-xs px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
                                        >
                                            Generate Report
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}