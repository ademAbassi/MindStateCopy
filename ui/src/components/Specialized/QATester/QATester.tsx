import React, { useEffect, useRef, useState } from "react";
import {
  Loader2,
  Send,
  TestTube,
  Zap,
  Code2,
  CheckSquare,
  Square,
  MessageSquare,
  Copy,
  Check,
  ChevronDown,
} from "lucide-react";
import { qaAgentService } from "../../../api/qaAgentService";

type Tab = "chat" | "testcases" | "selenium";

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
  const [copied, setCopied] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const startSession = async () => {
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
      setStarted(true);
    } catch {
      alert("Backend hors ligne.");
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
        setTestCases(res.test_cases.map((tc: any) => ({ 
          ...tc, 
          checked: false,
          steps: Array.isArray(tc.steps) ? tc.steps : [],
          expected_result: tc.expected_result || "Test réussi",
          priority: tc.priority || "Medium"
        })));
      } else {
        setTestCases([]);
      }

      // Code Selenium reçu directement du backend
      if (res.selenium_code) {
        setSeleniumCode(res.selenium_code);
      } else {
        setSeleniumCode("");
      }

    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Erreur de connexion." }]);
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

  if (!started) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 flex items-center justify-center p-6">
        <div className="text-center max-w-2xl">
          <div className="w-20 h-20 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-2xl">
            <TestTube className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-5xl font-bold text-gray-900 mb-4">QA Automation Assistant</h1>
          <p className="text-xl text-gray-600 mb-12">
            Génération automatique de cas de test + code Selenium
          </p>
          <button
            onClick={startSession}
            disabled={isThinking}
            className="px-10 py-5 bg-indigo-600 text-white text-lg font-semibold rounded-2xl shadow-2xl hover:bg-indigo-700 transition-all flex items-center gap-3 mx-auto"
          >
            {isThinking ? <Loader2 className="w-6 h-6 animate-spin" /> : <Zap className="w-6 h-6" />}
            Démarrer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 p-4 md:p-8 flex items-center justify-center">
      {/* Carte fixe avec taille définie */}
      <div className="w-full max-w-6xl h-[85vh] max-h-[900px]">
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col h-full border border-gray-200">
          {/* Header */}
          <div className="border-b border-gray-200 bg-gradient-to-r from-indigo-50 to-white px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-md">
                  <TestTube className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-gray-900">QA Automation Assistant</h1>
                  <p className="text-gray-600 text-xs">Génération intelligente de tests</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <button
                  onClick={startSession}
                  className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition shadow-sm"
                >
                  Nouvelle session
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
            </div>
          </div>

          {/* Contenu principal avec hauteur fixe et scroll interne */}
          <div className="flex-1 overflow-hidden min-h-0">
            {/* Chat Tab */}
            {activeTab === "chat" && (
              <div className="h-full flex flex-col">
                {/* Zone des messages avec scroll */}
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

                {/* Input - toujours visible en bas */}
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
                      </div>
                      <button
                        onClick={copyCode}
                        className="flex items-center gap-1 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded transition text-xs font-medium border border-gray-700"
                      >
                        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copied ? "Copié" : "Copier"}
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto bg-gray-900">
                      <pre className="p-4 text-green-400 overflow-x-auto text-xs font-mono leading-relaxed">
                        <code>{seleniumCode}</code>
                      </pre>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                    <Code2 className="w-12 h-12 mb-3 opacity-30" />
                    <p className="text-base font-medium">Aucun code généré</p>
                    <p className="text-sm mt-1 text-center">Utilisez le chat pour générer du code Selenium</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-gray-200 bg-gray-50 px-4 py-2">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
                  Session active
                </span>
                <span className="font-mono bg-gray-200 px-1.5 py-0.5 rounded text-[10px]">
                  {sessionId?.substring(0, 6)}...
                </span>
              </div>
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
  );
}