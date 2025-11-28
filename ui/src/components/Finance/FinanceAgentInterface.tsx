import React, { useState, useRef } from "react";
import { financeAgentService } from "../../api/apiService";
import {
  Upload, Send, Download, FileSpreadsheet, Loader2,
  Paperclip, X, Sparkles, TrendingUp, FileCheck
} from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content?: string;
  file?: File;
  kpis?: Record<string, any>;
  pdfUrl?: string;
  timestamp?: Date;
}

const FinanceAgentInterface: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Bienvenue dans **Finance Intelligence Pro**\n\nEnvoyez-moi votre bilan, compte de résultat ou trésorerie (Excel/CSV)\n\nJe calcule instantanément tous vos ratios, détecte les risques et génère un rapport PDF pro en 1 clic",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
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
      const response = await financeAgentService.uploadFile(file);
      const { session_id } = response;
      
      setSessionId(session_id);

      if (userMessage && userMessage.trim()) {
        setThinking(true);
        try {
          const chatResponse = await financeAgentService.sendMessage(userMessage.trim(), session_id);
          const { result } = chatResponse;

          setMessages(prev => [
            ...prev,
            {
              role: "assistant",
              content: result.response || "Analyse effectuée.",
              kpis: result.kpis || undefined,
              pdfUrl: result.pdf_url || undefined,
              timestamp: new Date(),
            },
          ]);
        } catch (chatError: any) {
          setMessages(prev => [
            ...prev,
            {
              role: "assistant",
              content: `Erreur lors de l'analyse: ${chatError.message}`,
              timestamp: new Date(),
            },
          ]);
        } finally {
          setThinking(false);
        }
      } else {
        setMessages(prev => [
          ...prev,
          {
            role: "assistant",
            content: `✅ Fichier **${file.name}** chargé avec succès !`,
            timestamp: new Date(),
          },
        ]);
      }
    } catch (error: any) {
      const errorMsg = error.message || "Impossible d'analyser le fichier. Vérifiez le format (Excel/CSV).";
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: `❌ ${errorMsg}`,
        timestamp: new Date(),
      }]);
    } finally {
      setUploading(false);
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
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "📁 Veuillez d'abord uploader un fichier Excel/CSV.",
        timestamp: new Date(),
      }]);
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
      const response = await financeAgentService.sendMessage(userMsg, sessionId);
      const { result } = response;

      let content = result.response || "Analyse effectuée.";
      if (result.pdf_url) {
        content = "📊 Votre rapport PDF est prêt !";
      }

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: content,
          kpis: result.kpis || undefined,
          pdfUrl: result.pdf_url || undefined,
          timestamp: new Date(),
        },
      ]);
    } catch (error: any) {
      const errorMsg = error.message || "Le serveur ne répond pas. Réessayez dans quelques instants.";
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: `❌ ${errorMsg}`,
        timestamp: new Date(),
      }]);
    } finally {
      setThinking(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      e.target.value = '';
    }
  };

  // SOLUTION CORRIGÉE POUR TÉLÉCHARGEMENT PDF AVEC SUPPORT MINIO
  const downloadPDF = async (pdfUrl: string) => {
    try {
      const date = new Date();
      const formattedDate = date.toISOString().split('T')[0];
      const customFileName = `MindState_Rapport_${formattedDate}.pdf`;
      
      console.log("🔄 Tentative de téléchargement...");
      console.log("📄 URL PDF reçue:", pdfUrl);
      
      // CORRECTION : Gérer les URLs Minio internes
      const getAccessibleUrl = (url: string): string => {
        // Si c'est une URL Minio interne, utiliser le proxy backend
        if (url.includes('minio:9000')) {
          // Extraire le nom du fichier
          const match = url.match(/\/mindstate\/(kpi_report_[^?]+)/);
          if (match) {
            const filename = match[1];
            console.log("🔧 Conversion URL Minio interne vers proxy:", filename);
            return `/api/proxy-pdf?filename=${encodeURIComponent(filename)}`;
          }
        }
        return url;
      };

      const accessibleUrl = getAccessibleUrl(pdfUrl);
      console.log("🔗 URL accessible:", accessibleUrl);

      // Méthode 1: Téléchargement via proxy backend (pour Minio)
      const downloadViaProxy = async () => {
        try {
          // Si c'est une URL Minio, utiliser le proxy
          if (accessibleUrl.includes('/api/proxy-pdf')) {
            const response = await fetch(accessibleUrl);
            if (response.ok) {
              const blob = await response.blob();
              
              if (blob.size === 0) {
                console.log("❌ Blob vide du proxy");
                return false;
              }
              
              const blobUrl = window.URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = blobUrl;
              link.download = customFileName;
              link.style.display = 'none';
              
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              
              setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100);
              
              console.log("✅ PDF téléchargé via proxy Minio");
              return true;
            }
          }
          return false;
        } catch (error) {
          console.log("❌ Erreur proxy download:", error);
          return false;
        }
      };

      // Méthode 2: Téléchargement direct pour URLs normales
      const directDownload = async () => {
        try {
          // Pour les URLs non-Minio, utiliser le téléchargement direct
          if (!accessibleUrl.includes('/api/proxy-pdf')) {
            const response = await fetch(accessibleUrl);
            if (response.ok) {
              const blob = await response.blob();
              
              if (blob.size === 0) {
                console.log("❌ Blob vide du téléchargement direct");
                return false;
              }
              
              const blobUrl = window.URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = blobUrl;
              link.download = customFileName;
              link.style.display = 'none';
              
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              
              setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100);
              
              console.log("✅ PDF téléchargé directement");
              return true;
            }
          }
          return false;
        } catch (error) {
          console.log("❌ Erreur direct download:", error);
          return false;
        }
      };

      // Méthode 3: Téléchargement simple (fallback)
      const simpleDownload = () => {
        const link = document.createElement('a');
        link.href = accessibleUrl;
        link.download = customFileName;
        link.target = '_blank';
        link.style.display = 'none';
        
        link.setAttribute('download', customFileName);
        link.setAttribute('type', 'application/pdf');
        
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          document.body.removeChild(link);
        }, 100);
        
        console.log("📥 Téléchargement simple initié");
      };

      // Méthode 4: Ouvrir dans nouvel onglet
      const openInNewTab = () => {
        console.log("🌐 Ouverture dans nouvel onglet");
        window.open(accessibleUrl, '_blank', 'noopener,noreferrer');
      };

      // Essayer dans l'ordre :
      console.log("🔄 Essai méthode 1: Proxy backend...");
      const proxySuccess = await downloadViaProxy();
      
      if (!proxySuccess) {
        console.log("🔄 Essai méthode 2: Téléchargement direct...");
        const directSuccess = await directDownload();
        
        if (!directSuccess) {
          console.log("🔄 Essai méthode 3: Téléchargement simple...");
          simpleDownload();
          
          // Fallback pour Safari
          const userAgent = navigator.userAgent.toLowerCase();
          const isSafari = /safari/.test(userAgent) && !/chrome/.test(userAgent);
          
          if (isSafari) {
            console.log("🦁 Safari détecté - Fallback nouvel onglet");
            setTimeout(openInNewTab, 1000);
          }
        }
      }

    } catch (error) {
      console.error("❌ Erreur totale de téléchargement:", error);
      // Dernier recours: ouvrir dans nouvel onglet
      window.open(pdfUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const resetFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFile(null);
  };

  return (
    <div className="min-h-screen bg-white text-gray-900 flex flex-col overflow-hidden">
      {/* Header Premium */}
      <div className="relative border-b border-gray-200 backdrop-blur-2xl bg-white/90">
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/5 via-cyan-600/5 to-emerald-600/5 blur-3xl"></div>
        <div className="relative max-w-7xl mx-auto px-8 py-6 flex items-center justify-between">
          <div className="flex items-center gap-5">
            <div className="relative">
              <div className="absolute inset-0 rounded-3xl bg-emerald-500/30 blur-2xl animate-pulse"></div>
              <div className="relative w-16 h-16 rounded-3xl bg-gradient-to-br from-emerald-400 via-emerald-600 to-cyan-600 p-4 shadow-2xl ring-4 ring-emerald-500/20">
                <TrendingUp className="w-full h-full text-white" />
              </div>
            </div>
            <div>
              <h1 className="text-4xl font-black bg-gradient-to-r from-emerald-600 to-cyan-600 bg-clip-text text-transparent">
                Finance Intelligence Pro
              </h1>
              <p className="text-emerald-700 flex items-center gap-2">
                <Sparkles className="w-5 h-5" /> Analyse avancée • Rapports PDF • IA financière
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-600 font-medium">
              {formatDate(new Date())}
            </div>
            {sessionId && (
              <div className="px-6 py-3 bg-emerald-100 rounded-full border border-emerald-300 text-emerald-800 font-bold text-sm flex items-center gap-2">
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                Session active
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Chat Container */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-6 py-8">
        <div className="h-[calc(100vh-180px)] bg-white rounded-3xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden">
          
          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-thin scrollbar-thumb-gray-300">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-3xl ${msg.role === "user" ? "mr-4" : "ml-4"}`}>
                  
                  <div className={`flex items-center gap-3 mb-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                    {msg.role === "assistant" && (
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                        <span className="text-xs font-semibold text-emerald-700">Finance AI</span>
                      </div>
                    )}
                    {msg.timestamp && (
                      <span className="text-xs text-gray-500">
                        {formatDate(msg.timestamp)}
                      </span>
                    )}
                    {msg.role === "user" && (
                      <span className="text-xs font-semibold text-emerald-700">Vous</span>
                    )}
                  </div>

                  {msg.file && (
                    <div className="group relative inline-block mb-3">
                      <div className="bg-gradient-to-br from-emerald-600/80 to-cyan-600/80 rounded-3xl p-6 shadow-2xl border border-emerald-400/50">
                        <div className="flex items-center gap-5">
                          <FileSpreadsheet className="w-14 h-14 text-white drop-shadow-lg" />
                          <div>
                            <p className="text-xl font-bold text-white">{msg.file.name}</p>
                            <p className="text-emerald-200">{(msg.file.size / 1024 / 1024).toFixed(2)} MB</p>
                            {msg.content && (
                              <p className="text-emerald-100 mt-2 text-sm">"{msg.content}"</p>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="absolute -top-2 -right-2 bg-gradient-to-r from-emerald-400 to-cyan-400 text-black text-xs font-black px-4 py-1.5 rounded-full shadow-xl">
                        📁 Fichier
                      </div>
                    </div>
                  )}

                  {msg.content && !msg.file && (
                    <div className={`relative p-6 rounded-3xl shadow-2xl ${
                      msg.role === "user"
                        ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white"
                        : "bg-gray-50 border border-gray-200 text-gray-800"
                    }`}>
                      <div className="absolute inset-0 rounded-3xl bg-gradient-to-r from-emerald-500/5 to-cyan-500/5 blur-xl -z-10"></div>
                      <p className="text-lg leading-relaxed whitespace-pre-wrap">{msg.content}</p>

                      {msg.kpis && (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 mt-8">
                          {Object.entries(msg.kpis).map(([key, value]) => (
                            <div key={key} className="relative group">
                              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 rounded-2xl blur-xl group-hover:blur-2xl transition-all"></div>
                              <div className="relative bg-white/80 backdrop-blur-xl rounded-2xl p-5 border border-emerald-300 text-center">
                                <p className="text-emerald-700 text-sm font-semibold uppercase tracking-wider">
                                  {key.replace(/_/g, " ")}
                                </p>
                                <p className="text-3xl font-black text-gray-900 mt-2">
                                  {typeof value === "number"
                                    ? key.includes("percent") || key.includes("margin")
                                      ? `${value.toFixed(1)}%`
                                      : value.toLocaleString("fr-FR")
                                    : value}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.pdfUrl && (
                        <div className="mt-8 flex flex-col gap-3">
                          <button
                            onClick={() => downloadPDF(msg.pdfUrl!)}
                            className="inline-flex items-center gap-4 px-8 py-5 bg-gradient-to-r from-emerald-500 via-emerald-600 to-cyan-600 rounded-2xl font-black text-lg hover:scale-105 transition-all shadow-2xl hover:shadow-emerald-500/50 text-white"
                          >
                            <FileCheck className="w-8 h-8" />
                            📥 TÉLÉCHARGER LE PDF DANS VOTRE PC
                          </button>
                          <p className="text-sm text-gray-600 text-center">
                            Si le téléchargement ne démarre pas automatiquement, <strong>cliquez droit → "Enregistrer le lien sous"</strong>
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {(thinking || uploading) && (
              <div className="flex justify-start">
                <div className="bg-gray-50 px-8 py-5 rounded-3xl border border-gray-200 flex items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                  <span className="text-gray-700">
                    {uploading ? "Upload en cours..." : "Analyse en cours..."}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Input Zone */}
          <div className="p-6 border-t border-gray-200 bg-gray-50">
            {file && (
              <div className="mb-5 p-5 bg-white rounded-2xl border border-emerald-300 flex items-center justify-between shadow">
                <div className="flex items-center gap-4">
                  <FileSpreadsheet className="w-10 h-10 text-emerald-600" />
                  <div>
                    <span className="text-lg font-semibold text-gray-800">{file.name}</span>
                    <p className="text-sm text-gray-600">
                      {input.trim() ? `Avec message: "${input}"` : "Prêt à être uploadé"}
                    </p>
                  </div>
                </div>
                <button onClick={resetFileInput} className="text-red-500 hover:text-red-600">
                  <X className="w-6 h-6" />
                </button>
              </div>
            )}

            <div className="flex gap-4 items-center">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="p-5 rounded-2xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 transition-all hover:scale-110 disabled:opacity-50"
              >
                <Paperclip className="w-7 h-7 text-emerald-700" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileChange}
              />

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={sessionId ? "Posez votre question financière..." : "Commencez par uploader un fichier"}
                className="flex-1 bg-white border border-gray-300 rounded-2xl px-8 py-5 text-lg focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 transition-all placeholder-gray-500"
              />

              <button
                onClick={sendMessage}
                disabled={uploading || thinking || (!input.trim() && !file)}
                className="px-10 py-5 bg-gradient-to-r from-emerald-500 via-emerald-600 to-cyan-600 rounded-2xl font-black text-xl hover:scale-105 transition-all shadow-2xl hover:shadow-emerald-500/70 disabled:opacity-60 text-white flex items-center gap-3"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-8 h-8 animate-spin" />
                    Upload...
                  </>
                ) : thinking ? (
                  <>
                    <Loader2 className="w-8 h-8 animate-spin" />
                    Analyse...
                  </>
                ) : (
                  <>
                    <Send className="w-7 h-7" />
                    Envoyer
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinanceAgentInterface;