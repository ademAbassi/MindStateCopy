import React, { useEffect, useRef, useState } from "react";
import {
  Loader2,
  Send,
  Zap,
  Code2,
  CheckSquare,
  Square,
  MessageSquare,
  Copy,
  Check,
  ChevronDown,
  History,
  Play,
  Save,
  X,
  Edit,
  Trash2,
  Clock,
  Folder,
  ExternalLink,
} from "lucide-react";
import { qaAgentService, SessionInfo } from "../../../api/qaAgentService";

type Tab = "chat" | "testcases" | "selenium" | "history";

interface TestCase {
  title: string;
  steps: string[];
  expected_result: string;
  priority?: string;
  checked?: boolean;
}

export default function QAAgentInterface() {
  const [started, setStarted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [seleniumCode, setSeleniumCode] = useState("");
  const [originalSeleniumCode, setOriginalSeleniumCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [historySessions, setHistorySessions] = useState<SessionInfo[]>([]);
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [editedCode, setEditedCode] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [selectedHistorySession, setSelectedHistorySession] = useState<SessionInfo | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const codeEditorRef = useRef<HTMLTextAreaElement>(null);

  // Charger l'historique local
  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const sessions = await qaAgentService.getAllSessions();
      // Trier par date (plus récent d'abord) et formater les dates
      const formattedSessions = sessions
        .sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime())
        .map(session => ({
          ...session,
          lastActivity: formatDate(session.lastActivity),
          title: session.title || `Session du ${new Date(session.lastActivity).toLocaleDateString()}`
        }));
      setHistorySessions(formattedSessions);
    } catch (error) {
      console.error("Erreur chargement historique:", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // Formater la date
  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / (3600000 * 24));

      if (diffMins < 1) {
        return "À l'instant";
      } else if (diffMins < 60) {
        return `Il y a ${diffMins} min`;
      } else if (diffHours < 24) {
        return `Il y a ${diffHours} h`;
      } else if (diffDays === 1) {
        return "Hier";
      } else if (diffDays < 7) {
        return `Il y a ${diffDays} j`;
      } else {
        return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
      }
    } catch {
      return dateString;
    }
  };

  // Charger une session historique
  const loadSession = async (session: SessionInfo) => {
    try {
      // Sauvegarder l'état actuel si on a une session en cours
      if (sessionId) {
        await saveCurrentSession();
      }

      // Restaurer l'état de la session historique
      setSessionId(session.id);
      setMessages(session.messages || [{
        role: "assistant",
        content: "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.",
      }]);
      setTestCases(session.testCases || []);
      setSeleniumCode(session.seleniumCode || "");
      setOriginalSeleniumCode(session.seleniumCode || "");
      setEditedCode(session.seleniumCode || "");
      setIsEditingCode(false);
      setSelectedHistorySession(session);
      
      // Passer à l'onglet chat
      setActiveTab("chat");
      
      // Marquer comme session courante
      qaAgentService.loadSession(session.id);
      
      // Scroll vers le bas
      scrollToBottom();
    } catch (error) {
      console.error("Erreur chargement session:", error);
    }
  };

  // Sauvegarder la session courante
  const saveCurrentSession = async () => {
    if (!sessionId) return;
    
    try {
      // Mettre à jour l'historique local avec les données actuelles
      const sessions = await qaAgentService.getAllSessions();
      const sessionIndex = sessions.findIndex(s => s.id === sessionId);
      
      if (sessionIndex !== -1) {
        sessions[sessionIndex] = {
          ...sessions[sessionIndex],
          messages,
          testCases,
          seleniumCode,
          lastActivity: new Date().toISOString(),
          messageCount: messages.length,
          testCasesCount: testCases.length,
          hasSeleniumCode: !!seleniumCode,
          preview: messages.length > 0 
            ? (messages[messages.length - 1].content.substring(0, 80) + "...") 
            : "Session vide",
          title: messages.length > 0 
            ? (messages[0].content.substring(0, 50) || `Session du ${new Date().toLocaleDateString()}`)
            : `Session du ${new Date().toLocaleDateString()}`
        };
        
        localStorage.setItem("qa_sessions_history", JSON.stringify(sessions));
      }
    } catch (error) {
      console.error("Erreur sauvegarde session:", error);
    }
  };

  // Supprimer une session historique
  const deleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Supprimer cette session ? Cette action est irréversible.")) {
      await qaAgentService.deleteSession(sessionId);
      await loadHistory();
      
      // Si on supprime la session courante, créer une nouvelle session
      if (sessionId === sessionId) {
        await startSession();
      }
    }
  };

  // Démarrer une nouvelle session
  const startSession = async () => {
    // Sauvegarder la session courante avant d'en créer une nouvelle
    if (sessionId) {
      await saveCurrentSession();
    }

    setIsThinking(true);
    try {
      const session_id = await qaAgentService.initialize();
      setSessionId(session_id);
      setMessages([
        {
          role: "assistant",
          content: "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.",
        },
      ]);
      setTestCases([]);
      setSeleniumCode("");
      setOriginalSeleniumCode("");
      setEditedCode("");
      setIsEditingCode(false);
      setSelectedHistorySession(null);
      setStarted(true);
      
      // Recharger l'historique
      await loadHistory();
      
      // Focus sur l'input
      setTimeout(() => inputRef.current?.focus(), 100);
    } catch {
      alert("Impossible de se connecter au serveur. Vérifiez votre connexion.");
    } finally {
      setIsThinking(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isThinking || !sessionId) return;

    const userMsg = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setIsThinking(true);

    try {
      const res = await qaAgentService.talk(sessionId, userMsg);

      // Nettoyage du texte affiché dans le chat
      let cleanResponse = res.response || "";
      cleanResponse = cleanResponse
        .replace(/```[\s\S]*?```/g, "[Code Selenium généré]")
        .replace(/Test Case \d+|TC\d+|### Cas de test.*/gi, "")
        .replace(/---[\s\S]*?---/g, "---")
        .trim();

      if (!cleanResponse) {
        cleanResponse = "Analyse terminée. Résultats disponibles dans les onglets.";
      }

      setMessages(prev => [...prev, { role: "assistant", content: cleanResponse }]);

      // Test Cases reçus directement du backend
      if (res.test_cases && res.test_cases.length > 0) {
        const newTestCases = res.test_cases.map((tc: any) => ({ 
          ...tc, 
          checked: false,
          steps: Array.isArray(tc.steps) ? tc.steps : [],
          expected_result: tc.expected_result || "Test réussi",
          priority: tc.priority || "Medium"
        }));
        setTestCases(newTestCases);
      }

      // Code Selenium reçu directement du backend
      if (res.selenium_code) {
        setSeleniumCode(res.selenium_code);
        setOriginalSeleniumCode(res.selenium_code);
        setEditedCode(res.selenium_code);
      }

      // Mettre à jour l'historique
      await saveCurrentSession();
      await loadHistory();

    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Erreur de connexion au serveur." }]);
    } finally {
      setIsThinking(false);
      inputRef.current?.focus();
      scrollToBottom();
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const toggleTestCase = (index: number) => {
    setTestCases(prev =>
      prev.map((tc, i) => (i === index ? { ...tc, checked: !tc.checked } : tc))
    );
  };

  const copyCode = () => {
    navigator.clipboard.writeText(seleniumCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Fonctions pour l'édition de code
  const startEditingCode = () => {
    setEditedCode(seleniumCode);
    setIsEditingCode(true);
    setTimeout(() => {
      codeEditorRef.current?.focus();
      codeEditorRef.current?.select();
    }, 100);
  };

  const cancelEditing = () => {
    setIsEditingCode(false);
    setEditedCode(seleniumCode);
  };

  const saveEditedCode = async () => {
    setSeleniumCode(editedCode);
    setIsEditingCode(false);
    
    // Mettre à jour l'historique
    await saveCurrentSession();
  };

  const runEditedCode = async () => {
    if (!sessionId) return;
    
    setIsThinking(true);
    try {
      const result = await qaAgentService.rerunWithCode(sessionId, editedCode, testCases);
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: `Code modifié exécuté :\n${result.results.substring(0, 200)}${result.results.length > 200 ? '...' : ''}` 
      }]);
      setSeleniumCode(editedCode);
      setIsEditingCode(false);
      
      // Mettre à jour l'historique
      await saveCurrentSession();
      await loadHistory();
      
      scrollToBottom();
    } catch (error) {
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Erreur lors de l'exécution du code modifié." 
      }]);
    } finally {
      setIsThinking(false);
    }
  };

  // Effets
  useEffect(() => {
    const loadInitialData = async () => {
      await loadHistory();
      
      // Charger la session courante si elle existe
      const current = await qaAgentService.getCurrentSession();
      if (current.sessionId && current.session) {
        setStarted(true);
        setSessionId(current.sessionId);
        setMessages(current.session.messages || [{
          role: "assistant",
          content: "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.",
        }]);
        setTestCases(current.session.testCases || []);
        setSeleniumCode(current.session.seleniumCode || "");
        setOriginalSeleniumCode(current.session.seleniumCode || "");
        setEditedCode(current.session.seleniumCode || "");
        setSelectedHistorySession(current.session);
      }
    };
    
    loadInitialData();
  }, []);

  // Sauvegarder automatiquement quand on quitte
  useEffect(() => {
    const handleBeforeUnload = () => {
      saveCurrentSession();
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [messages, testCases, seleniumCode, sessionId]);

  // Sauvegarder périodiquement
  useEffect(() => {
    const interval = setInterval(() => {
      if (started && sessionId) {
        saveCurrentSession();
      }
    }, 30000); // Toutes les 30 secondes
    
    return () => clearInterval(interval);
  }, [started, sessionId, messages, testCases, seleniumCode]);

  if (!started) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 flex items-center justify-center p-6">
        <div className="text-center max-w-2xl">
          <h1 className="text-5xl font-bold text-gray-900 mb-4">QA Automation Assistant</h1>
          <p className="text-xl text-gray-600 mb-12">
            Génération automatique de cas de test + code Selenium avec historique
          </p>
          <button
            onClick={startSession}
            disabled={isThinking}
            className="px-10 py-5 bg-indigo-600 text-white text-lg font-semibold rounded-2xl shadow-2xl hover:bg-indigo-700 transition-all flex items-center gap-3 mx-auto"
          >
            {isThinking ? <Loader2 className="w-6 h-6 animate-spin" /> : <Zap className="w-6 h-6" />}
            Démarrer une nouvelle session
          </button>
          
          {/* Afficher les sessions récentes sur la page d'accueil */}
          {historySessions.length > 0 && (
            <div className="mt-12 text-left">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-800">Sessions récentes</h3>
                <button
                  onClick={loadHistory}
                  className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                >
                  <History className="w-4 h-4" />
                  Actualiser
                </button>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                {historySessions.slice(0, 5).map(session => (
                  <div 
                    key={session.id}
                    onClick={() => {
                      loadSession(session);
                      setStarted(true);
                    }}
                    className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md cursor-pointer transition-all group"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Folder className="w-4 h-4 text-gray-400" />
                          <p className="text-sm font-medium text-gray-900 truncate">{session.title}</p>
                        </div>
                        <p className="text-xs text-gray-500 line-clamp-1 mb-2">{session.preview}</p>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-gray-400">
                            {session.lastActivity}
                          </span>
                          {session.messageCount > 0 && (
                            <span className="text-xs text-gray-400">
                              • {session.messageCount} message(s)
                            </span>
                          )}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 transition" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 p-4 md:p-8 flex items-center justify-center">
      <div className="w-full max-w-6xl h-[85vh] max-h-[900px]">
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col h-full border border-gray-200">
          {/* Header */}
          <div className="border-b border-gray-200 bg-gradient-to-r from-indigo-50 to-white px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div>
                  <h1 className="text-xl font-bold text-gray-900">QA Automation Assistant</h1>
                  <p className="text-gray-600 text-xs">
                    {selectedHistorySession 
                      ? `Session historique • ${selectedHistorySession.title}` 
                      : "Nouvelle session"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <button
                  onClick={loadHistory}
                  className="px-3 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition flex items-center gap-2"
                  title="Rafraîchir l'historique"
                >
                  <History className="w-4 h-4" />
                  Actualiser
                </button>
                <button
                  onClick={startSession}
                  className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition shadow-sm flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  Nouvelle
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex mt-4 bg-gray-100 rounded-lg p-1 w-fit">
              <button
                onClick={() => setActiveTab("chat")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition ${
                  activeTab === "chat" 
                    ? "bg-white shadow-sm text-indigo-700 border border-gray-200" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <MessageSquare className="w-4 h-4" /> Chat
                {messages.length > 0 && (
                  <span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded-full">
                    {messages.filter(m => m.role === "user").length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("testcases")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition ${
                  activeTab === "testcases" 
                    ? "bg-white shadow-sm text-indigo-700 border border-gray-200" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <CheckSquare className="w-4 h-4" /> Test Cases
                {testCases.length > 0 && (
                  <span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded-full">
                    {testCases.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("selenium")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition ${
                  activeTab === "selenium" 
                    ? "bg-white shadow-sm text-indigo-700 border border-gray-200" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Code2 className="w-4 h-4" /> Selenium
                {seleniumCode && (
                  <span className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">
                    ✓
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition ${
                  activeTab === "history" 
                    ? "bg-white shadow-sm text-indigo-700 border border-gray-200" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <History className="w-4 h-4" /> Historique
                {historySessions.length > 0 && (
                  <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full">
                    {historySessions.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Contenu principal */}
          <div className="flex-1 overflow-hidden min-h-0">
            {/* Chat Tab */}
            {activeTab === "chat" && (
              <div className="h-full flex flex-col">
                <div 
                  ref={chatContainerRef}
                  className="flex-1 overflow-y-auto px-6 py-4 space-y-3 bg-gradient-to-b from-white to-gray-50"
                >
                  {messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                          msg.role === "user"
                            ? "bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md"
                            : "bg-white border border-gray-200 text-gray-900 shadow-sm"
                        }`}
                      >
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                      </div>
                    </div>
                  ))}

                  {isThinking && (
                    <div className="flex justify-start">
                      <div className="bg-white border border-gray-200 px-4 py-3 rounded-2xl flex items-center gap-3 shadow-sm">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                        <span className="text-gray-700 text-sm">Analyse en cours...</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="border-t border-gray-200 bg-white px-6 py-4">
                  <div className="flex gap-2">
                    <input
                      ref={inputRef}
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                      disabled={isThinking}
                      placeholder="URL ou description de fonctionnalité..."
                      className="flex-1 px-4 py-3 bg-gray-100 border border-gray-300 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition text-sm placeholder-gray-500 disabled:bg-gray-200"
                    />
                    <button
                      onClick={sendMessage}
                      disabled={isThinking || !input.trim()}
                      className="px-5 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:bg-gray-400 transition flex items-center gap-2 font-medium shadow-sm min-w-[100px]"
                    >
                      {isThinking ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Envoyer</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Test Cases Tab */}
            {activeTab === "testcases" && (
              <div className="h-full overflow-y-auto">
                {testCases.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <CheckSquare className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun cas de test généré</p>
                    <p className="text-sm mt-1 text-center">Utilisez le chat pour générer des tests</p>
                  </div>
                ) : (
                  <div className="p-6 space-y-4">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="text-lg font-semibold text-gray-900">
                        {testCases.length} cas de test générés
                      </h3>
                      <div className="text-sm text-gray-500">
                        {testCases.filter(tc => tc.checked).length} sélectionnés
                      </div>
                    </div>
                    {testCases.map((tc, i) => (
                      <div key={i} className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-sm transition-shadow">
                        <div className="flex items-start gap-4">
                          <button 
                            onClick={() => toggleTestCase(i)}
                            className="mt-1"
                          >
                            {tc.checked ? (
                              <CheckSquare className="w-5 h-5 text-indigo-600" />
                            ) : (
                              <Square className="w-5 h-5 text-gray-400 hover:text-gray-600" />
                            )}
                          </button>
                          <div className="flex-1">
                            <div className="flex items-start justify-between mb-3">
                              <h3 className="text-base font-semibold text-gray-900">{tc.title}</h3>
                              {tc.priority && (
                                <span className={`px-2 py-1 text-xs rounded-full shrink-0 ${
                                  tc.priority === 'High' || tc.priority === 'haute' ? 'bg-red-100 text-red-800' :
                                  tc.priority === 'Medium' || tc.priority === 'moyenne' ? 'bg-yellow-100 text-yellow-800' :
                                  'bg-blue-100 text-blue-800'
                                }`}>
                                  {tc.priority}
                                </span>
                              )}
                            </div>
                            {tc.steps && tc.steps.length > 0 && (
                              <div className="mb-3">
                                <p className="text-xs font-medium text-gray-700 mb-2">Étapes :</p>
                                <ol className="list-decimal list-inside space-y-1 text-gray-600 text-sm">
                                  {tc.steps.map((step, j) => (
                                    <li key={j} className="pl-2 mb-1">{step}</li>
                                  ))}
                                </ol>
                              </div>
                            )}
                            {tc.expected_result && (
                              <div>
                                <p className="text-xs font-medium text-gray-700 mb-1">Résultat attendu :</p>
                                <p className="text-sm text-gray-600">{tc.expected_result}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Selenium Tab avec édition */}
            {activeTab === "selenium" && (
              <div className="h-full flex flex-col">
                {seleniumCode ? (
                  <>
                    <div className="flex items-center justify-between bg-gray-900 px-4 py-2 border-b border-gray-800">
                      <div className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-green-400" />
                        <span className="text-gray-300 font-mono text-xs">selenium_test.py</span>
                        {isEditingCode && (
                          <span className="text-yellow-400 text-xs font-medium bg-yellow-900/30 px-2 py-0.5 rounded">
                            Édition en cours
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!isEditingCode ? (
                          <>
                            <button
                              onClick={startEditingCode}
                              className="flex items-center gap-1 px-3 py-1.5 bg-yellow-600 hover:bg-yellow-700 text-white rounded transition text-xs font-medium"
                              title="Modifier le code"
                            >
                              <Edit className="w-3 h-3" /> Modifier
                            </button>
                            <button
                              onClick={copyCode}
                              className="flex items-center gap-1 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded transition text-xs font-medium border border-gray-700"
                            >
                              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copied ? "Copié" : "Copier"}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={runEditedCode}
                              className="flex items-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded transition text-xs font-medium disabled:bg-green-800"
                              disabled={isThinking}
                            >
                              {isThinking ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              Exécuter
                            </button>
                            <button
                              onClick={saveEditedCode}
                              className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded transition text-xs font-medium"
                            >
                              <Save className="w-3 h-3" /> Sauvegarder
                            </button>
                            <button
                              onClick={cancelEditing}
                              className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded transition text-xs font-medium"
                            >
                              <X className="w-3 h-3" /> Annuler
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto bg-gray-900">
                      {isEditingCode ? (
                        <textarea
                          ref={codeEditorRef}
                          value={editedCode}
                          onChange={(e) => setEditedCode(e.target.value)}
                          className="w-full h-full bg-gray-900 text-green-400 p-4 font-mono text-xs outline-none resize-none leading-relaxed"
                          spellCheck="false"
                          style={{ fontFamily: 'monospace', tabSize: 2 }}
                        />
                      ) : (
                        <pre className="p-4 text-green-400 overflow-x-auto text-xs font-mono leading-relaxed whitespace-pre-wrap">
                          <code>{seleniumCode}</code>
                        </pre>
                      )}
                    </div>
                    {isEditingCode && (
                      <div className="bg-gray-800 border-t border-gray-700 px-4 py-2 text-xs text-gray-400">
                        <div className="flex items-center gap-4">
                          <span>Press Ctrl+S pour sauvegarder</span>
                          <span className="text-gray-500">|</span>
                          <span>Press Esc pour annuler</span>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <Code2 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun code généré</p>
                    <p className="text-sm mt-1 text-center">Utilisez le chat pour générer du code Selenium</p>
                    <button
                      onClick={() => setActiveTab("chat")}
                      className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                    >
                      Aller au Chat
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Historique Tab */}
            {activeTab === "history" && (
              <div className="h-full overflow-y-auto p-6">
                <div className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-lg font-semibold text-gray-900">Historique des sessions</h2>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={loadHistory}
                        className="text-sm text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
                      >
                        <Clock className="w-4 h-4" />
                        Actualiser
                      </button>
                      <span className="text-sm text-gray-500">
                        {historySessions.length} session(s)
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600">
                    Les sessions sont sauvegardées automatiquement dans votre navigateur.
                  </p>
                </div>
                
                {isLoadingHistory ? (
                  <div className="flex flex-col items-center justify-center h-64">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
                    <p className="text-sm text-gray-500">Chargement de l'historique...</p>
                  </div>
                ) : historySessions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                    <History className="w-16 h-16 mb-4 opacity-30" />
                    <p className="text-base font-medium">Aucune session historique</p>
                    <p className="text-sm mt-1 text-center mb-4">Vos sessions apparaîtront ici automatiquement</p>
                    <button
                      onClick={() => setActiveTab("chat")}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                    >
                      Créer une session
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {historySessions.map((session) => (
                      <div 
                        key={session.id}
                        className={`bg-white border rounded-xl p-4 hover:shadow-md transition-all cursor-pointer group ${
                          session.id === sessionId 
                            ? 'border-indigo-300 bg-indigo-50' 
                            : 'border-gray-200 hover:border-indigo-300'
                        }`}
                        onClick={() => {
                          if (session.id !== sessionId) {
                            loadSession(session);
                          }
                        }}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <Folder className={`w-4 h-4 ${
                                  session.id === sessionId ? 'text-indigo-500' : 'text-gray-400'
                                }`} />
                                <h3 className={`font-semibold truncate ${
                                  session.id === sessionId ? 'text-indigo-700' : 'text-gray-900'
                                }`}>
                                  {session.title}
                                </h3>
                              </div>
                              <div className="flex items-center gap-1">
                                {session.testCasesCount && session.testCasesCount > 0 && (
                                  <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                                    session.id === sessionId 
                                      ? 'bg-indigo-100 text-indigo-700' 
                                      : 'bg-indigo-50 text-indigo-600'
                                  }`}>
                                    {session.testCasesCount} test(s)
                                  </span>
                                )}
                                {session.hasSeleniumCode && (
                                  <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                                    session.id === sessionId 
                                      ? 'bg-green-100 text-green-700' 
                                      : 'bg-green-50 text-green-600'
                                  }`}>
                                    Code
                                  </span>
                                )}
                                <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                                  session.id === sessionId 
                                    ? 'bg-gray-100 text-gray-700' 
                                    : 'bg-gray-100 text-gray-600'
                                }`}>
                                  {session.messageCount} msg
                                </span>
                              </div>
                            </div>
                            <p className="text-sm text-gray-600 mb-2 line-clamp-1">
                              {session.preview}
                            </p>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1 text-xs text-gray-500">
                                <Clock className="w-3 h-3" />
                                {session.lastActivity}
                              </span>
                              {session.id === sessionId && (
                                <span className="text-xs text-indigo-600 font-medium">
                                  Actuelle
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={(e) => deleteSession(session.id, e)}
                            className={`opacity-0 group-hover:opacity-100 p-2 transition ml-2 ${
                              session.id === sessionId 
                                ? 'text-red-400 hover:text-red-600' 
                                : 'text-gray-400 hover:text-red-600'
                            }`}
                            title="Supprimer la session"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-gray-200 bg-gray-50 px-4 py-2">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <div className="flex items-center gap-3">
                {sessionId && (
                  <span className="font-mono bg-gray-200 px-1.5 py-0.5 rounded text-[10px]">
                    Session: {sessionId.substring(0, 8)}...
                  </span>
                )}
                {selectedHistorySession && (
                  <span className="text-indigo-600">
                    ✓ Session historique
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4">
                {activeTab === "selenium" && seleniumCode && !isEditingCode && (
                  <button
                    onClick={startEditingCode}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
                  >
                    <Edit className="w-3 h-3" />
                    Modifier le code
                  </button>
                )}
                <button
                  onClick={scrollToBottom}
                  className="p-1 hover:bg-gray-200 rounded transition"
                  title="Descendre"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}