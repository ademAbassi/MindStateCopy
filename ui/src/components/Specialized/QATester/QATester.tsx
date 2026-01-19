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
  Eye,
  EyeOff,
  Cpu,
  Sparkles,
} from "lucide-react";
import { useKeycloakUser } from "../../../auth/KeycloakProvider";
import {
  qaAgentService,
  qaAgentServiceV2,
  Conversation,
  TestCase,
  TestResult,
  Message,
} from "../../../api/qaAgentService";

type Tab = "chat" | "testcases" | "selenium" | "history" | "results";

export default function QAAgentInterface() {
  const { userId, isAuthenticated } = useKeycloakUser();

  const [started, setStarted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [seleniumCode, setSeleniumCode] = useState("");
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [copied, setCopied] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [editedCode, setEditedCode] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [expandedResult, setExpandedResult] = useState<number | null>(null);
  const [useV2, setUseV2] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const codeEditorRef = useRef<HTMLTextAreaElement>(null);

  const getService = () => {
    return useV2 ? qaAgentServiceV2 : qaAgentService;
  };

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

  const loadConversations = async () => {
    if (!userId) return;

    setIsLoadingHistory(true);
    try {
      const service = getService();
      const response = await service.getConversations(userId);
      setConversations(response.conversations);
    } catch (error) {
      console.error("Error loading conversations:", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const loadConversation = async (conversation: Conversation) => {
    if (!userId) return;

    try {
      const service = getService();
      const history = await service.getMessages(conversation.id, userId);

      setConversationId(conversation.id);
      setMessages(history.messages.length > 0 ? history.messages : [{
        role: "assistant",
        content: getWelcomeMessage(useV2),
      }]);
      setSelectedConversation(conversation);
      setActiveTab("chat");
      setTestCases([]);
      setSeleniumCode("");
      setEditedCode("");
      setTestResults([]);
      setIsEditingCode(false);
      setStarted(true);
      scrollToBottom();
    } catch (error) {
      console.error("Error loading conversation:", error);
      setError("Erreur lors du chargement de la conversation");
    }
  };

  const getWelcomeMessage = (isV2: boolean): string => {
    if (isV2) {
      return "Salut ! Je suis l'assistant QA v2 avec MCP. Envoie-moi une URL ou décris une fonctionnalité → je génère les tests et exécute directement dans le navigateur.";
    }
    return "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.";
  };

  const deleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!userId) return;

    if (window.confirm("Supprimer cette conversation ? Cette action est irréversible.")) {
      try {
        const service = getService();
        await service.deleteConversation(convId, userId);
        await loadConversations();

        if (convId === conversationId) {
          setConversationId(null);
          setMessages([]);
          setStarted(false);
        }
      } catch (error) {
        console.error("Error deleting conversation:", error);
        setError("Erreur lors de la suppression");
      }
    }
  };

  const startNewChat = async () => {
    if (!userId || !input.trim()) return;

    setIsThinking(true);
    setError(null);
    const userMsg = input.trim();
    setInput("");

    try {
      const service = getService();

      // Add user message to UI immediately
      setMessages([
        { role: "assistant", content: getWelcomeMessage(useV2) },
        { role: "user", content: userMsg }
      ]);
      setStarted(true);

      // Call API to start chat
      const res = await service.startChat(userId, userMsg);

      setConversationId(res.conversation_id);

      // Add AI response
      setMessages(prev => [...prev, { role: "assistant", content: res.response }]);

      // Update state from response
      if (res.test_cases && res.test_cases.length > 0) {
        setTestCases(res.test_cases.map(tc => ({ ...tc, checked: false })));
      }
      if (res.selenium_code) {
        setSeleniumCode(res.selenium_code);
        setEditedCode(res.selenium_code);
      }
      if (res.test_results && res.test_results.length > 0) {
        setTestResults(res.test_results);
        setActiveTab("results");
      }

      await loadConversations();
      setTimeout(() => inputRef.current?.focus(), 100);
      scrollToBottom();

    } catch (err: any) {
      console.error("Start chat error:", err);
      setError(`Erreur: ${err.message || 'Vérifiez la connexion au serveur'}`);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Désolé, une erreur s'est produite. Vérifiez que le serveur backend est démarré."
      }]);
    } finally {
      setIsThinking(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isThinking || !userId) return;

    // If no conversation, start new one
    if (!conversationId) {
      await startNewChat();
      return;
    }

    const userMsg = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setIsThinking(true);
    setError(null);

    try {
      const service = getService();
      const res = await service.continueChat(conversationId, userId, userMsg);

      setMessages(prev => [...prev, { role: "assistant", content: res.response }]);

      // Update state from response
      if (res.test_cases && res.test_cases.length > 0) {
        setTestCases(res.test_cases.map(tc => ({ ...tc, checked: false })));
      }
      if (res.selenium_code) {
        setSeleniumCode(res.selenium_code);
        setEditedCode(res.selenium_code);
      }
      if (res.test_results && res.test_results.length > 0) {
        setTestResults(res.test_results);
        setActiveTab("results");
      }

      await loadConversations();
    } catch (err: any) {
      console.error("Continue chat error:", err);
      setError(`Erreur: ${err.message || 'Vérifiez la connexion au serveur'}`);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Désolé, une erreur s'est produite."
      }]);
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

  const saveEditedCode = () => {
    setSeleniumCode(editedCode);
    setIsEditingCode(false);
  };

  const runEditedCode = async () => {
    if (!conversationId || !userId || useV2) {
      alert("La fonction rerun n'est disponible qu'en version v1.");
      return;
    }

    setIsThinking(true);
    try {
      const result = await qaAgentService.rerunWithCode(conversationId, userId, editedCode);

      setMessages(prev => [...prev, {
        role: "assistant",
        content: `Code modifié exécuté :\n${result.response.substring(0, 300)}${result.response.length > 300 ? '...' : ''}`
      }]);

      setSeleniumCode(editedCode);

      if (result.test_results && result.test_results.length > 0) {
        setTestResults(result.test_results);
      }

      setActiveTab("results");
      setIsEditingCode(false);
      await loadConversations();
      scrollToBottom();
    } catch (error) {
      console.error("Rerun error:", error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Erreur lors de l'exécution du code modifié."
      }]);
    } finally {
      setIsThinking(false);
    }
  };

  const getResultsStats = () => {
    const normalizedResults = testResults.map(result => {
      const status = (result.status || '').toString().toLowerCase().trim();
      let normalizedStatus = 'unknown';

      if (status.includes('success') || status.includes('pass')) {
        normalizedStatus = 'success';
      } else if (status.includes('fail')) {
        normalizedStatus = 'failure';
      } else if (status.includes('error')) {
        normalizedStatus = 'error';
      }

      return { ...result, normalizedStatus };
    });

    const successCount = normalizedResults.filter(r => r.normalizedStatus === 'success').length;
    const failureCount = normalizedResults.filter(r => r.normalizedStatus === 'failure').length;
    const errorCount = normalizedResults.filter(r => r.normalizedStatus === 'error').length;
    const totalCount = testResults.length;
    const successRate = totalCount > 0 ? (successCount / totalCount) * 100 : 0;

    return { successCount, failureCount, errorCount, totalCount, successRate };
  };

  const switchVersion = async (newUseV2: boolean) => {
    if (newUseV2 === useV2) return;

    if (conversationId && messages.length > 1) {
      if (!window.confirm("Changer de version créera une nouvelle session. Voulez-vous continuer ?")) {
        return;
      }
    }

    setUseV2(newUseV2);
    setConversationId(null);
    setMessages([]);
    setTestCases([]);
    setSeleniumCode("");
    setTestResults([]);
    setStarted(false);
    await loadConversations();
  };

  const startNewSession = () => {
    setConversationId(null);
    setMessages([{ role: "assistant", content: getWelcomeMessage(useV2) }]);
    setTestCases([]);
    setSeleniumCode("");
    setEditedCode("");
    setTestResults([]);
    setSelectedConversation(null);
    setStarted(true);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  // Load conversations on mount and when version changes
  useEffect(() => {
    if (userId && isAuthenticated) {
      loadConversations();
    }
  }, [userId, isAuthenticated, useV2]);

  // Auth check
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 flex items-center justify-center p-6">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto mb-4" />
          <p className="text-gray-600">Authentification requise...</p>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 flex items-center justify-center p-6">
        <div className="text-center max-w-2xl">
          <h1 className="text-5xl font-bold text-gray-900 mb-4">QA Automation Assistant</h1>
          <p className="text-xl text-gray-600 mb-8">
            Génération automatique de cas de test avec persistance
          </p>

          {/* Version Selector */}
          <div className="mb-12">
            <div className="flex items-center justify-center gap-4 mb-4">
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${!useV2 ? 'bg-blue-500' : 'bg-gray-300'}`} />
                <span className="text-sm font-medium">v1: Selenium Classique</span>
              </div>
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${useV2 ? 'bg-green-500' : 'bg-gray-300'}`} />
                <span className="text-sm font-medium">v2: MCP + Navigateur Direct</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
              <button
                onClick={() => setUseV2(false)}
                className={`p-4 rounded-xl border-2 ${!useV2 ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white'}`}
              >
                <div className="flex flex-col items-center gap-2">
                  <Cpu className="w-6 h-6 text-blue-600" />
                  <span className="font-semibold">Version 1</span>
                  <span className="text-sm text-gray-600">Selenium Classique</span>
                </div>
              </button>

              <button
                onClick={() => setUseV2(true)}
                className={`p-4 rounded-xl border-2 ${useV2 ? 'border-green-500 bg-green-50' : 'border-gray-300 bg-white'}`}
              >
                <div className="flex flex-col items-center gap-2">
                  <Sparkles className="w-6 h-6 text-green-600" />
                  <span className="font-semibold">Version 2</span>
                  <span className="text-sm text-gray-600">MCP + Navigateur</span>
                </div>
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
              <p className="text-red-700">{error}</p>
            </div>
          )}

          <button
            onClick={startNewSession}
            className="px-10 py-5 bg-indigo-600 text-white text-lg font-semibold rounded-2xl shadow-2xl hover:bg-indigo-700 transition-all flex items-center gap-3 mx-auto"
          >
            <Zap className="w-6 h-6" />
            Démarrer avec la version {useV2 ? '2' : '1'}
          </button>

          {/* Recent Conversations */}
          {conversations.length > 0 && (
            <div className="mt-12 text-left">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-800">Conversations récentes</h3>
                <button onClick={loadConversations} className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                  <History className="w-4 h-4" /> Actualiser
                </button>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                {conversations.slice(0, 5).map(conv => (
                  <div
                    key={conv.id}
                    onClick={() => loadConversation(conv)}
                    className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md cursor-pointer transition-all group"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Folder className="w-4 h-4 text-gray-400" />
                          <p className="text-sm font-medium text-gray-900 truncate">{conv.title || 'Conversation'}</p>
                        </div>
                        <span className="text-xs text-gray-400">{formatDate(conv.updated_at)}</span>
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
                    {selectedConversation ? `Conversation: ${selectedConversation.title}` : "Nouvelle conversation"}
                  </p>
                </div>
                <button
                  onClick={() => switchVersion(!useV2)}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-2 text-sm font-medium transition ${useV2
                      ? 'bg-green-100 text-green-800 border border-green-200'
                      : 'bg-blue-100 text-blue-800 border border-blue-200'
                    }`}
                >
                  {useV2 ? (
                    <>
                      <Sparkles className="w-4 h-4" /> Version 2
                    </>
                  ) : (
                    <>
                      <Cpu className="w-4 h-4" /> Version 1
                    </>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-4">
                <button
                  onClick={loadConversations}
                  className="px-3 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition flex items-center gap-2"
                >
                  <History className="w-4 h-4" /> Actualiser
                </button>
                <button
                  onClick={startNewSession}
                  className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition shadow-sm flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" /> Nouvelle
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex mt-4 bg-gray-100 rounded-lg p-1 w-fit overflow-x-auto">
              <button
                onClick={() => setActiveTab("chat")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${activeTab === "chat" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                  }`}
              >
                <MessageSquare className="w-4 h-4" /> Chat
              </button>
              <button
                onClick={() => setActiveTab("testcases")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${activeTab === "testcases" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                  }`}
              >
                <CheckSquare className="w-4 h-4" /> Test Cases
                {testCases.length > 0 && (
                  <span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded-full">{testCases.length}</span>
                )}
              </button>

              {/* Selenium tab only for v1 */}
              {!useV2 && (
                <button
                  onClick={() => setActiveTab("selenium")}
                  className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${activeTab === "selenium" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                    }`}
                >
                  <Code2 className="w-4 h-4" /> Selenium
                  {seleniumCode && <span className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">✓</span>}
                </button>
              )}

              <button
                onClick={() => setActiveTab("results")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${activeTab === "results" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                  }`}
              >
                <BarChart3 className="w-4 h-4" /> Résultats
                {testResults.length > 0 && (
                  <span className="bg-blue-100 text-blue-700 text-xs px-2 py-0.5 rounded-full">{testResults.length}</span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${activeTab === "history" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                  }`}
              >
                <History className="w-4 h-4" /> Historique
                {conversations.length > 0 && (
                  <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full">{conversations.length}</span>
                )}
              </button>
            </div>

            {error && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}
          </div>

          {/* Main Content */}
          <div className="flex-1 overflow-hidden min-h-0">
            {/* Chat Tab */}
            {activeTab === "chat" && (
              <div className="h-full flex flex-col">
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 bg-gradient-to-b from-white to-gray-50">
                  {messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] px-4 py-3 rounded-2xl ${msg.role === "user"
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
                      placeholder={
                        useV2
                          ? "Exemple: Teste le login sur https://practice.expandtesting.com/login"
                          : "Exemple: Génère des tests pour https://practice.expandtesting.com/login"
                      }
                      className="flex-1 px-4 py-3 bg-gray-100 border border-gray-300 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition text-sm placeholder-gray-500 disabled:bg-gray-200"
                    />
                    <button
                      onClick={sendMessage}
                      disabled={isThinking || !input.trim()}
                      className="px-5 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:bg-gray-400 transition flex items-center gap-2 font-medium shadow-sm min-w-[100px]"
                    >
                      {isThinking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span className="hidden sm:inline">Envoyer</span>
                    </button>
                  </div>
                  <div className="mt-2 text-xs text-gray-500 flex items-center gap-2">
                    {useV2 ? (
                      <>
                        <Sparkles className="w-3 h-3 text-green-600" />
                        <span>Mode v2: Exécution directe via MCP</span>
                      </>
                    ) : (
                      <>
                        <Cpu className="w-3 h-3 text-blue-600" />
                        <span>Mode v1: Génération de code Selenium</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Test Cases Tab */}
            {activeTab === "testcases" && (
              <div className="h-full overflow-y-auto p-6">
                {testCases.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400">
                    <CheckSquare className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun cas de test généré</p>
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Aller au Chat
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900">{testCases.length} cas de test générés</h3>
                    {testCases.map((tc, i) => (
                      <div key={i} className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex items-start gap-4">
                          <button onClick={() => toggleTestCase(i)} className="mt-1">
                            {tc.checked ? <CheckSquare className="w-5 h-5 text-indigo-600" /> : <Square className="w-5 h-5 text-gray-400" />}
                          </button>
                          <div className="flex-1">
                            <h3 className="text-base font-semibold text-gray-900">{tc.title}</h3>
                            {tc.steps && tc.steps.length > 0 && (
                              <ol className="list-decimal list-inside mt-2 space-y-1 text-gray-600 text-sm">
                                {tc.steps.map((step, j) => (
                                  <li key={j}>{step}</li>
                                ))}
                              </ol>
                            )}
                            {tc.expected_result && (
                              <p className="text-sm text-gray-600 mt-2"><strong>Résultat attendu:</strong> {tc.expected_result}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Selenium Tab (v1 only) */}
            {activeTab === "selenium" && !useV2 && (
              <div className="h-full flex flex-col">
                {seleniumCode ? (
                  <>
                    <div className="flex items-center justify-between bg-gray-900 px-4 py-2 border-b border-gray-800">
                      <div className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-green-400" />
                        <span className="text-gray-300 font-mono text-xs">selenium_test.py</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isEditingCode ? (
                          <>
                            <button onClick={startEditingCode} className="flex items-center gap-1 px-3 py-1.5 bg-yellow-600 hover:bg-yellow-700 text-white rounded text-xs font-medium">
                              <Edit className="w-3 h-3" /> Modifier
                            </button>
                            <button onClick={copyCode} className="flex items-center gap-1 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded text-xs font-medium border border-gray-700">
                              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copied ? "Copié" : "Copier"}
                            </button>
                          </>
                        ) : (
                          <>
                            <button onClick={runEditedCode} disabled={isThinking} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded text-xs font-medium">
                              {isThinking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                              Exécuter
                            </button>
                            <button onClick={saveEditedCode} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium">
                              <Save className="w-3 h-3" /> Sauvegarder
                            </button>
                            <button onClick={cancelEditing} className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-medium">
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
                          className="w-full h-full bg-gray-900 text-green-400 p-4 font-mono text-xs outline-none resize-none"
                          spellCheck="false"
                        />
                      ) : (
                        <pre className="p-4 text-green-400 overflow-x-auto text-xs font-mono whitespace-pre-wrap">
                          <code>{seleniumCode}</code>
                        </pre>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400">
                    <Code2 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun code généré</p>
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Aller au Chat
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Results Tab */}
            {activeTab === "results" && (
              <div className="h-full overflow-y-auto p-6">
                {testResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400">
                    <BarChart3 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun résultat de test</p>
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Aller au Chat
                    </button>
                  </div>
                ) : (
                  <div>
                    {/* Stats */}
                    <div className="grid grid-cols-4 gap-4 mb-6">
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                        <p className="text-sm text-blue-700 font-medium">Total</p>
                        <p className="text-2xl font-bold text-blue-800">{stats.totalCount}</p>
                      </div>
                      <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                        <p className="text-sm text-green-700 font-medium">Succès</p>
                        <p className="text-2xl font-bold text-green-800">{stats.successCount}</p>
                      </div>
                      <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                        <p className="text-sm text-red-700 font-medium">Échecs</p>
                        <p className="text-2xl font-bold text-red-800">{stats.failureCount}</p>
                      </div>
                      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                        <p className="text-sm text-yellow-700 font-medium">Erreurs</p>
                        <p className="text-2xl font-bold text-yellow-800">{stats.errorCount}</p>
                      </div>
                    </div>

                    {/* Results List */}
                    <div className="space-y-3">
                      {testResults.map((result, index) => {
                        const status = (result.status || '').toLowerCase();
                        const isSuccess = status.includes('success') || status.includes('pass');
                        const isFailure = status.includes('fail');

                        return (
                          <div
                            key={index}
                            className={`border rounded-xl p-4 ${isSuccess ? 'bg-green-50 border-green-200' :
                                isFailure ? 'bg-red-50 border-red-200' :
                                  'bg-yellow-50 border-yellow-200'
                              }`}
                          >
                            <div className="flex items-center gap-3">
                              {isSuccess ? <CheckCircle className="w-5 h-5 text-green-600" /> :
                                isFailure ? <AlertCircle className="w-5 h-5 text-red-600" /> :
                                  <AlertTriangle className="w-5 h-5 text-yellow-600" />}
                              <span className="font-medium">Test #{index + 1}</span>
                            </div>
                            <p className="text-sm text-gray-700 mt-2">{result.message}</p>
                            {result.details && (
                              <button
                                onClick={() => setExpandedResult(expandedResult === index ? null : index)}
                                className="mt-3 text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
                              >
                                {expandedResult === index ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {expandedResult === index ? "Masquer" : "Voir détails"}
                              </button>
                            )}
                            {expandedResult === index && result.details && (
                              <pre className="mt-3 text-xs bg-white p-3 rounded-lg border overflow-x-auto">
                                {JSON.stringify(result.details, null, 2)}
                              </pre>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* History Tab */}
            {activeTab === "history" && (
              <div className="h-full overflow-y-auto p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-semibold text-gray-900">Historique des conversations</h2>
                  <button onClick={loadConversations} className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                    <Clock className="w-4 h-4" /> Actualiser
                  </button>
                </div>

                {isLoadingHistory ? (
                  <div className="flex flex-col items-center justify-center h-64">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
                    <p className="text-sm text-gray-500">Chargement...</p>
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                    <History className="w-16 h-16 mb-4 opacity-30" />
                    <p className="text-base font-medium">Aucune conversation</p>
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Créer une conversation
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {conversations.map((conv) => (
                      <div
                        key={conv.id}
                        className={`bg-white border rounded-xl p-4 hover:shadow-md cursor-pointer group ${conv.id === conversationId ? 'border-indigo-300 bg-indigo-50' : 'border-gray-200'
                          }`}
                        onClick={() => loadConversation(conv)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Folder className="w-4 h-4 text-gray-400" />
                              <h3 className="font-semibold text-gray-900 truncate">{conv.title || 'Conversation'}</h3>
                            </div>
                            <span className="text-xs text-gray-500">{formatDate(conv.updated_at)}</span>
                          </div>
                          <button
                            onClick={(e) => deleteConversation(conv.id, e)}
                            className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-red-600 transition"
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
              <span className={`px-1.5 py-0.5 rounded ${useV2 ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                }`}>
                Version: {useV2 ? '2' : '1'}
              </span>
              <button onClick={scrollToBottom} className="p-1 hover:bg-gray-200 rounded">
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}