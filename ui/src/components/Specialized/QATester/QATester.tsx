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
import { qaAgentService, qaAgentServiceV2, SessionInfo, TestCase, TestResult } from "../../../api/qaAgentService";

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

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const sessionsV1 = await qaAgentService.getAllSessions();
      const sessionsV2 = await qaAgentServiceV2.getAllSessions();
      
      const allSessions = [...sessionsV1, ...sessionsV2]
        .sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime())
        .map(session => ({
          ...session,
          lastActivity: formatDate(session.lastActivity),
          title: session.title || `Session ${session.version || 'v1'} du ${new Date(session.lastActivity).toLocaleDateString()}`
        }));
      
      setHistorySessions(allSessions);
    } catch (error) {
      console.error("Erreur chargement historique:", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const loadSession = async (session: SessionInfo) => {
    try {
      if (sessionId) {
        const service = getService();
        await saveCurrentSession(service);
      }
      
      const isV2Session = session.version === 'v2';
      setUseV2(isV2Session);
      const service = isV2Session ? qaAgentServiceV2 : qaAgentService;
      
      setSessionId(session.id);
      setMessages(session.messages || [{
        role: "assistant",
        content: getWelcomeMessage(isV2Session),
      }]);
      setTestCases(session.testCases || []);
      setSeleniumCode(session.seleniumCode || "");
      setEditedCode(session.seleniumCode || "");
      setTestResults(session.testResults || []);
      setIsEditingCode(false);
      setSelectedHistorySession(session);
      setActiveTab("chat");
      service.loadSession(session.id);
      scrollToBottom();
    } catch (error) {
      console.error("Erreur chargement session:", error);
      setError("Erreur lors du chargement de la session");
    }
  };

  const getWelcomeMessage = (isV2: boolean): string => {
    if (isV2) {
      return "Salut ! Je suis l'assistant QA v2 avec MCP. Envoie-moi une URL ou décris une fonctionnalité → je génère les tests et exécute directement dans le navigateur.";
    }
    return "Salut ! Envoie-moi une URL ou décris une fonctionnalité → je génère les tests + code Selenium.";
  };

  const saveCurrentSession = async (service: any) => {
    if (!sessionId) return;
    try {
      const sessions = await service.getAllSessions();
      const sessionIndex = sessions.findIndex((s: SessionInfo) => s.id === sessionId);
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
            ? (messages[0].content.substring(0, 50) || `Session ${useV2 ? 'v2' : 'v1'} du ${new Date().toLocaleDateString()}`)
            : `Session ${useV2 ? 'v2' : 'v1'} du ${new Date().toLocaleDateString()}`,
          version: useV2 ? 'v2' : 'v1'
        };
        localStorage.setItem("qa_sessions_history", JSON.stringify(sessions));
      }
    } catch (error) {
      console.error("Erreur sauvegarde session:", error);
    }
  };

  const deleteSession = async (sessionIdToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Supprimer cette session ? Cette action est irréversible.")) {
      const session = historySessions.find(s => s.id === sessionIdToDelete);
      const service = session?.version === 'v2' ? qaAgentServiceV2 : qaAgentService;
      
      await service.deleteSession(sessionIdToDelete);
      await loadHistory();
      if (sessionIdToDelete === sessionId) {
        await startSession();
      }
    }
  };

  const startSession = async () => {
    if (sessionId) {
      const service = getService();
      await saveCurrentSession(service);
    }
    
    setIsThinking(true);
    setError(null);
    try {
      const service = getService();
      const session_id = await service.initialize();
      setSessionId(session_id);
      setMessages([{
        role: "assistant",
        content: getWelcomeMessage(useV2),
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
    } catch (err: any) {
      console.error("Session initialization error:", err);
      setError(`Erreur d'initialisation: ${err.message || 'Vérifiez que le serveur est démarré sur http://localhost:8000'}`);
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
    setError(null);
    
    try {
      const service = getService();
      const res = await service.talk(sessionId, userMsg);

      let cleanResponse = res.response || "";
      cleanResponse = cleanResponse.replace(/```[\s\S]*?```/g, "[Code Selenium généré]").trim();
      if (!cleanResponse) cleanResponse = "Analyse terminée. Résultats disponibles dans les onglets.";

      setMessages(prev => [...prev, { role: "assistant", content: cleanResponse }]);

      // DEBUG: Log pour voir ce que retourne le backend
      console.log("=== BACKEND RESPONSE ===");
      console.log("Response:", cleanResponse.substring(0, 200));
      console.log("Test cases from backend:", res.test_cases?.length || 0);
      console.log("Test results from backend:", res.test_results?.length || 0);
      if (res.test_results && res.test_results.length > 0) {
        console.log("First result status:", res.test_results[0]?.status);
      }

      if (useV2) {
        // V2: Gérer les résultats MCP
        let v2Results: TestResult[] = [];
        
        if (res.test_results && res.test_results.length > 0) {
          // Utiliser les résultats du backend s'ils existent
          v2Results = res.test_results;
          console.log("Using backend results for v2");
        } else {
          // Créer des résultats à partir de la réponse
          console.log("Creating v2 results from response");
          const responseLower = cleanResponse.toLowerCase();
          let status: 'success' | 'failure' | 'error' = 'success';
          
          // Déterminer le statut basé sur le contenu de la réponse
          if (responseLower.includes('succès') || 
              responseLower.includes('chargé') ||
              responseLower.includes('réussi') ||
              responseLower.includes('ok') ||
              responseLower.includes('terminé') ||
              responseLower.includes('completed')) {
            status = 'success';
          } else if (responseLower.includes('erreur') ||
                    responseLower.includes('échec') ||
                    responseLower.includes('failed') ||
                    responseLower.includes('échoué') ||
                    responseLower.includes('fail')) {
            status = 'failure';
          } else if (responseLower.includes('exception') ||
                    responseLower.includes('timeout') ||
                    responseLower.includes('crash') ||
                    responseLower.includes('error')) {
            status = 'error';
          }
          
          v2Results = [{
            status: status,
            message: cleanResponse.substring(0, 300) + (cleanResponse.length > 300 ? '...' : ''),
            details: {
              rawResponse: cleanResponse,
              userInput: userMsg,
              executionType: 'mcp_browser',
              timestamp: new Date().toISOString(),
              version: 'v2',
              detectedStatus: status
            },
            execution_time: undefined
          }];
        }
        
        console.log("Final v2 results:", v2Results);
        setTestResults(v2Results);
        setActiveTab("results");
        
      } else {
        // V1: Logique existante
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

        if (res.selenium_code) {
          setSeleniumCode(res.selenium_code);
          setEditedCode(res.selenium_code);
        }

        if (res.test_results && res.test_results.length > 0) {
          setTestResults(res.test_results);
          setActiveTab("results");
        }
      }

      await saveCurrentSession(service);
      await loadHistory();
    } catch (err: any) {
      console.error("Talk error:", err);
      setError(`Erreur: ${err.message || 'Vérifiez la connexion au serveur'}`);
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Désolé, une erreur s'est produite. Vérifiez que le serveur backend est démarré sur http://localhost:8000" 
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

  const saveEditedCode = async () => {
    setSeleniumCode(editedCode);
    setIsEditingCode(false);
    const service = getService();
    await saveCurrentSession(service);
  };

  const runEditedCode = async () => {
    if (!sessionId || useV2) {
      alert("La fonction rerun n'est disponible qu'en version v1.");
      return;
    }

    setIsThinking(true);
    try {
      const result = await qaAgentService.rerunWithCode(sessionId, editedCode, testCases);

      setMessages(prev => [...prev, {
        role: "assistant",
        content: `Code modifié exécuté :\n${result.results.substring(0, 300)}${result.results.length > 300 ? '...' : ''}`
      }]);

      setSeleniumCode(editedCode);

      if (result.test_results && result.test_results.length > 0) {
        setTestResults(result.test_results);
      } else {
        const fallbackStatus = result.results.includes('PASSED') || result.results.includes('SUCCESS') || result.results.includes('✅')
          ? 'success'
          : 'failure';

        setTestResults([{
          status: fallbackStatus,
          message: result.results.substring(0, 500) + (result.results.length > 500 ? '...' : ''),
          details: { rawText: result.results }
        }]);
      }

      setActiveTab("results");
      setIsEditingCode(false);

      await saveCurrentSession(qaAgentService);
      await loadHistory();
      scrollToBottom();
    } catch (error) {
      console.error("Erreur lors de l'exécution du code modifié :", error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Erreur lors de l'exécution du code modifié. Vérifiez le serveur."
      }]);
    } finally {
      setIsThinking(false);
    }
  };

  const getResultsStats = () => {
    console.log("=== DEBUG: Analyzing test results ===");
    console.log("Raw testResults:", testResults);
    
    // Normaliser les statuts pour s'assurer qu'ils sont en minuscules
    const normalizedResults = testResults.map(result => {
      const status = (result.status || '').toString().toLowerCase().trim();
      let normalizedStatus = 'unknown';
      
      // Normaliser différents formats de statuts
      if (status.includes('success') || status.includes('pass') || status.includes('succeed') || 
          status.includes('succès') || status.includes('réussi') || status.includes('completed') ||
          status === 'ok' || status === 'true' || status === '1') {
        normalizedStatus = 'success';
      } else if (status.includes('fail') || status.includes('failed') || 
                status.includes('échec') || status.includes('échoué') ||
                status === 'false' || status === '0') {
        normalizedStatus = 'failure';
      } else if (status.includes('error') || status.includes('exception') || 
                status.includes('erreur') || status.includes('timeout') ||
                status.includes('crash')) {
        normalizedStatus = 'error';
      } else if (status === 'success' || status === 'failure' || status === 'error') {
        normalizedStatus = status;
      }
      
      console.log(`Original status: "${result.status}" -> Normalized: "${normalizedStatus}"`);
      
      return {
        ...result,
        normalizedStatus
      };
    });
    
    // Compter avec statuts normalisés
    const successCount = normalizedResults.filter(r => r.normalizedStatus === 'success').length;
    const failureCount = normalizedResults.filter(r => r.normalizedStatus === 'failure').length;
    const errorCount = normalizedResults.filter(r => r.normalizedStatus === 'error').length;
    const totalCount = testResults.length;
    
    console.log("Final counts:", { 
      successCount, 
      failureCount, 
      errorCount, 
      totalCount 
    });
    
    const successRate = totalCount > 0 ? (successCount / totalCount) * 100 : 0;
    
    return { 
      successCount, 
      failureCount, 
      errorCount, 
      totalCount, 
      successRate
    };
  };

  const switchVersion = async (newUseV2: boolean) => {
    if (newUseV2 === useV2) return;
    
    if (sessionId && messages.length > 1) {
      if (!window.confirm("Changer de version créera une nouvelle session. Voulez-vous continuer ?")) {
        return;
      }
    }
    
    setUseV2(newUseV2);
    await startSession();
  };

  useEffect(() => {
    const loadInitialData = async () => {
      await loadHistory();
      const currentV2 = await qaAgentServiceV2.getCurrentSession();
      if (currentV2.sessionId && currentV2.session) {
        setStarted(true);
        setUseV2(true);
        setSessionId(currentV2.sessionId);
        setMessages(currentV2.session.messages || [{
          role: "assistant",
          content: getWelcomeMessage(true),
        }]);
        setTestCases(currentV2.session.testCases || []);
        setSeleniumCode(currentV2.session.seleniumCode || "");
        setEditedCode(currentV2.session.seleniumCode || "");
        setTestResults(currentV2.session.testResults || []);
        setSelectedHistorySession(currentV2.session);
      } else {
        const currentV1 = await qaAgentService.getCurrentSession();
        if (currentV1.sessionId && currentV1.session) {
          setStarted(true);
          setUseV2(false);
          setSessionId(currentV1.sessionId);
          setMessages(currentV1.session.messages || [{
            role: "assistant",
            content: getWelcomeMessage(false),
          }]);
          setTestCases(currentV1.session.testCases || []);
          setSeleniumCode(currentV1.session.seleniumCode || "");
          setEditedCode(currentV1.session.seleniumCode || "");
          setTestResults(currentV1.session.testResults || []);
          setSelectedHistorySession(currentV1.session);
        }
      }
    };
    loadInitialData();
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const service = getService();
      saveCurrentSession(service);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [messages, testCases, seleniumCode, testResults, sessionId, useV2]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (started && sessionId) {
        const service = getService();
        saveCurrentSession(service);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [started, sessionId, messages, testCases, seleniumCode, testResults, useV2]);

  if (!started) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 flex items-center justify-center p-6">
        <div className="text-center max-w-2xl">
          <h1 className="text-5xl font-bold text-gray-900 mb-4">QA Automation Assistant</h1>
          <p className="text-xl text-gray-600 mb-8">
            Génération automatique de cas de test avec historique
          </p>
          
          {/* Sélecteur de version */}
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
                  <span className="text-xs text-gray-500">Génère du code</span>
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
                  <span className="text-xs text-gray-500">Exécution directe</span>
                </div>
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
              <p className="text-red-700">{error}</p>
              <p className="text-sm text-red-600 mt-2">
                Vérifiez que le serveur backend est démarré sur http://localhost:8000
              </p>
            </div>
          )}

          <button
            onClick={startSession}
            disabled={isThinking}
            className="px-10 py-5 bg-indigo-600 text-white text-lg font-semibold rounded-2xl shadow-2xl hover:bg-indigo-700 transition-all flex items-center gap-3 mx-auto"
          >
            {isThinking ? <Loader2 className="w-6 h-6 animate-spin" /> : <Zap className="w-6 h-6" />}
            Démarrer avec la version {useV2 ? '2' : '1'}
          </button>

          {historySessions.length > 0 && (
            <div className="mt-12 text-left">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-800">Sessions récentes</h3>
                <button onClick={loadHistory} className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                  <History className="w-4 h-4" /> Actualiser
                </button>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                {historySessions.slice(0, 5).map(session => (
                  <div
                    key={session.id}
                    onClick={() => { loadSession(session); setStarted(true); }}
                    className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md cursor-pointer transition-all group"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Folder className="w-4 h-4 text-gray-400" />
                          <span className={`text-xs px-2 py-0.5 rounded ${
                            session.version === 'v2' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                          }`}>
                            {session.version?.toUpperCase() || 'V1'}
                          </span>
                          <p className="text-sm font-medium text-gray-900 truncate">{session.title}</p>
                        </div>
                        <p className="text-xs text-gray-500 line-clamp-1 mb-2">{session.preview}</p>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-gray-400">{session.lastActivity}</span>
                          {session.messageCount > 0 && <span className="text-xs text-gray-400">• {session.messageCount} message(s)</span>}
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
                    {selectedHistorySession ? `Session historique • ${selectedHistorySession.title}` : "Nouvelle session"}
                  </p>
                </div>
                <button
                  onClick={() => switchVersion(!useV2)}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-2 text-sm font-medium transition ${
                    useV2 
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
                  <span className="text-xs opacity-70">Cliquer pour changer</span>
                </button>
              </div>
              <div className="flex items-center gap-4">
                <button
                  onClick={loadHistory}
                  className="px-3 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition flex items-center gap-2"
                  title="Rafraîchir l'historique"
                >
                  <History className="w-4 h-4" /> Actualiser
                </button>
                <button
                  onClick={startSession}
                  className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition shadow-sm flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" /> Nouvelle
                </button>
              </div>
            </div>

            {/* Tabs - Selenium masqué pour v2 */}
            <div className="flex mt-4 bg-gray-100 rounded-lg p-1 w-fit overflow-x-auto">
              <button
                onClick={() => setActiveTab("chat")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
                  activeTab === "chat" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <MessageSquare className="w-4 h-4" /> Chat
                {messages.filter(m => m.role === "user").length > 0 && (
                  <span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded-full">
                    {messages.filter(m => m.role === "user").length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("testcases")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
                  activeTab === "testcases" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <CheckSquare className="w-4 h-4" /> Test Cases
                {testCases.length > 0 && (
                  <span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded-full">{testCases.length}</span>
                )}
              </button>
              
              {/* Onglet Selenium seulement pour v1 */}
              {!useV2 && (
                <button
                  onClick={() => setActiveTab("selenium")}
                  className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
                    activeTab === "selenium" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Code2 className="w-4 h-4" /> Selenium
                  {seleniumCode && <span className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full">✓</span>}
                </button>
              )}
              
              <button
                onClick={() => setActiveTab("results")}
                className={`px-5 py-2 rounded-md flex items-center gap-2 text-sm font-medium transition shrink-0 ${
                  activeTab === "results" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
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
                  activeTab === "history" ? "bg-white shadow-sm text-indigo-700 border border-gray-200" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <History className="w-4 h-4" /> Historique
                {historySessions.length > 0 && (
                  <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full">{historySessions.length}</span>
                )}
              </button>
            </div>

            {error && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-700">{error}</p>
                <p className="text-xs text-red-600 mt-1">
                  Vérifiez que le serveur backend est démarré sur http://localhost:8000
                </p>
              </div>
            )}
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
                        <span>Mode v2: Exécution directe via MCP • Endpoint: /api/qa-agent-v2</span>
                      </>
                    ) : (
                      <>
                        <Cpu className="w-3 h-3 text-blue-600" />
                        <span>Mode v1: Génération de code Selenium • Endpoint: /api/qa-agent</span>
                      </>
                    )}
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
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Aller au Chat
                    </button>
                  </div>
                ) : (
                  <div className="p-6 space-y-4">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="text-lg font-semibold text-gray-900">{testCases.length} cas de test générés</h3>
                      <div className="text-sm text-gray-500">{testCases.filter(tc => tc.checked).length} sélectionnés</div>
                    </div>
                    {testCases.map((tc, i) => (
                      <div key={i} className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-sm transition-shadow">
                        <div className="flex items-start gap-4">
                          <button onClick={() => toggleTestCase(i)} className="mt-1">
                            {tc.checked ? <CheckSquare className="w-5 h-5 text-indigo-600" /> : <Square className="w-5 h-5 text-gray-400 hover:text-gray-600" />}
                          </button>
                          <div className="flex-1">
                            <div className="flex items-start justify-between mb-3">
                              <h3 className="text-base font-semibold text-gray-900">{tc.title}</h3>
                              {tc.priority && (
                                <span className={`px-2 py-1 text-xs rounded-full shrink-0 ${
                                  tc.priority.toLowerCase().includes('high') || tc.priority.toLowerCase().includes('haute')
                                    ? 'bg-red-100 text-red-800'
                                    : tc.priority.toLowerCase().includes('medium') || tc.priority.toLowerCase().includes('moyenne')
                                    ? 'bg-yellow-100 text-yellow-800'
                                    : 'bg-blue-100 text-blue-800'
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

            {/* Selenium Tab - seulement pour v1 */}
            {activeTab === "selenium" && !useV2 && (
              <div className="h-full flex flex-col">
                {seleniumCode ? (
                  <>
                    <div className="flex items-center justify-between bg-gray-900 px-4 py-2 border-b border-gray-800">
                      <div className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-green-400" />
                        <span className="text-gray-300 font-mono text-xs">selenium_test.py</span>
                        {isEditingCode && <span className="text-yellow-400 text-xs font-medium bg-yellow-900/30 px-2 py-0.5 rounded">Édition en cours</span>}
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
                              disabled={isThinking}
                              className="flex items-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded transition text-xs font-medium disabled:bg-green-800"
                            >
                              {isThinking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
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
                          <span>Ctrl+S → sauvegarder</span>
                          <span className="text-gray-500">|</span>
                          <span>Esc → annuler</span>
                          <span className="text-gray-500">|</span>
                          <span>Ctrl+R → exécuter</span>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <Code2 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun code généré</p>
                    <p className="text-sm mt-1 text-center">Utilisez le chat pour générer du code Selenium</p>
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Aller au Chat
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Message pour v2 quand on essaie d'accéder à Selenium */}
            {activeTab === "selenium" && useV2 && (
              <div className="h-full flex flex-col items-center justify-center p-8">
                <Code2 className="w-16 h-16 text-gray-300 mb-4" />
                <h3 className="text-lg font-semibold text-gray-700 mb-2">Non disponible en version 2</h3>
                <p className="text-gray-500 text-center mb-6">
                  La version 2 utilise MCP pour exécuter directement les tests dans le navigateur.<br />
                  Il n'y a donc pas de code Selenium à afficher ou modifier.
                </p>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setActiveTab("chat")}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition"
                  >
                    Retour au Chat
                  </button>
                  <button 
                    onClick={() => setActiveTab("results")}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                  >
                    Voir les Résultats
                  </button>
                </div>
              </div>
            )}

            {/* Résultats Tab - VERSION CORRIGÉE */}
            {activeTab === "results" && (
              <div className="h-full overflow-y-auto">
                {testResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <BarChart3 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun résultat de test</p>
                    <p className="text-sm mt-1 text-center mb-4">
                      {useV2 
                        ? "Exécutez des tests via le chat pour voir les résultats"
                        : "Exécutez des tests Selenium pour voir les résultats"
                      }
                    </p>
                    <div className="flex gap-3">
                      <button onClick={() => setActiveTab("chat")} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                        Aller au Chat
                      </button>
                      {!useV2 && (
                        <button onClick={() => setActiveTab("selenium")} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg text-sm font-medium hover:bg-gray-300 transition">
                          Voir le Code
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-6">
                    {/* Statistiques - Format comme dans l'image */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                      {/* Total */}
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-blue-700 font-medium mb-1">Total</p>
                            <p className="text-2xl font-bold text-blue-800">{stats.totalCount}</p>
                          </div>
                          <BarChart3 className="w-6 h-6 text-blue-500 opacity-70" />
                        </div>
                      </div>
                      
                      {/* Échecs */}
                      <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-red-700 font-medium mb-1">Échecs</p>
                            <p className="text-2xl font-bold text-red-800">{stats.failureCount}</p>
                          </div>
                          <AlertCircle className="w-6 h-6 text-red-500 opacity-70" />
                        </div>
                      </div>
                      
                      {/* Erreurs */}
                      <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-yellow-700 font-medium mb-1">Erreurs</p>
                            <p className="text-2xl font-bold text-yellow-800">{stats.errorCount}</p>
                          </div>
                          <AlertTriangle className="w-6 h-6 text-yellow-500 opacity-70" />
                        </div>
                      </div>
                      
                      {/* Succès */}
                      <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-green-700 font-medium mb-1">Succès</p>
                            <p className="text-2xl font-bold text-green-800">{stats.successCount}</p>
                          </div>
                          <CheckCircle className="w-6 h-6 text-green-500 opacity-70" />
                        </div>
                      </div>
                    </div>

                    {/* Détails des résultats - Titre */}
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Détails des résultats</h3>
                    
                    {/* Liste des résultats */}
                    <div className="space-y-3 mb-6">
                      {testResults.map((result, index) => {
                        // Déterminer la couleur basée sur le statut normalisé
                        const status = (result.status || '').toString().toLowerCase();
                        let statusColor = 'gray';
                        let statusText = 'Inconnu';
                        let icon = '❓';
                        
                        if (status.includes('success') || status.includes('pass') || status.includes('succès') || status.includes('réussi')) {
                          statusColor = 'green';
                          statusText = '✅ Succès';
                          icon = '✅';
                        } else if (status.includes('fail') || status.includes('échec') || status.includes('échoué')) {
                          statusColor = 'red';
                          statusText = '❌ Échec';
                          icon = '❌';
                        } else if (status.includes('error') || status.includes('erreur') || status.includes('exception')) {
                          statusColor = 'yellow';
                          statusText = '⚠️ Erreur';
                          icon = '⚠️';
                        }
                        
                        return (
                          <div
                            key={index}
                            className={`border rounded-xl p-4 ${
                              statusColor === 'green' ? 'bg-green-50 border-green-200' :
                              statusColor === 'red' ? 'bg-red-50 border-red-200' :
                              statusColor === 'yellow' ? 'bg-yellow-50 border-yellow-200' :
                              'bg-gray-50 border-gray-200'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-3">
                                <div className={`w-3 h-3 rounded-full ${
                                  statusColor === 'green' ? 'bg-green-500' :
                                  statusColor === 'red' ? 'bg-red-500' :
                                  statusColor === 'yellow' ? 'bg-yellow-500' :
                                  'bg-gray-500'
                                }`} />
                                <span className={`font-medium ${
                                  statusColor === 'green' ? 'text-green-700' :
                                  statusColor === 'red' ? 'text-red-700' :
                                  statusColor === 'yellow' ? 'text-yellow-700' :
                                  'text-gray-700'
                                }`}>
                                  {statusText}
                                </span>
                              </div>
                              <span className="text-xs font-mono text-gray-500">Test #{index + 1}</span>
                            </div>
                            <p className="text-sm text-gray-700 mt-2">{result.message}</p>
                            {result.details && (
                              <button
                                onClick={() => setExpandedResult(expandedResult === index ? null : index)}
                                className="mt-3 text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
                              >
                                {expandedResult === index ? (
                                  <> <EyeOff className="w-3 h-3" /> Masquer les détails </>
                                ) : (
                                  <> <Eye className="w-3 h-3" /> Voir les détails </>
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
                        );
                      })}
                    </div>

                    {/* Résumé - VERSION CORRIGÉE */}
                    {stats.totalCount > 0 && (
                      <div className="mt-6 p-4 bg-gray-50 border border-gray-200 rounded-xl">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-semibold text-gray-900 mb-1">Résumé</h4>
                            <p className="text-sm text-gray-600">
                              {(() => {
                                // Si aucun test n'a de statut reconnu
                                if (stats.successCount === 0 && stats.failureCount === 0 && stats.errorCount === 0) {
                                  return `sur ${stats.totalCount} test${stats.totalCount > 1 ? 's' : ''} • Aucun test exécuté`;
                                }
                                
                                // Construire la liste des résultats
                                const parts = [];
                                if (stats.successCount > 0) {
                                  parts.push(`${stats.successCount} réussite${stats.successCount > 1 ? 's' : ''}`);
                                }
                                if (stats.failureCount > 0) {
                                  parts.push(`${stats.failureCount} échec${stats.failureCount > 1 ? 's' : ''}`);
                                }
                                if (stats.errorCount > 0) {
                                  parts.push(`${stats.errorCount} erreur${stats.errorCount > 1 ? 's' : ''}`);
                                }
                                
                                let resultText = "";
                                if (parts.length > 0) {
                                  resultText = `${parts.join(', ')} sur ${stats.totalCount} test${stats.totalCount > 1 ? 's' : ''}`;
                                } else {
                                  resultText = `sur ${stats.totalCount} test${stats.totalCount > 1 ? 's' : ''}`;
                                }
                                
                                // Ajouter le taux de succès si pertinent
                                if (stats.successCount > 0 || stats.failureCount > 0) {
                                  const successRate = stats.successRate;
                                  if (successRate === 100) {
                                    resultText += ` • Taux de succès : 100%`;
                                  } else if (successRate > 0) {
                                    resultText += ` • Taux de succès : ${successRate.toFixed(1)}%`;
                                  }
                                }
                                
                                return resultText;
                              })()}
                            </p>
                          </div>
                          
                          {/* Badges conditionnels */}
                          {stats.successCount === stats.totalCount && stats.totalCount > 0 && (
                            <span className="px-3 py-1 bg-green-100 text-green-800 text-sm font-medium rounded-full">
                              ✅ Tous les tests réussis
                            </span>
                          )}
                          
                          {stats.successCount === 0 && stats.failureCount === 0 && stats.errorCount === 0 && stats.totalCount > 0 && (
                            <span className="px-3 py-1 bg-yellow-100 text-yellow-800 text-sm font-medium rounded-full">
                              ⏳ Tests en attente
                            </span>
                          )}
                          
                          {stats.failureCount > 0 && stats.successCount === 0 && (
                            <span className="px-3 py-1 bg-red-100 text-red-800 text-sm font-medium rounded-full">
                              ❌ Tests échoués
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
                      <button onClick={loadHistory} className="text-sm text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1">
                        <Clock className="w-4 h-4" /> Actualiser
                      </button>
                      <span className="text-sm text-gray-500">{historySessions.length} session(s)</span>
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
                    <button onClick={() => setActiveTab("chat")} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition">
                      Créer une session
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {historySessions.map((session) => (
                      <div
                        key={session.id}
                        className={`bg-white border rounded-xl p-4 hover:shadow-md cursor-pointer group ${
                          session.id === sessionId ? 'border-indigo-300 bg-indigo-50' : 'border-gray-200 hover:border-indigo-300'
                        }`}
                        onClick={() => loadSession(session)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Folder className="w-4 h-4 text-gray-400" />
                              <span className={`text-xs px-2 py-0.5 rounded ${
                                session.version === 'v2' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {session.version?.toUpperCase() || 'V1'}
                              </span>
                              <h3 className="font-semibold text-gray-900 truncate">{session.title}</h3>
                            </div>
                            <p className="text-sm text-gray-600 mb-2 line-clamp-1">{session.preview}</p>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1 text-xs text-gray-500">
                                <Clock className="w-3 h-3" /> {session.lastActivity}
                              </span>
                              <div className="flex items-center gap-1">
                                {session.testCasesCount && session.testCasesCount > 0 && (
                                  <span className="text-xs text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">{session.testCasesCount} tests</span>
                                )}
                                {session.hasTestResults && (
                                  <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded">résultats</span>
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
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded ${
                  useV2 ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                }`}>
                  Version: {useV2 ? '2' : '1'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {activeTab === "selenium" && seleniumCode && !isEditingCode && !useV2 && (
                  <button onClick={startEditingCode} className="text-xs text-indigo-600 hover:text-indigo-800 font-medium">
                    Modifier le code
                  </button>
                )}
                <button onClick={scrollToBottom} className="p-1 hover:bg-gray-200 rounded" title="Descendre">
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