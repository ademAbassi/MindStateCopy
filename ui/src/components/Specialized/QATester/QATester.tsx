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
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  BarChart3,
  Terminal,
  Eye,
  EyeOff,
} from "lucide-react";
import { qaAgentService, SessionInfo, TestCase, TestResult } from "../../../api/qaAgentService";

type Tab = "chat" | "testcases" | "selenium" | "history" | "results";

export default function QAAgentInterface() {
  const [started, setStarted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [seleniumCode, setSeleniumCode] = useState("");
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [copied, setCopied] = useState(false);
  const [historySessions, setHistorySessions] = useState<SessionInfo[]>([]);
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [editedCode, setEditedCode] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [selectedHistorySession, setSelectedHistorySession] = useState<SessionInfo | null>(null);
  const [expandedResult, setExpandedResult] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const codeEditorRef = useRef<HTMLTextAreaElement>(null);

  // Charger l'historique
  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const sessions = await qaAgentService.getAllSessions();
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

      if (diffMins < 1) return "À l'instant";
      if (diffMins < 60) return `Il y a ${diffMins} min`;
      if (diffHours < 24) return `Il y a ${diffHours} h`;
      if (diffDays === 1) return "Hier";
      if (diffDays < 7) return `Il y a ${diffDays} j`;
      return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    } catch {
      return dateString;
    }
  };

  // Charger une session
  const loadSession = async (session: SessionInfo) => {
    try {
      if (sessionId) await saveCurrentSession();

      setSessionId(session.id);
      setMessages(session.messages || [{
        role: "assistant",
        content: "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.",
      }]);
      setTestCases(session.testCases || []);
      setSeleniumCode(session.seleniumCode || "");
      setEditedCode(session.seleniumCode || "");
      setTestResults(session.testResults || []);
      setIsEditingCode(false);
      setSelectedHistorySession(session);
      
      setActiveTab("chat");
      qaAgentService.loadSession(session.id);
      scrollToBottom();
    } catch (error) {
      console.error("Erreur chargement session:", error);
    }
  };

  // Sauvegarder la session
  const saveCurrentSession = async () => {
    if (!sessionId) return;
    
    try {
      const sessions = await qaAgentService.getAllSessions();
      const sessionIndex = sessions.findIndex(s => s.id === sessionId);
      
      if (sessionIndex !== -1) {
        sessions[sessionIndex] = {
          ...sessions[sessionIndex],
          messages,
          testCases,
          seleniumCode,
          testResults,
          lastActivity: new Date().toISOString(),
          messageCount: messages.length,
          testCasesCount: testCases.length,
          hasSeleniumCode: !!seleniumCode,
          hasTestResults: testResults.length > 0,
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

  // Supprimer une session
  const deleteSession = async (sessionIdToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Supprimer cette session ? Cette action est irréversible.")) {
      await qaAgentService.deleteSession(sessionIdToDelete);
      await loadHistory();
      
      if (sessionIdToDelete === sessionId) {
        await startSession();
      }
    }
  };

  // Démarrer une nouvelle session
  const startSession = async () => {
    if (sessionId) await saveCurrentSession();

    setIsThinking(true);
    try {
      const session_id = await qaAgentService.initialize();
      setSessionId(session_id);
      setMessages([{
        role: "assistant",
        content: "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.",
      }]);
      setTestCases([]);
      setSeleniumCode("");
      setEditedCode("");
      setTestResults([]);
      setIsEditingCode(false);
      setSelectedHistorySession(null);
      setExpandedResult(null);
      setStarted(true);
      
      await loadHistory();
      setTimeout(() => inputRef.current?.focus(), 100);
    } catch {
      alert("Impossible de se connecter au serveur. Vérifiez votre connexion.");
    } finally {
      setIsThinking(false);
    }
  };

  // Envoyer un message
  const sendMessage = async () => {
    if (!input.trim() || isThinking || !sessionId) return;

    const userMsg = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setIsThinking(true);

    try {
      const res = await qaAgentService.talk(sessionId, userMsg);

      // Message nettoyé pour le chat
      let cleanResponse = res.response || "";
      cleanResponse = cleanResponse
        .replace(/```[\s\S]*?```/g, "[Code Selenium généré]")
        .trim();

      if (!cleanResponse) {
        cleanResponse = "Analyse terminée. Résultats disponibles dans les onglets.";
      }

      setMessages(prev => [...prev, { role: "assistant", content: cleanResponse }]);

      // Test Cases du backend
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

      // Code Selenium du backend
      if (res.selenium_code) {
        setSeleniumCode(res.selenium_code);
        setEditedCode(res.selenium_code);
      }

      // Résultats de tests du backend
      if (res.test_results && res.test_results.length > 0) {
        setTestResults(res.test_results);
        // Passer à l'onglet résultats
        setActiveTab("results");
      }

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

  // Édition de code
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
      
      // Résultats de tests
      if (result.test_results && result.test_results.length > 0) {
        setTestResults(result.test_results);
        setActiveTab("results");
      }
      
      setIsEditingCode(false);
      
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

  // Calcul des statistiques
  const getResultsStats = () => {
    const successCount = testResults.filter(r => r.status === 'success').length;
    const failureCount = testResults.filter(r => r.status === 'failure').length;
    const errorCount = testResults.filter(r => r.status === 'error').length;
    const totalCount = testResults.length;
    const successRate = totalCount > 0 ? (successCount / totalCount) * 100 : 0;
    
    return {
      successCount,
      failureCount,
      errorCount,
      totalCount,
      successRate
    };
  };

  // Initialisation
  useEffect(() => {
    const loadInitialData = async () => {
      await loadHistory();
      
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
        setEditedCode(current.session.seleniumCode || "");
        setTestResults(current.session.testResults || []);
        setSelectedHistorySession(current.session);
      }
    };
    
    loadInitialData();
  }, []);

  // Sauvegarde automatique
  useEffect(() => {
    const handleBeforeUnload = () => saveCurrentSession();
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [messages, testCases, seleniumCode, testResults, sessionId]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (started && sessionId) saveCurrentSession();
    }, 30000);
    return () => clearInterval(interval);
  }, [started, sessionId, messages, testCases, seleniumCode, testResults]);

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

  const stats = getResultsStats();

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
            <div className="flex mt-4 bg-gray-100 rounded-lg p-1 w-fit overflow-x-auto">
              <button
                onClick={() => setActiveTab("chat")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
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
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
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
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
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
                onClick={() => setActiveTab("results")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
                  activeTab === "results" 
                    ? "bg-white shadow-sm text-indigo-700 border border-gray-200" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <BarChart3 className="w-4 h-4" /> Résultats
                {testResults.length > 0 && (
                  <span className="bg-blue-100 text-blue-700 text-xs px-2 py-0.5 rounded-full">
                    {testResults.length}
                    {stats.successCount > 0 && <span className="ml-1 text-green-600">✓{stats.successCount}</span>}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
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
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 bg-gradient-to-b from-white to-gray-50">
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
                      placeholder="Exemple: run qa test pour https://practice.expandtesting.com/login"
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
                    <button
                      onClick={() => setActiveTab("chat")}
                      className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                    >
                      Aller au Chat
                    </button>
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

            {/* Selenium Tab */}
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

            {/* Résultats Tab - SIMPLIFIÉ */}
            {activeTab === "results" && (
              <div className="h-full overflow-y-auto">
                {testResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <BarChart3 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun résultat de test</p>
                    <p className="text-sm mt-1 text-center mb-4">
                      Exécutez des tests Selenium pour voir les résultats
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setActiveTab("selenium")}
                        className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                      >
                        Aller aux Tests
                      </button>
                      <button
                        onClick={() => setActiveTab("chat")}
                        className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg text-sm font-medium hover:bg-gray-300 transition"
                      >
                        Demander des Tests
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-6">
                    {/* Statistiques simples */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                      <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="w-6 h-6 text-green-500" />
                          <div>
                            <p className="text-sm text-green-700 font-medium">Succès</p>
                            <p className="text-2xl font-bold text-green-800">{stats.successCount}</p>
                          </div>
                        </div>
                      </div>
                      
                      <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-6 h-6 text-red-500" />
                          <div>
                            <p className="text-sm text-red-700 font-medium">Échecs</p>
                            <p className="text-2xl font-bold text-red-800">{stats.failureCount}</p>
                          </div>
                        </div>
                      </div>
                      
                      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-6 h-6 text-yellow-500" />
                          <div>
                            <p className="text-sm text-yellow-700 font-medium">Erreurs</p>
                            <p className="text-2xl font-bold text-yellow-800">{stats.errorCount}</p>
                          </div>
                        </div>
                      </div>
                      
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="w-6 h-6 text-blue-500" />
                          <div>
                            <p className="text-sm text-blue-700 font-medium">Total</p>
                            <p className="text-2xl font-bold text-blue-800">{stats.totalCount}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Liste des résultats */}
                    <div className="space-y-3">
                      <h3 className="text-lg font-semibold text-gray-900 mb-4">
                        Détails des résultats
                      </h3>
                      {testResults.map((result, index) => (
                        <div 
                          key={index}
                          className={`border rounded-xl p-4 ${
                            result.status === 'success' 
                              ? 'bg-green-50 border-green-200' 
                              : result.status === 'failure'
                              ? 'bg-red-50 border-red-200'
                              : 'bg-yellow-50 border-yellow-200'
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <div className={`w-3 h-3 rounded-full ${
                                result.status === 'success' 
                                  ? 'bg-green-500' 
                                  : result.status === 'failure'
                                  ? 'bg-red-500'
                                  : 'bg-yellow-500'
                              }`} />
                              <span className={`font-medium ${
                                result.status === 'success' 
                                  ? 'text-green-700' 
                                  : result.status === 'failure'
                                  ? 'text-red-700'
                                  : 'text-yellow-700'
                              }`}>
                                {result.status === 'success' ? '✅ Succès' : 
                                 result.status === 'failure' ? '❌ Échec' : '⚠️ Erreur'}
                              </span>
                            </div>
                            <span className="text-xs font-mono text-gray-500">
                              Test #{index + 1}
                            </span>
                          </div>
                          
                          <p className="text-sm text-gray-700 mt-2">{result.message}</p>
                          
                          {result.details && (
                            <button
                              onClick={() => setExpandedResult(expandedResult === index ? null : index)}
                              className="mt-3 text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
                            >
                              {expandedResult === index ? (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  Masquer les détails
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" />
                                  Voir les détails
                                </>
                              )}
                            </button>
                          )}
                          
                          {expandedResult === index && result.details && (
                            <div className="mt-3 pt-3 border-t border-gray-200">
                              <pre className="text-xs bg-white p-3 rounded-lg border overflow-x-auto">
                                {JSON.stringify(result.details, null, 2)}
                              </pre>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Résumé */}
                    {stats.totalCount > 0 && (
                      <div className="mt-6 p-4 bg-gray-50 border border-gray-200 rounded-xl">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-semibold text-gray-900">Résumé</h4>
                            <p className="text-sm text-gray-600">
                              {stats.successCount} réussite(s) sur {stats.totalCount} test(s) • 
                              Taux de succès: {stats.successRate.toFixed(1)}%
                            </p>
                          </div>
                          {stats.successRate === 100 && (
                            <span className="px-3 py-1 bg-green-100 text-green-800 text-sm font-medium rounded-full">
                              ✅ Tous les tests réussis
                            </span>
                          )}
                        </div>
                      </div>
                    )}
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
                    <button
                      onClick={() => setActiveTab("chat")}
                      className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                    >
                      Créer une session
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {historySessions.map((session) => (
                      <div 
                        key={session.id}
                        className={`bg-white border rounded-xl p-4 hover:shadow-md cursor-pointer group ${
                          session.id === sessionId 
                            ? 'border-indigo-300 bg-indigo-50' 
                            : 'border-gray-200 hover:border-indigo-300'
                        }`}
                        onClick={() => loadSession(session)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Folder className="w-4 h-4 text-gray-400" />
                              <h3 className="font-semibold text-gray-900 truncate">
                                {session.title}
                              </h3>
                            </div>
                            <p className="text-sm text-gray-600 mb-2 line-clamp-1">
                              {session.preview}
                            </p>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1 text-xs text-gray-500">
                                <Clock className="w-3 h-3" />
                                {session.lastActivity}
                              </span>
                              <div className="flex items-center gap-1">
                                {session.testCasesCount > 0 && (
                                  <span className="text-xs text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                                    {session.testCasesCount} tests
                                  </span>
                                )}
                                {session.hasTestResults && (
                                  <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                                    résultats
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={(e) => deleteSession(session.id, e)}
                            className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-red-600 transition ml-2"
                            title="Supprimer"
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
              <div>
                {sessionId && (
                  <span className="font-mono bg-gray-200 px-1.5 py-0.5 rounded">
                    Session: {sessionId.substring(0, 8)}...
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {activeTab === "selenium" && seleniumCode && !isEditingCode && (
                  <button
                    onClick={startEditingCode}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    Modifier le code
                  </button>
                )}
                <button
                  onClick={scrollToBottom}
                  className="p-1 hover:bg-gray-200 rounded"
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