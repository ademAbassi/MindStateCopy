import React, { useEffect, useRef, useState } from "react";
import {
  FiAlertTriangle,
  FiCalendar,
  FiCheckCircle,
  FiChevronRight,
  FiDownload,
  FiFileText,
  FiMenu,
  FiMessageSquare,
  FiPaperclip,
  FiPercent,
  FiPlus,
  FiSend,
  FiTrendingUp,
  FiUser,
  FiX,
} from "react-icons/fi";
import { format } from "date-fns";
import { govFlowAgentService } from "../../../api/govflowAgentService";

// Types
interface Message {
  id: string;
  text: string;
  sender: "user" | "ai" | "system";
  timestamp: Date;
  analysis?: {
    anomalies?: number;
    compliance?: number;
    suggestions?: string[];
    type?: "vat" | "corporate_tax" | "payroll" | "customs";
    resume?: string;
    informations_cles?: any;
    service_concerne?: string;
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
  messageHistory?: Message[];
  documentId?: number;
}

export default function GovFlow() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      text: "Welcome to GovFlow Tax Assistant. I can help you with:\n• VAT declarations & control\n• Corporate tax calculations (IS)\n• Payroll tax compliance\n• Customs duties analysis\n• Tax credit optimization\n\nUpload your documents or ask me a question.",
      sender: "ai",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [taxFiles, setTaxFiles] = useState<TaxFile[]>([]);
  const [activeFile, setActiveFile] = useState<TaxFile | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load conversations on component mount
  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const convs = await govFlowAgentService.getSessions();
      
      // Convert conversations to TaxFile format for display
      const files: TaxFile[] = convs.map(conv => ({
        id: conv.id,
        name: conv.title,
        type: conv.type || "VAT",
        company: conv.title.includes(" - ") ? conv.title.split(" - ")[0] : "Company",
        fiscalYear: new Date(conv.lastActivity).getFullYear(),
        status: conv.status || "processing",
        submissionDate: new Date(conv.lastActivity),
        complianceRate: conv.status === "validated" ? 100 : 
                       conv.status === "anomalies" ? 89 : 85,
        amount: 125430.50,
        documentId: conv.documentId,
      }));
      
