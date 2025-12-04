// src/components/GovFlow.tsx
import React, { useEffect, useRef, useState } from "react";
import {
  FiAlertTriangle,
  FiCalendar,
  FiCheckCircle,
  FiDownload,
  FiFileText,
  FiMenu,
  FiPaperclip,
  FiPercent,
  FiPlus,
  FiSend,
  FiTrendingUp,
  FiX,
} from "react-icons/fi";
import { format } from "date-fns";
import { govFlowAgentService, GovFlowConversation } from "../../../api/govflowAgentService";

// Types
interface Message {
  id: string;
  text: string;
  sender: "user" | "ai" | "system";
  timestamp: Date;
  analysis?: any;
}

interface TaxFile {
  id: string;
  name: string;
  type: "IS" | "VAT" | "CVAE" | "DAS2" | "PAYROLL" | "CUSTOMS" | "DOCUMENT" | "CV" | "FACTURE" | "CONTRAT";
  company: string;
  fiscalYear: number;
  status: "processing" | "validated" | "anomalies" | "archived";
  submissionDate: Date;
  complianceRate: number;
  documentId?: number;
}

export default function GovFlow() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      text: "Bienvenue sur GovFlow Tax Assistant !\n\nJe peux analyser vos documents fiscaux (PDF, Word, etc.) et vous aider avec :\n• Déclarations TVA\n• Impôt sur les sociétés\n• Contrôle fiscal\n• Résumé & points clés\n\nEnvoyez un document pour commencer !",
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

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const convs: GovFlowConversation[] = await govFlowAgentService.getSessions();

      const files: TaxFile[] = convs.map((conv) => ({
        id: conv.id,
        name: conv.title,
        type: detectFileType(conv.analysisData?.type_document || conv.type) as any,
        company: conv.analysisData?.author || conv.title.split(" - ")[0] || "Entreprise",
        fiscalYear: new Date(conv.lastActivity).getFullYear(),
        status: conv.status || "processing",
        submissionDate: new Date(conv.lastActivity),
        complianceRate: conv.status === "validated" ? 100 : conv.status === "anomalies" ? 88 : 92,
        documentId: conv.documentId,
      }));

      setTaxFiles(files);

      if (files.length > 0 && !activeFile) {
        setActiveFile(files[0]);
        loadAnalysisFromConversation(files[0]);
      }
    } catch (err) {
      console.error("Erreur chargement conversations", err);
    }
  };

  // Fonction pour détecter le type de fichier à partir du résultat API
  const detectFileType = (typeDocument: string): string => {
    if (!typeDocument) return "DOCUMENT";
    
    const lowerType = typeDocument.toLowerCase();
    
    if (lowerType.includes("tva") || lowerType.includes("vat")) return "VAT";
    if (lowerType.includes("is") || lowerType.includes("impôt société") || lowerType.includes("corporate")) return "IS";
    if (lowerType.includes("cv") || lowerType.includes("curriculum") || lowerType.includes("resume")) return "CV";
    if (lowerType.includes("facture") || lowerType.includes("invoice")) return "FACTURE";
    if (lowerType.includes("contrat") || lowerType.includes("contract")) return "CONTRAT";
    if (lowerType.includes("cvae")) return "CVAE";
    if (lowerType.includes("das2")) return "DAS2";
    if (lowerType.includes("payroll") || lowerType.includes("paie")) return "PAYROLL";
    if (lowerType.includes("customs") || lowerType.includes("douane")) return "CUSTOMS";
    
    return "DOCUMENT";
  };

  const loadAnalysisFromConversation = (file: TaxFile) => {
    const convs = govFlowAgentService.getStoredConversations();
    const conv = convs.find(c => c.id === file.id);
    if (!conv?.analysisData) {
      setMessages([
        {
          id: "no-analysis",
          text: "Aucune analyse disponible pour ce document.",
          sender: "ai",
          timestamp: new Date(),
        },
      ]);
      return;
    }

    const data = conv.analysisData;
    const text = formatApiResponse(file.name, data);

    setMessages([
      {
        id: "loaded-analysis",
        text,
        sender: "ai",
        timestamp: new Date(),
        analysis: data,
      },
    ]);
  };

  // Fonction pour formater la réponse API comme dans Postman
  const formatApiResponse = (fileName: string, apiData: any): string => {
    // Prendre soit result.result soit directement les données
    const resultData = apiData.result?.result || apiData.result || apiData;
    
    return `📄 Document analysé : ${fileName}

🎯 Tâche effectuée : ${apiData.task || "classification"}

📋 Résultat d'analyse :
${resultData.type_document ? `Type de document : ${resultData.type_document}\n` : ''}
${resultData.author ? `Auteur : ${resultData.author}\n` : ''}
${resultData.date ? `Date : ${resultData.date}\n` : ''}
${resultData.relevant_department ? `Service concerné : ${resultData.relevant_department}\n` : ''}
${resultData.summary ? `\n📝 Résumé :\n${resultData.summary}\n` : ''}
${resultData.key_information ? `\n🔑 Informations clés :\n${resultData.key_information}` : ''}
${Object.keys(resultData).length === 0 ? '\n⚠️ Aucune donnée structurée trouvée dans le document.' : ''}`;
  };

  const handleFileUpload = async (file: File, userQuery?: string) => {
    setIsUploading(true);

    try {
      // Ajouter le message utilisateur s'il y a une query
      if (userQuery && userQuery.trim()) {
        const userMessage: Message = {
          id: `user-${Date.now()}`,
          text: userQuery,
          sender: "user",
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, userMessage]);
      }

      // Message système pour le téléchargement
      const uploadMessage: Message = {
        id: `upload-${Date.now()}`,
        text: `📤 Téléchargement du fichier : ${file.name}`,
        sender: "system",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, uploadMessage]);

      // Appel API
      const response = await govFlowAgentService.analyzeDocument(file, userQuery);
      
      // Formater la réponse
      const formattedResponse = formatApiResponse(file.name, response.result || response);

      // Message AI avec la réponse formatée
      const aiMessage: Message = {
        id: `ai-${Date.now()}`,
        text: formattedResponse,
        sender: "ai",
        timestamp: new Date(),
        analysis: response.result?.result || response.result,
      };

      setMessages(prev => [...prev, aiMessage]);

      // Déterminer le type de fichier à partir de l'analyse
      const resultData = response.result?.result || response.result || {};
      const fileType = detectFileType(resultData.type_document);

      // Créer le nouveau fichier avec le bon type
      const newFile: TaxFile = {
        id: `doc-${response.document_id}`,
        name: file.name,
        type: fileType,
        company: resultData.author || file.name.split(".")[0] || "Entreprise",
        fiscalYear: new Date().getFullYear(),
        status: "processing",
        submissionDate: new Date(),
        complianceRate: 92,
        documentId: response.document_id,
      };

      // Mettre à jour l'état
      setActiveFile(newFile);
      setTaxFiles(prev => [newFile, ...prev.filter(f => f.id !== newFile.id)]);

      // Recharger les conversations
      await loadConversations();

    } catch (error: any) {
      console.error("Erreur upload:", error);
      setMessages(prev => [...prev, {
        id: "error",
        text: `❌ Erreur lors de l'analyse :\n${error.message || "Échec de l'analyse du document"}`,
        sender: "system",
        timestamp: new Date(),
      }]);
    } finally {
      setIsUploading(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() && attachedFiles.length === 0) return;

    const filesToSend = [...attachedFiles];
    const query = input;

    // Nettoyer les champs
    setInput("");
    setAttachedFiles([]);

    // Si des fichiers sont attachés
    if (filesToSend.length > 0) {
      for (const file of filesToSend) {
        await handleFileUpload(file, query || undefined);
      }
    } else if (query.trim()) {
      // Si seulement du texte
      const userMessage: Message = {
        id: `user-${Date.now()}`,
        text: query,
        sender: "user",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, userMessage]);

      // Réponse AI pour du texte seul
      setTimeout(() => {
        const aiMessage: Message = {
          id: `ai-${Date.now()}`,
          text: "Pour une analyse complète, veuillez m'envoyer un document (PDF, Word, etc.).\n\nExemples de questions avec documents :\n• \"Quel est le type de ce document ?\"\n• \"Résume-moi ce contrat\"\n• \"Quel service doit traiter cette demande ?\"\n• \"Qui est l'auteur de ce document ?\"",
          sender: "ai",
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, aiMessage]);
      }, 800);
    }
  };

  const handleFileClick = (file: TaxFile) => {
    setActiveFile(file);
    loadAnalysisFromConversation(file);
    setSidebarOpen(false);
  };

  const startNewChat = () => {
    setActiveFile(null);
    setMessages([
      {
        id: "new",
        text: "Nouvelle conversation démarrée. Envoyez un document pour que je l'analyse.",
        sender: "ai",
        timestamp: new Date(),
      },
    ]);
  };

  const handleExport = () => {
    if (!activeFile) return;
    const text = messages.find(m => m.analysis)?.text || "Aucune analyse à exporter";
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GovFlow_Analyse_${activeFile.name.replace(/[^a-z0-9]/gi, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusColor = (status: string) => {
    const map: Record<string, string> = {
      validated: "text-green-600 bg-green-50",
      processing: "text-blue-600 bg-blue-50",
      anomalies: "text-amber-600 bg-amber-50",
      archived: "text-gray-600 bg-gray-50",
    };
    return map[status] || "text-gray-600 bg-gray-50";
  };

  const getStatusIcon = (status: string) => {
    const map: Record<string, JSX.Element> = {
      validated: <FiCheckCircle className="text-green-500" />,
      processing: <FiAlertTriangle className="text-blue-500" />,
      anomalies: <FiAlertTriangle className="text-amber-500" />,
      archived: <FiFileText className="text-gray-500" />,
    };
    return map[status] || <FiFileText className="text-gray-500" />;
  };

  const getTypeColor = (type: string) => {
    const map: Record<string, string> = {
      VAT: "bg-purple-100 text-purple-700",
      IS: "bg-blue-100 text-blue-700",
      CVAE: "bg-indigo-100 text-indigo-700",
      DAS2: "bg-pink-100 text-pink-700",
      PAYROLL: "bg-amber-100 text-amber-700",
      CUSTOMS: "bg-emerald-100 text-emerald-700",
      CV: "bg-cyan-100 text-cyan-700",
      FACTURE: "bg-rose-100 text-rose-700",
      CONTRAT: "bg-lime-100 text-lime-700",
      DOCUMENT: "bg-gray-100 text-gray-700",
    };
    return map[type] || "bg-gray-100 text-gray-700";
  };

  return (
    <div className="h-screen bg-gradient-to-br from-slate-50 to-indigo-50">
      <div className="h-full max-w-7xl mx-auto px-4 py-4">
        <div className="bg-white rounded-2xl shadow-xl h-full flex flex-col overflow-hidden">

          {/* Header */}
          <div className="px-6 py-4 border-b bg-gradient-to-r from-indigo-50 to-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setSidebarOpen(!sidebarOpen)} 
                  className="lg:hidden text-gray-600 hover:text-gray-900"
                >
                  <FiMenu size={22} />
                </button>
                <div className="w-12 h-12 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-xl flex items-center justify-center">
                  <FiTrendingUp className="text-white" size={24} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">GovFlow Tax</h1>
                  <p className="text-sm text-gray-600">Assistant Fiscal IA</p>
                </div>
              </div>
              <button 
                onClick={startNewChat} 
                className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:opacity-90 transition"
              >
                <FiPlus size={18} />
                <span>Nouveau</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex overflow-hidden">

            {/* Sidebar */}
            <div className={`
              ${sidebarOpen ? "absolute inset-0 z-40 bg-white" : "hidden"}
              lg:relative lg:flex lg:w-80 xl:w-96 bg-gray-50 border-r flex-col
            `}>
              <div className="p-5 bg-white border-b flex justify-between items-center">
                <h3 className="text-lg font-bold text-gray-900">Documents analysés</h3>
                {sidebarOpen && (
                  <button 
                    onClick={() => setSidebarOpen(false)} 
                    className="lg:hidden text-gray-500 hover:text-gray-700"
                  >
                    <FiX size={20} />
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {taxFiles.length === 0 ? (
                  <div className="text-center py-10">
                    <FiFileText className="mx-auto text-gray-400 mb-2" size={48} />
                    <p className="text-gray-500">Aucun document analysé</p>
                  </div>
                ) : (
                  taxFiles.map((file) => (
                    <div
                      key={file.id}
                      onClick={() => handleFileClick(file)}
                      className={`
                        p-4 rounded-xl cursor-pointer border bg-white transition-all
                        ${activeFile?.id === file.id 
                          ? "border-indigo-400 bg-indigo-50 shadow-sm" 
                          : "border-gray-200 hover:border-indigo-200 hover:shadow"
                        }
                      `}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(file.status)}
                          <span className={`px-2 py-1 rounded-lg text-xs font-medium ${getTypeColor(file.type)}`}>
                            {file.type}
                          </span>
                        </div>
                        <span className={`px-2 py-1 rounded-lg text-xs font-medium ${getStatusColor(file.status)}`}>
                          {file.status}
                        </span>
                      </div>
                      <h4 className="font-semibold text-sm mb-1 truncate text-gray-900">{file.name}</h4>
                      <div className="flex justify-between items-center text-xs text-gray-500 mt-3">
                        <div className="flex items-center gap-1">
                          <FiCalendar size={12} />
                          {format(file.submissionDate, "dd MMM yyyy")}
                        </div>
                        <div className="flex items-center gap-1">
                          <FiPercent size={12} />
                          {file.complianceRate}%
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-5 border-t bg-white">
                <button 
                  onClick={handleExport}
                  className="w-full p-3 border border-gray-200 rounded-lg hover:border-indigo-300 text-indigo-600 font-medium text-sm transition"
                >
                  Exporter l'analyse
                </button>
              </div>
            </div>

            {/* Chat */}
            <div className="flex-1 flex flex-col">
              <div className="px-6 py-4 border-b bg-white">
                <h2 className="text-xl font-bold text-gray-900">{activeFile?.name || "Nouvelle discussion"}</h2>
                {activeFile && (
                  <p className="text-sm text-gray-600 mt-1">
                    {activeFile.company} • {activeFile.fiscalYear} • {activeFile.complianceRate}% conforme
                  </p>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
                <div className="space-y-6 max-w-3xl mx-auto">
                  {messages.map((msg) => (
                    <div 
                      key={msg.id} 
                      className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div className={`
                        max-w-2xl rounded-2xl px-5 py-4 shadow-sm
                        ${msg.sender === "user" 
                          ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white" 
                          : msg.sender === "system" 
                            ? "bg-gray-100 text-gray-700 border border-gray-200"
                            : "bg-white border border-gray-200 text-gray-800"
                        }
                      `}>
                        <div className="whitespace-pre-wrap text-sm leading-relaxed">
                          {msg.text}
                        </div>
                        <div className={`
                          text-xs opacity-70 mt-3 pt-3 border-t
                          ${msg.sender === "user" 
                            ? "border-white border-opacity-20 text-indigo-200" 
                            : "border-gray-200 text-gray-500"
                          }
                        `}>
                          {format(msg.timestamp, "HH:mm")}
                          {msg.sender === "ai" && " • GovFlow Assistant"}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Input */}
              <div className="border-t bg-white px-6 py-5">
                <div className="max-w-3xl mx-auto">
                  {attachedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-4">
                      {attachedFiles.map((f, i) => (
                        <div 
                          key={i} 
                          className="inline-flex items-center gap-2 bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 text-sm px-4 py-2 rounded-xl border border-indigo-100"
                        >
                          <FiFileText size={14} />
                          <span className="truncate max-w-48">{f.name}</span>
                          <button 
                            onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))}
                            className="hover:text-indigo-900 text-lg leading-none"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3 border border-gray-200 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-200 transition">
                    <button 
                      onClick={() => fileInputRef.current?.click()} 
                      className="text-gray-500 hover:text-indigo-600 transition"
                      disabled={isUploading}
                      title="Joindre un document"
                    >
                      <FiPaperclip size={20} />
                    </button>
                    <input 
                      ref={fileInputRef} 
                      type="file" 
                      multiple 
                      onChange={(e) => e.target.files && setAttachedFiles(prev => [...prev, ...Array.from(e.target.files!)])} 
                      className="hidden" 
                      accept=".pdf,.docx,.txt,.xlsx,.xls,.csv,.jpg,.jpeg,.png" 
                    />
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                      placeholder="Posez une question ou joignez un document..."
                      className="flex-1 bg-transparent outline-none text-gray-800 placeholder-gray-500"
                      disabled={isUploading}
                    />
                    <button
                      onClick={sendMessage}
                      disabled={isUploading || (!input.trim() && attachedFiles.length === 0)}
                      className={`
                        p-3 rounded-xl transition
                        ${(input.trim() || attachedFiles.length > 0) && !isUploading
                          ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:opacity-90"
                          : "bg-gray-300 text-gray-500 cursor-not-allowed"
                        }
                      `}
                    >
                      {isUploading ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <FiSend size={20} />
                      )}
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