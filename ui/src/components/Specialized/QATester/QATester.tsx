// src/pages/QATester/QATester.tsx
import React, {useEffect, useState} from "react";
import {qaAgentService} from "../../../api/qaAgentService";

export default function QATester() {
    const [activeTab, setActiveTab] = useState<"dashboard" | "chat" | "failed" | "bugs" | "testcases" | "codegen">("dashboard");

    const [failedTests, setFailedTests] = useState<any[]>([]);
    const [bugs, setBugs] = useState<any[]>([]);
    const [testCases, setTestCases] = useState<any[]>([]);
    const [isHealthy, setIsHealthy] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            setError(null);
            try {
                const [failed, bugList, cases, healthy] = await Promise.all([
                    qaAgentService.getFailedTests().catch(() => []),
                    qaAgentService.getBugs().catch(() => []),
                    qaAgentService.getTestCases().catch(() => []),
                    qaAgentService.health().catch(() => false),
                ]);
                setFailedTests(failed);
                setBugs(bugList);
                setTestCases(cases);
                setIsHealthy(healthy);
            } catch (err) {
                setError("Erreur lors du chargement des données");
                console.error("Erreur lors du chargement:", err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
            {/* Header avec status */}
            <div className="bg-white shadow-sm border-b">
                <div className="max-w-7xl mx-auto px-6 py-5 flex justify-between items-center">
                    <h1 className="text-3xl font-bold text-gray-900">Assistant QA Intelligent</h1>
                    <div className="flex items-center gap-3">


                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 py-8">
                {/* Navigation */}
                <div className="flex flex-wrap gap-2 bg-gray-100 p-1 rounded-xl mb-8">
                    {[
                        {id: "dashboard", label: "Tableau de bord", icon: "📊"},
                        {id: "chat", label: "Chat Assistant", icon: "💬"},
                        {id: "failed", label: "Tests en échec", icon: "❌"},
                        {id: "bugs", label: "Bugs", icon: "🐛"},
                        {id: "testcases", label: "Cas de tests", icon: "📋"},
                        {id: "codegen", label: "Générer code", icon: "💻"},
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`flex items-center gap-2 px-5 py-3 rounded-lg font-medium transition-all ${
                                activeTab === tab.id
                                    ? "bg-white text-emerald-600 shadow-md"
                                    : "text-gray-600 hover:text-gray-900"
                            }`}
                        >
                            <span>{tab.icon}</span>
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Affichage des erreurs */}
                {error && (
                    <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                        <p className="text-red-700">{error}</p>
                    </div>
                )}

                {/* Contenu */}
                {activeTab === "dashboard" &&
                    <Dashboard failed={failedTests.length} bugs={bugs.length} cases={testCases.length} loading={loading}
                               error={error}/>}
                {activeTab === "chat" && <ChatView/>}
                {activeTab === "failed" && <FailedTestsView tests={failedTests} loading={loading}/>}
                {activeTab === "bugs" && <BugsView bugs={bugs} loading={loading}/>}
                {activeTab === "testcases" && <TestCasesView cases={testCases} loading={loading}/>}
                {activeTab === "codegen" && <CodeGenView/>}
            </div>
        </div>
    );
}

// ─────────────────────────── VUES RÉELLES ───────────────────────────

function Dashboard({failed, bugs, cases, loading, error}: {
    failed: number;
    bugs: number;
    cases: number;
    loading: boolean;
    error: string | null
}) {
    if (loading) return <div className="text-center py-20 text-gray-500">Chargement des données...</div>;
    if (error) return <div className="text-center py-20 text-red-500">{error}</div>;

    return (
        <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
                <div className="text-6xl mb-4">{failed > 0 ? "❌" : "✅"}</div>
                <h3 className={`text-2xl font-bold ${failed > 0 ? "text-red-600" : "text-emerald-600"}`}>
                    {failed} test{failed !== 1 ? "s" : ""} échoué{failed > 1 ? "s" : ""}
                </h3>
            </div>
            <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
                <div className="text-6xl mb-4">🐛</div>
                <h3 className="text-2xl font-bold text-orange-600">
                    {bugs} bug{bugs !== 1 ? "s" : ""} ouvert{bugs > 1 ? "s" : ""}
                </h3>
            </div>
            <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
                <div className="text-6xl mb-4">📋</div>
                <h3 className="text-2xl font-bold text-indigo-600">
                    {cases} cas de test
                </h3>
                <p className="text-gray-600 mt-2">Prêts à être automatisés</p>
            </div>
        </div>
    );
}

function ChatView() {
    const [message, setMessage] = useState("");
    const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
    const [isSending, setIsSending] = useState(false);

    const send = async () => {
        if (!message.trim() || isSending) return;
        const userMsg = message;
        setMessages(prev => [...prev, {role: "user", content: userMsg}]);
        setMessage("");
        setIsSending(true);

        try {
            const reply = await qaAgentService.chat(userMsg);
            setMessages(prev => [...prev, {role: "assistant", content: reply}]);
        } catch {
            setMessages(prev => [...prev, {
                role: "assistant",
                content: "Erreur : impossible de contacter l'assistant. Vérifiez votre connexion."
            }]);
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="bg-white rounded-2xl shadow-xl flex flex-col h-96">
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
                {messages.length === 0 && (
                    <div className="text-center text-gray-500 h-full flex items-center justify-center">
                        <div>
                            <p className="text-lg">💬 Pose ta question à l'assistant QA</p>
                            <p className="text-sm mt-2">Ex: "Comment tester la fonctionnalité de connexion ?"</p>
                        </div>
                    </div>
                )}
                {messages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                        <div
                            className={`max-w-lg px-5 py-3 rounded-2xl ${m.role === "user" ? "bg-emerald-500 text-white" : "bg-gray-100 text-gray-800"}`}>
                            {m.content}
                        </div>
                    </div>
                ))}
            </div>
            <div className="p-4 border-t bg-gray-50">
                <div className="flex gap-3">
                    <input
                        value={message}
                        onChange={e => setMessage(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && !isSending && send()}
                        placeholder="Tapez votre message ici..."
                        className="flex-1 px-5 py-3 rounded-xl border focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                        disabled={isSending}
                    />
                    <button
                        onClick={send}
                        disabled={isSending || !message.trim()}
                        className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl transition"
                    >
                        {isSending ? "..." : "Envoyer"}
                    </button>
                </div>
            </div>
        </div>
    );
}

function FailedTestsView({tests, loading}: { tests: any[]; loading: boolean }) {
    if (loading) return <div className="text-center py-10">Chargement...</div>;
    if (tests.length === 0) return <div className="text-center py-20 text-emerald-600 text-3xl font-bold">✅ Tous les
        tests passent !</div>;

    return (
        <div className="space-y-6">
            <h2 className="text-2xl font-bold">Tests en échec ({tests.length})</h2>
            {tests.map(t => (
                <div key={t.id || t.test_case_id}
                     className="bg-white rounded-xl shadow-md p-6 border-l-4 border-red-500">
                    <code className="text-red-600 font-bold text-lg">{t.test_case_id || t.id}</code>
                    <p className="mt-2 text-gray-700">{t.notes || t.error_message || "Échec sans détail"}</p>
                    <p className="text-sm text-gray-500">
                        Dernière exécution
                        : {t.last_run_at ? new Date(t.last_run_at).toLocaleString() : "Non disponible"}
                    </p>
                </div>
            ))}
        </div>
    );
}

function BugsView({bugs, loading}: { bugs: any[]; loading: boolean }) {
    if (loading) return <div className="text-center py-10">Chargement...</div>;
    if (bugs.length === 0) return <div className="text-center py-20 text-gray-500 text-xl">Aucun bug ouvert</div>;

    return (
        <div className="space-y-6">
            <h2 className="text-2xl font-bold">Bugs ouverts ({bugs.length})</h2>
            {bugs.map(b => (
                <div key={b.id} className="bg-white rounded-xl shadow-md p-6">
                    <div className="flex justify-between items-start">
                        <div>
                            <code className="font-mono font-bold text-gray-700">{b.id}</code>
                            <h3 className="text-lg font-semibold mt-1">{b.title}</h3>
                            <p className="text-gray-600 mt-2">{b.description}</p>
                            <div className="flex gap-3 mt-3 text-sm">
                <span className={`px-3 py-1 rounded-full font-medium ${
                    b.severity === "high" ? "bg-red-100 text-red-700" :
                        b.severity === "medium" ? "bg-orange-100 text-orange-700" :
                            "bg-yellow-100 text-yellow-700"
                }`}>
                  {b.severity?.toUpperCase() || "NON DÉFINI"}
                </span>
                                <span className="text-gray-600">{b.status?.replace("_", " ") || "Non défini"}</span>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

function TestCasesView({cases, loading}: { cases: any[]; loading: boolean }) {
    if (loading) return <div className="text-center py-10">Chargement des cas de test...</div>;
    if (cases.length === 0) return <div className="text-center py-20 text-gray-500 text-xl">Aucun cas de test
        disponible</div>;

    return (
        <div className="space-y-6">
            <h2 className="text-2xl font-bold">Cas de test disponibles ({cases.length})</h2>
            {cases.map(tc => (
                <div key={tc.id} className="bg-white rounded-xl shadow-md p-6 hover:shadow-xl transition">
                    <div className="flex justify-between items-start">
                        <div className="flex-1">
                            <h3 className="text-xl font-bold">{tc.title}</h3>
                            <p className="text-sm text-gray-500 mt-1">ID: <code
                                className="bg-gray-100 px-2 py-1 rounded">{tc.id}</code></p>
                            <div className="mt-4">
                                <p className="font-medium text-gray-700">Étapes :</p>
                                <ol className="list-decimal list-inside text-gray-600 mt-2 space-y-1">
                                    {(tc.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
                                </ol>
                            </div>
                            <p className="mt-4 text-emerald-600 font-medium">Résultat attendu : {tc.expected}</p>
                        </div>
                        <button
                            onClick={async () => {
                                try {
                                    const res = await qaAgentService.generateCode({test_case_id: tc.id});
                                    navigator.clipboard.writeText(res.code);
                                    alert("Code copié dans le presse-papier !");
                                } catch (err) {
                                    alert("Erreur lors de la génération du code");
                                    console.error(err);
                                }
                            }}
                            className="ml-6 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg transition whitespace-nowrap"
                        >
                            Générer code
                        </button>
                    </div>
                    {(tc.tags || []).length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {tc.tags.map((tag: string) => (
                                <span key={tag}
                                      className="px-3 py-1 bg-indigo-100 text-indigo-700 text-xs rounded-full">
                  {tag}
                </span>
                            ))}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

function CodeGenView() {
    const [input, setInput] = useState("");
    const [code, setCode] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const generate = async () => {
        if (!input.trim()) return;
        setLoading(true);
        setCode("");
        setError(null);

        try {
            const res = await qaAgentService.generateCode({natural_language: input});
            setCode(res.code);
        } catch (err) {
            setError("Erreur lors de la génération du code. Vérifiez votre connexion.");
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-5xl mx-auto space-y-8">
            <h2 className="text-2xl font-bold">Générer un test automatisé</h2>
            <div className="bg-white rounded-2xl shadow-xl p-8">
        <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Ex: L'utilisateur doit pouvoir créer une tâche avec une description très longue..."
            className="w-full h-32 p-4 border rounded-xl focus:ring-2 focus:ring-emerald-500 resize-none"
            disabled={loading}
        />

                {error && (
                    <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-lg">
                        {error}
                    </div>
                )}

                <button
                    onClick={generate}
                    disabled={loading || !input.trim()}
                    className="mt-6 px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-lg transition"
                >
                    {loading ? "Génération en cours..." : "Générer avec Playwright"}
                </button>

                {code && (
                    <div className="mt-8">
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="font-bold text-gray-700">Code généré :</h3>
                            <button
                                onClick={() => {
                                    navigator.clipboard.writeText(code);
                                    alert("Code copié !");
                                }}
                                className="px-4 py-2 text-sm bg-gray-200 hover:bg-gray-300 rounded-lg"
                            >
                                📋 Copier
                            </button>
                        </div>
                        <pre className="p-6 bg-gray-900 text-gray-100 rounded-xl font-mono text-sm overflow-x-auto">
              {code}
            </pre>
                    </div>
                )}
            </div>
        </div>
    );
}