// src/pages/SmartDocsChat.tsx – Version finale SOFTPREMIUM 2025
import React, { useState, useRef, useEffect } from "react";
import { FiUpload, FiSend, FiPaperclip, FiMenu, FiX, FiFileText, FiClock } from "react-icons/fi";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  file?: string;
}

interface Conversation {
  id: string;
  title: string;
  date: string;
  preview: string;
  messages: Message[];
}

const SmartDocsChat: React.FC = () => {
  const [currentConversation, setCurrentConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const conversations: Conversation[] = [
    { id: "1", title: "Contrat de location – Paris 16e", date: "25 nov.", preview: "Résumé demandé", messages: [
      { id: "m1", role: "user", content: "Document joint : **contrat-location.pdf**", file: "contrat-location.pdf" },
      { id: "m2", role: "assistant", content: "Document analysé (8 pages)\n\n• Durée : 3 ans renouvelable\n• Loyer : 2 400 €/mois\n• Dépôt de garantie : 4 800 €\n• Préavis : 3 mois\n\nSouhaitez-vous un résumé détaillé ?" },
    ]},
    { id: "2", title: "Facture EDF – Octobre", date: "24 nov.", preview: "128,40 € extrait", messages: [
      { id: "m3", role: "user", content: "Ma facture EDF", file: "facture.pdf" },
      { id: "m4", role: "assistant", content: "**128,40 €** – Facture payée\nConsommation : 412 kWh\nProchaine estimée : ~135 €" },
    ]},
    { id: "3", title: "Bail commercial Lyon", date: "18 nov.", preview: "Analyse complète", messages: [
      { id: "m5", role: "user", content: "Analyse ce bail" },
      { id: "m6", role: "assistant", content: "Bail conforme – 9 ans ferme\nLoyer : 48 000 € HT/an\nIndexation : ILAT" },
    ]},
  ];

  const loadConversation = (conv: Conversation) => {
    setCurrentConversation(conv);
    setMessages(conv.messages);
    setSidebarOpen(false);
  };

  useEffect(() => {
    if (!currentConversation) {
      setMessages([{
        id: "welcome",
        role: "assistant",
        content: "Bonjour ! Je suis **Smart Docs**.\n\nSélectionnez une conversation à gauche ou envoyez-moi un document pour commencer.",
      }]);
    }
  }, [currentConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim()) return;
    const newMsg: Message = { id: Date.now().toString(), role: "user", content: input };
    setMessages(prev => [...prev, newMsg]);
    setInput("");
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col antialiased">
      {/* Header premium */}
      <div className="bg-white border-b border-gray-200 px-6 py-5">
        <div className="max-w-5xl mx-auto text-center">
          <h1 className="text-3xl font-bold text-gray-900">Smart Docs</h1>
          {currentConversation && (
            <p className="text-gray-600 mt-1.5 text-sm font-medium tracking-wide">{currentConversation.title}</p>
          )}
        </div>
      </div>

      <div className="flex-1 flex relative overflow-hidden">
        {/* Sidebar douce et moderne */}
        <div className={`absolute inset-y-0 left-0 w-80 bg-white border-r border-gray-200 shadow-lg transform transition-transform duration-300 ease-out z-10 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="flex flex-col h-full">
            <div className="p-5 border-b border-gray-200 flex items-center justify-between">
              <h2 className="font-semibold text-gray-800 text-lg">Historique</h2>
              <button onClick={() => setSidebarOpen(false)} className="text-gray-500 hover:text-gray-700 transition">
                <FiX size={22} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {conversations.map(conv => (
                <div
                  key={conv.id}
                  onClick={() => loadConversation(conv)}
                  className={`p-4 rounded-2xl cursor-pointer transition-all duration-200 hover:bg-gray-100 hover:shadow-sm ${
                    currentConversation?.id === conv.id 
                      ? "bg-indigo-50 border border-indigo-300 shadow-sm" 
                      : "border border-transparent"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <FiFileText className="text-gray-400 mt-0.5 flex-shrink-0" size={17} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 text-sm truncate">{conv.title}</p>
                      <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                        <FiClock size={11} /> {conv.date} • {conv.preview}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bouton ouvrir sidebar */}
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="absolute left-4 top-6 z-20 p-3 bg-white border border-gray-300 rounded-r-xl shadow-md hover:shadow-lg transition-all hover:scale-105"
          >
            <FiMenu size={23} className="text-gray-700" />
          </button>
        )}

        {/* Messages */}
        <div className={`flex-1 overflow-y-auto px-6 py-8 transition-all duration-300 ${sidebarOpen ? "ml-80" : "ml-0"}`}>
          <div className="max-w-4xl mx-auto space-y-6">
            {messages.map(msg => (
              <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-2xl rounded-3xl px-6 py-4 shadow-sm transition-all ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white"
                    : "bg-white border border-gray-200 text-gray-800"
                }`}>
                  {msg.file && (
                    <div className="mb-3 flex items-center gap-2 text-sm opacity-90">
                      <FiPaperclip size={15} /> {msg.file}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap text-sm leading-relaxed" dangerouslySetInnerHTML={{
                    __html: msg.content
                      .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
                      .replace(/\n/g, "<br>")
                  }} />
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>
      </div>

      {/* Zone saisie ultra propre */}
      <div className="border-t border-gray-200 bg-white p-6">
        <div className="max-w-4xl mx-auto flex gap-4 items-end">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-4 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl transition hover:scale-105"
          >
            <FiUpload size={25} />
          </button>
          <input type="file" ref={fileInputRef} className="hidden" accept=".pdf,.docx,.xlsx,.txt,.jpg,.png" />

          <div className="flex-1 relative">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSend())}
              placeholder="Posez votre question ou donnez une instruction..."
              className="w-full p-4 pr-16 bg-gray-50 border border-gray-300 rounded-3xl resize-none focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 text-gray-900 placeholder-gray-500 transition-all duration-200"
              rows={2}
            />
            <button
              onClick={handleSend}
              className="absolute right-3 bottom-3 p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl transition-all hover:scale-110 shadow-lg"
            >
              <FiSend size={21} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SmartDocsChat;