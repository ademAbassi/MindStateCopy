import React, { useState, useRef } from "react";
import axios from "axios";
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
}

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

const FinanceAgentInterface: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Bienvenue dans **Finance Intelligence Pro**\n\nEnvoyez-moi votre bilan, compte de résultat ou trésorerie (Excel/CSV)\n\nJe calcule instantanément tous vos ratios, détecte les risques et génère un rapport PDF pro en 1 clic",
    },
  ]);
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async () => {
    if (!file || uploading) return;

    setUploading(true);
    setMessages(prev => [...prev, { role: "user", file }]);

    const form = new FormData();
    form.append("file", file);

    try {
      const res = await axios.post(`${API_BASE}/file/initialize`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const { session_id, file_id } = res.data;
      setSessionId(session_id);

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: `Fichier **${file.name}** chargé avec succès !\n\nSession active : \`${session_id.slice(0, 8)}...\`\n\nVous pouvez maintenant me poser toutes vos questions financières.`,
        },
      ]);
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || "Impossible d’analyser le fichier. Vérifiez le format (Excel/CSV).";
      setMessages(prev => [...prev, { role: "assistant", content: `Erreur : ${errorMsg}` }]);
    } finally {
      setUploading(false);
      setFile(null);
    }
  };

  const sendMessage = async () => {
    if ((!input.trim() && !file) || uploading || thinking) return;

    if (file) {
      handleFileUpload();
      setInput("");
      return;
    }

    if (!sessionId) {
      setMessages(prev => [...prev, { role: "assistant", content: "Veuillez d’abord uploader un fichier Excel/CSV." }]);
      return;
    }

    const userMsg = input.trim();
    setMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setInput("");
    setThinking(true);

    try {
      const res = await axios.post(`${API_BASE}/api/chat/chat`, {
        user_query: userMsg,
        session_id: sessionId,
      });

      const { result } = res.data;
      const { response, kpis, pdf_url } = result || {};

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: response || "Analyse effectuée.",
          kpis: kpis || undefined,
          pdfUrl: pdf_url || undefined,
        },
      ]);
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || "Le serveur ne répond pas. Réessayez dans quelques instants.";
      setMessages(prev => [...prev, { role: "assistant", content: `Erreur : ${errorMsg}` }]);
    } finally {
      setThinking(false);
    }
  };

  return (
    // SEULE LIGNE CHANGÉE → fond blanc
    <div className="min-h-screen bg-white text-gray-900 flex flex-col overflow-hidden">

      {/* Header Premium - même design, fond blanc */}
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
          {sessionId && (
            <div className="px-6 py-3 bg-emerald-100 rounded-full border border-emerald-300 text-emerald-800 font-bold text-sm">
              Session active
            </div>
          )}
        </div>
      </div>

      {/* Chat - même design, juste fond blanc */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-6 py-8">
        <div className="h-[calc(100vh-180px)] bg-white rounded-3xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden">

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-thin scrollbar-thumb-gray-300">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-3xl ${msg.role === "user" ? "mr-4" : "ml-4"}`}>

                  {msg.file && (
                    <div className="group relative inline-block">
                      <div className="bg-gradient-to-br from-emerald-600/80 to-cyan-600/80 rounded-3xl p-6 shadow-2xl border border-emerald-400/50">
                        <div className="flex items-center gap-5">
                          <FileSpreadsheet className="w-14 h-14 text-white drop-shadow-lg" />
                          <div>
                            <p className="text-xl font-bold text-white">{msg.file.name}</p>
                            <p className="text-emerald-200">{(msg.file.size / 1024 / 1024).toFixed(2)} MB</p>
                          </div>
                        </div>
                      </div>
                      <div className="absolute -top-2 -right-2 bg-gradient-to-r from-emerald-400 to-cyan-400 text-black text-xs font-black px-4 py-1.5 rounded-full shadow-xl">
                        Envoyé
                      </div>
                    </div>
                  )}

                  {msg.content && (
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
                        <a
                          href={msg.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-8 inline-flex items-center gap-4 px-8 py-5 bg-gradient-to-r from-emerald-500 via-emerald-600 to-cyan-600 rounded-2xl font-black text-lg hover:scale-110 transition-all shadow-2xl hover:shadow-emerald-500/50 text-white"
                        >
                          <FileCheck className="w-8 h-8" />
                          Télécharger le rapport PDF
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {thinking && (
              <div className="flex justify-start">
                <div className="bg-gray-50 px-8 py-5 rounded-3xl border border-gray-200">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                </div>
              </div>
            )}
          </div>

          {/* Input Zone - fond blanc */}
          <div className="p-6 border-t border-gray-200 bg-gray-50">
            {file && (
              <div className="mb-5 p-5 bg-white rounded-2xl border border-emerald-300 flex items-center justify-between shadow">
                <div className="flex items-center gap-4">
                  <FileSpreadsheet className="w-10 h-10 text-emerald-600" />
                  <span className="text-lg font-semibold text-gray-800">{file.name}</span>
                </div>
                <button onClick={() => setFile(null)} className="text-red-500 hover:text-red-600">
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
                onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])}
              />

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                placeholder={sessionId ? "Posez votre question financière..." : "Commencez par uploader un fichier"}
                className="flex-1 bg-white border border-gray-300 rounded-2xl px-8 py-5 text-lg focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 transition-all placeholder-gray-500"
              />

              <button
                onClick={sendMessage}
                disabled={uploading || thinking || (!input.trim() && !file)}
                className="px-10 py-5 bg-gradient-to-r from-emerald-500 via-emerald-600 to-cyan-600 rounded-2xl font-black text-xl hover:scale-110 transition-all shadow-2xl hover:shadow-emerald-500/70 disabled:opacity-60 text-white flex items-center gap-3"
              >
                {uploading || thinking ? (
                  <Loader2 className="w-8 h-8 animate-spin" />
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