      setTaxFiles(files);
      if (files.length > 0 && !activeFile) {
        setActiveFile(files[0]);
        // Load messages for active file
        if (files[0].documentId) {
          loadFileAnalysis(files[0]);
        }
      }
    } catch (error) {
      console.error("Error loading conversations:", error);
      // Fallback to sample data
      const sampleFiles: TaxFile[] = [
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
        }
      ];
      
      setTaxFiles(sampleFiles);
      if (!activeFile) {
        setActiveFile(sampleFiles[0]);
        setMessages(sampleFiles[0].messageHistory || [{
          id: "1",
          text: "Upload documents or ask questions about this file.",
          sender: "ai",
          timestamp: new Date(),
        }]);
      }
    }
  };

  const loadFileAnalysis = async (file: TaxFile) => {
    if (!file.documentId) return;
    
    try {
      const analysis = await govFlowAgentService.getAnalysis(file.documentId);
      
      const systemMessage: Message = {
        id: "1",
        text: "Loaded analysis for document",
        sender: "system",
        timestamp: new Date(),
      };

      const aiMessage: Message = {
        id: "2",
        text: analysis.resume || "Analysis of document loaded.",
        sender: "ai",
        timestamp: new Date(),
        analysis: {
          resume: analysis.resume,
          informations_cles: analysis.informations_cles,
          service_concerne: analysis.service_concerne,
        },
      };

      setMessages([systemMessage, aiMessage]);
    } catch (error) {
      console.error("Error loading analysis:", error);
      setMessages([{
        id: "1",
        text: "Upload documents or ask questions about this file.",
        sender: "ai",
        timestamp: new Date(),
      }]);
    }
  };

  const handleFileUpload = async (file: File, query?: string) => {
    setIsUploading(true);
    try {
      let response;
      
      if (query && query.trim()) {
        // Utiliser /task avec une requête spécifique
        response = await govFlowAgentService.analyzeWithTask(file, query);
      } else {
        // Utiliser /analyze pour l'analyse automatique
        response = await govFlowAgentService.uploadAndAnalyzeDocument(file);
      }
      
      const newFile: TaxFile = {
        id: `doc-${response.document_id}`,
        name: file.name,
        type: "VAT",
        company: file.name.includes(" - ") ? file.name.split(" - ")[0] : "Uploaded Company",
        fiscalYear: new Date().getFullYear(),
        status: "processing",
        submissionDate: new Date(),
        complianceRate: 85,
        amount: 0,
        documentId: response.document_id,
      };

      // Add to files list
      setTaxFiles(prev => [newFile, ...prev]);
      setActiveFile(newFile);

      // Add system message
      const systemMessage: Message = {
        id: Date.now().toString(),
        text: "Document uploaded and analyzed successfully",
        sender: "system",
        timestamp: new Date(),
      };

      // Add AI message with analysis results
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: `Document analysis complete:\n\n${
          response.analysis?.resume || 
          response.result ||
          "I've analyzed your document. Would you like me to provide a summary, extract key information, or answer specific questions about it?"
        }`,
        sender: "ai",
        timestamp: new Date(),
        analysis: {
          resume: response.analysis?.resume,
          informations_cles: response.analysis?.informations_cles,
          service_concerne: response.analysis?.service_concerne,
        },
      };

      setMessages([systemMessage, aiMessage]);
      
      // Reload conversations to get updated list
      await loadConversations();

    } catch (error: any) {
      console.error("Upload error:", error);
      
      const errorMessage: Message = {
        id: Date.now().toString(),
        text: `Error uploading document: ${error.message}`,
        sender: "system",
        timestamp: new Date(),
      };
      
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      setAttachedFiles(files);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() && attachedFiles.length === 0) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      text: input || "Please analyze the attached documents",
      sender: "user",
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    
    // Clear input and files
    const currentInput = input;
    const currentFiles = [...attachedFiles];
    setInput("");
    setAttachedFiles([]);

    // Handle file uploads with or without query
    if (currentFiles.length > 0) {
      // Si plusieurs fichiers, on traite le premier avec la requête (si elle existe)
      // Les autres fichiers sont traités sans requête
      for (let i = 0; i < currentFiles.length; i++) {
        const file = currentFiles[i];
        // Pour le premier fichier, on utilise la requête si elle existe
        // Pour les autres fichiers, on ne met pas de requête
        const query = (i === 0 && currentInput.trim()) ? currentInput : undefined;
        await handleFileUpload(file, query);
      }
      return;
    }

    // Handle text query only (without files)
    if (currentInput.trim() && activeFile?.documentId) {
      try {
        setIsUploading(true);
        
        // For document-specific queries, we could implement a separate endpoint
        // For now, we'll simulate a response
        setTimeout(() => {
          let aiResponse = "";
          const lowerInput = currentInput.toLowerCase();

          if (lowerInput.includes("resume") || lowerInput.includes("summary")) {
            aiResponse = "I can provide a summary of the document. Let me retrieve it...\n\n(Summary would be fetched from backend)";
          } else if (lowerInput.includes("key") || lowerInput.includes("information")) {
            aiResponse = "I can extract key information from the document.\n\n(Key information would be fetched from backend)";
          } else if (lowerInput.includes("service")) {
            aiResponse = "I can identify the concerned services.\n\n(Service information would be fetched from backend)";
          } else {
            aiResponse = "I can help you analyze this document. You can ask for:\n• A summary of the document\n• Key information extraction\n• Identification of concerned services\n• Specific questions about the content";
          }

          const aiMessage: Message = {
            id: (Date.now() + 1).toString(),
            text: aiResponse,
            sender: "ai",
            timestamp: new Date(),
          };

          setMessages(prev => [...prev, aiMessage]);
          setIsUploading(false);
        }, 1200);
      } catch (error) {
        console.error("Error processing query:", error);
        setIsUploading(false);
      }
    }
  };

  const handleFileClick = async (file: TaxFile) => {
    setActiveFile(file);
    
    try {
      if (file.documentId) {
        await loadFileAnalysis(file);
      } else {
        // For sample files, use their message history
        setMessages(file.messageHistory || [{
          id: "1",
          text: "Upload documents or ask questions about this file.",
          sender: "ai",
          timestamp: new Date(),
        }]);
      }
    } catch (error) {
      console.error("Error loading analysis:", error);
      setMessages([{
        id: "1",
        text: "Upload documents or ask questions about this file.",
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
      complianceRate: 0,
    });
    setMessages([{
      id: "1",
      text: "Starting a new discussion. How can I help you today?",
      sender: "ai",
      timestamp: new Date(),
    }]);
  };

  const getStatusColor = (status: TaxFile["status"]) => {
    switch (status) {
      case "validated":
        return "text-green-600 bg-green-50";
      case "processing":
        return "text-blue-600 bg-blue-50";
      case "anomalies":
        return "text-amber-600 bg-amber-50";
      case "archived":
        return "text-gray-600 bg-gray-50";
      default:
        return "text-gray-600 bg-gray-50";
    }
  };

  const getStatusIcon = (status: TaxFile["status"]) => {
    switch (status) {
      case "validated":
        return <FiCheckCircle className="text-green-500" />;
      case "processing":
        return <FiAlertTriangle className="text-blue-500" />;
      case "anomalies":
        return <FiAlertTriangle className="text-amber-500" />;
      case "archived":
        return <FiFileText className="text-gray-500" />;
      default:
        return <FiFileText className="text-gray-500" />;
    }
  };

  const getTypeColor = (type: TaxFile["type"]) => {
    switch (type) {
      case "VAT":
        return "bg-purple-100 text-purple-700";
      case "IS":
        return "bg-blue-100 text-blue-700";
      case "PAYROLL":
        return "bg-amber-100 text-amber-700";
      case "CUSTOMS":
        return "bg-emerald-100 text-emerald-700";
      case "CVAE":
        return "bg-indigo-100 text-indigo-700";
      case "DAS2":
        return "bg-pink-100 text-pink-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const handleExport = async () => {
    if (activeFile?.documentId) {
      try {
        const resume = await govFlowAgentService.getResume(activeFile.documentId);
        const blob = new Blob([resume.resume], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `resume-${activeFile.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } catch (error) {
        console.error("Error exporting:", error);
      }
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
            {/* Sidebar */}
            <div className={`${
              sidebarOpen ? "absolute inset-x-0 top-16 z-40 h-full" : "hidden"
            } lg:relative lg:block w-full lg:w-80 xl:w-96 bg-gray-50 border-r border-gray-200 flex flex-col`}>
              <div className="p-5 border-b border-gray-200 lg:hidden flex justify-between items-center bg-white">
                <h3 className="text-sm font-semibold text-gray-700">Tax Files</h3>
                <button onClick={() => setSidebarOpen(false)} className="text-gray-500">
                  <FiX size={20} />
                </button>
              </div>

              {/* En-tête fixe */}
              <div className="p-5 bg-white border-b border-gray-200">
                <h3 className="text-lg font-bold text-gray-900">Tax Files</h3>
                <p className="text-sm text-gray-600 mt-1">Select a file to view its analysis</p>
              </div>

              {/* Liste des fichiers - SANS DÉFILEMENT */}
              <div className="flex-1 p-5">
                <div className="space-y-3">
                  {taxFiles.map((file) => (
                    <div
                      key={file.id}
                      onClick={() => handleFileClick(file)}
                      className={`p-4 rounded-xl cursor-pointer transition-all border ${
                        activeFile?.id === file.id
                          ? "bg-white border-indigo-300 shadow-sm"
                          : "bg-white border-gray-200 hover:border-indigo-200 hover:shadow-sm"
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(file.status)}
                          <span
                            className={`px-2 py-1 rounded-lg text-xs font-medium ${getTypeColor(file.type)}`}>
                            {file.type}
                          </span>
                        </div>
                        <div
                          className={`px-2 py-1 rounded-lg text-xs font-medium ${getStatusColor(file.status)}`}>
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
                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-center gap-1 text-xs text-gray-500">
                            <FiMessageSquare size={10} />
                            <span>{file.messageHistory.length} messages</span>
                          </div>
                          {activeFile?.id === file.id && (
                            <FiChevronRight className="text-indigo-500" size={14} />
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick actions */}
              <div className="p-5 border-t border-gray-200 bg-white">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-3 bg-gray-50 border border-gray-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50 transition text-center"
                  >
                    <div className="text-indigo-600 font-medium text-xs">Upload File</div>
                  </button>
                  <button
                    onClick={handleExport}
                    className="p-3 bg-gray-50 border border-gray-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50 transition text-center"
                  >
                    <div className="text-indigo-600 font-medium text-xs">Export All</div>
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
                      <h2 className="text-xl font-bold text-gray-900">{activeFile?.name || "New Discussion"}</h2>
                      {activeFile?.id !== "new" && (
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${getTypeColor(activeFile?.type || "VAT")}`}>
                          {activeFile?.type || "VAT"}
                        </span>
                      )}
                    </div>
                    {activeFile?.company ? (
                      <div className="flex items-center gap-4 text-sm text-gray-600">
                        <span>{activeFile.company}</span>
                        <span>•</span>
                        <span>Fiscal Year {activeFile.fiscalYear}</span>
                        {activeFile.complianceRate > 0 && (
                          <>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <FiCheckCircle className="text-green-500" size={14} />
                              <span
                                className="font-medium text-green-600">{activeFile.complianceRate}% compliant</span>
                            </span>
                          </>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-600">Start a new tax analysis or discussion</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {activeFile?.id !== "new" && (
                      <button
                        onClick={handleExport}
                        className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 hover:border-indigo-300 hover:bg-indigo-50 text-gray-700 font-medium rounded-lg transition">
                        <FiDownload size={16} />
                        <span>Export</span>
                      </button>
                    )}
                    {activeFile?.messageHistory && activeFile.messageHistory.length > 0 && (
                      <div className="text-sm text-gray-500">
                        {activeFile.messageHistory.length} messages
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Messages area */}
              <div
                className="flex-1 overflow-y-auto px-6 py-8 space-y-6 bg-gradient-to-b from-white to-gray-50/30">
                {messages.map(msg => (
                  <div key={msg.id}
                       className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-2xl rounded-2xl px-5 py-4 shadow-sm ${
                      msg.sender === "user"
                        ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white"
                        : msg.sender === "system"
                          ? "bg-gray-100 text-gray-700 border border-gray-200"
                          : "bg-white text-gray-800 border border-gray-200 shadow-md"
                    }`}>
                      {msg.sender === "ai" && msg.analysis && (
                        <div
                          className="flex items-center gap-3 mb-3 pb-3 border-b border-gray-200/50">
                          {msg.analysis.anomalies && msg.analysis.anomalies > 0 ? (
                            <div
                              className="flex items-center gap-1 text-amber-600 text-xs font-medium">
                              <FiAlertTriangle size={14} />
                              <span>{msg.analysis.anomalies} anomaly detected</span>
                            </div>
                          ) : (
                            <div
                              className="flex items-center gap-1 text-green-600 text-xs font-medium">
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
                      {attachedFiles.map((file, i) => (
                        <div key={i}
                             className="inline-flex items-center gap-2 bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 text-sm px-4 py-2.5 rounded-xl border border-indigo-100">
                          <FiFileText size={14} />
                          <span className="truncate max-w-48">{file.name}</span>
                          <button
                            onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))}
                            className="hover:text-indigo-900 font-bold text-lg leading-none"
                          >×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    className="flex items-center gap-3 bg-gradient-to-r from-gray-50 to-white rounded-xl px-4 py-3 focus-within:ring-2 focus-within:ring-indigo-500 transition border border-gray-200">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="text-gray-500 hover:text-indigo-600 transition-colors"
                      title="Attach tax documents"
                      disabled={isUploading}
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
                      disabled={isUploading}
                    />

                    <button
                      onClick={sendMessage}
                      className={`p-3 rounded-xl transition-all ${
                        (input || attachedFiles.length > 0) && !isUploading
                          ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 shadow-md hover:shadow-lg"
                          : "text-gray-400 cursor-not-allowed"
                      }`}
                      disabled={(!input && attachedFiles.length === 0) || isUploading}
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