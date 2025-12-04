import React, { useEffect, useState } from "react";
import "../styles.css";
import { getAgents, updateAgent, deleteAgent, getAgentsByUser } from "../../api/agents";
import type { AgentConfig } from "../../types";
import { useNavigate } from "react-router-dom";
import Recruiter from "../Specialized/Recruiter/Recruiter";
import { FiTrash2, FiEdit3 } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";
import { useKeycloakUser } from "../../auth/KeycloakProvider";

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null);
    const navigate = useNavigate();
    const { userId, isAuthenticated } = useKeycloakUser();

    useEffect(() => {
        if (!userId || !isAuthenticated) return;
        fetchAgents();
    }, [userId, isAuthenticated]);

    const fetchAgents = async (): Promise<void> => {
        if (!userId) return;
        setLoading(true);
        setError(null);

        const legalAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-legal",
            name: "LegalAgent",
            description: "Analyse de contrats, conseils juridiques et assistance légale."
        };
        
        const recruiterAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-recruiter",
            name: "Recruiter",
            description: "Analyse de CVs, extraction de compétences et matching avec des offres."
        };
        const financeAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-finance",
            name: "FinanceBot",
            description: "Analyse de bilans, KPIs financiers, risques bancaires et rapports PDF."
        };
        const smartDocsAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-smartdocs",
            name: "Smart Docs",
            description: "Génération de documents et signature électronique intelligente."
        };
        const govFlowAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-govflow",
            name: "GovFlow",
            description: "Automatisation administrative, classification et extraction de données."
        };

        // NOUVEL AGENT QA TESTER
        const qaTesterAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-qatester",
            name: "QA Tester",
            description: "Génération automatique de tests unitaires (Jest), d’intégration (MockBean, Mockito), E2E (Selenium, Cypress) et rapports de couverture."
        };

        // 🆕 NEW: BankChat
        const bankChatAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-bankchat",
            name: "BankChat",
            description: "Assistant bancaire : analyse de relevés, scoring, simulations de crédit et support client."
        };

        const specializedAgents = [
            recruiterAgent,   // 1
            qaTesterAgent,    // 2
            bankChatAgent,    // 3
            smartDocsAgent,   // 4
            legalAgent,       // 5
            financeAgent,     // 6
            govFlowAgent      // 7  
        ];


        try {
            const data = await getAgentsByUser(userId);
            const agentsArray = Array.isArray(data)
                ? data
                : Array.isArray(data?.agents)
                    ? data.agents
                    : [];

            setAgents([
                ...specializedAgents,
                ...agentsArray.map((a: AgentConfig) => ({
                    ...a,
                    id: String(a.id),
                })),
            ]);
        } catch (err) {
            setAgents(specializedAgents);
            setError("Impossible de charger les agents dynamiques.");
        } finally {
            setLoading(false);
        }
    };

    // ICÔNES CUSTOM – AUCUNE COULEUR DES AUTRES AGENTS N'A ÉTÉ TOUCHÉE
    const STATIC_AGENT_ICONS: Record<string, JSX.Element> = {
        "LegalAgent": (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-800 flex items-center justify-center shadow-2xl relative overflow-hidden ring-4 ring-purple-400/60">
                <div className="absolute inset-0 bg-gradient-to-tr from-white/25 via-transparent to-transparent"></div>
                <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="drop-shadow-2xl">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <path d="M16 13H8"/>
                    <path d="M16 17H8"/>
                    <path d="M10 9H8"/>
                    <circle cx="18" cy="15" r="1"/>
                    <circle cx="18" cy="11" r="1"/>
                </svg>
            </div>
        ),
        Recruiter: (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center shadow-2xl relative overflow-hidden ring-4 ring-blue-400/60">
                <div className="absolute inset-0 bg-gradient-to-tr from-white/25 via-transparent to-transparent"></div>
                <div className="absolute top-0 left-0 w-20 h-20 bg-blue-400/30 rounded-full blur-2xl -translate-x-8 -translate-y-8"></div>

                <svg width="52" height="52" viewBox="0 0 100 100" fill="none" className="drop-shadow-2xl relative z-10">
                    <circle cx="50" cy="50" r="42" fill="white" opacity="0.08"/>
                    <circle cx="50" cy="50" r="38" stroke="white" strokeWidth="2" opacity="0.3"/>
                    <ellipse cx="50" cy="32" rx="14" ry="16" fill="white" opacity="0.15"/>
                    <path d="M 36 36 Q 50 26, 64 36" stroke="white" strokeWidth="3" fill="none"/>
                    <path d="M 36 48 L 36 80 Q 36 88 42 88 L 58 88 Q 64 88 64 80 L 64 48"
                          fill="none" stroke="white" strokeWidth="5" strokeLinecap="round"/>
                    <path d="M 28 62 L 38 72 L 48 62 L 44 58 L 38 64 L 32 58 Z" fill="#fbbf24" stroke="#f59e0b" strokeWidth="2"/>
                    <path d="M 52 62 L 62 72 L 72 62 L 68 58 L 62 64 L 56 58 Z" fill="#fbbf24" stroke="#f59e0b" strokeWidth="2"/>
                    <g transform="translate(68,18)">
                        <circle cx="0" cy="0" r="11" fill="#fbbf24"/>
                        <path d="M -4 -7 L -1 -1 L 4 -7 L 0 0 L -4 7 L 1 1 L 4 7 Z" fill="#1f2937"/>
                        <text x="0" y="4" fontSize="9" fill="white" fontWeight="bold" textAnchor="middle">1</text>
                    </g>
                    <path d="M 78 8 L 80 14 L 86 14 L 82 18 L 84 24 L 78 20 L 72 24 L 74 18 L 70 14 L 76 14 Z"
                          fill="#fbbf24" className="drop-shadow-lg"/>
                </svg>
                <div className="absolute top-1 right-1 w-6 h-6 bg-white/40 rounded-full blur-lg animate-pulse"></div>
            </div>
        ),
        "FinanceBot": (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 flex items-center justify-center shadow-2xl relative overflow-hidden ring-4 ring-yellow-300/50">
                <svg width="50" height="50" viewBox="0 0 100 100" className="drop-shadow-2xl">
                    <ellipse cx="52" cy="68" rx="36" ry="11" fill="#d97706" stroke="#f59e0b" strokeWidth="4"/>
                    <ellipse cx="48" cy="58" rx="36" ry="11" fill="#f59e0b" stroke="#fbbf24" strokeWidth="4"/>
                    <ellipse cx="50" cy="48" rx="36" ry="11" fill="#fbbf24" stroke="#fcd34d" strokeWidth="4"/>
                    <ellipse cx="48" cy="38" rx="36" ry="11" fill="#fcd34d" stroke="#fde68a" strokeWidth="4"/>
                    <ellipse cx="42" cy="34" rx="20" ry="7" fill="#ffffff" opacity="0.6"/>
                    <ellipse cx="40" cy="32" rx="12" ry="5" fill="#ffffff" opacity="0.85"/>
                    <circle cx="38" cy="30" r="5" fill="#ffffff"/>
                    <circle cx="44" cy="36" r="3" fill="#ffffff" opacity="0.7"/>
                </svg>
            </div>
        ),
        "Smart Docs": (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-orange-50 to-amber-100 flex items-center justify-center shadow-2xl ring-4 ring-amber-300/60">
                <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <line x1="12" y1="18" x2="12.01" y2="18"/>
                    <line x1="9" y1="14" x2="15" y2="14"/>
                    <line x1="9" y1="10" x2="15" y2="10"/>
                </svg>
            </div>
        ),
        "GovFlow": (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-700 flex items-center justify-center shadow-2xl relative overflow-hidden ring-4 ring-indigo-400/50">
                <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent"></div>
                <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="drop-shadow-2xl">
                    <path d="M3 3h18v18H3z"/>
                    <path d="M3 9h18"/>
                    <path d="M9 21V9"/>
                    <path d="M12 15h6"/>
                    <path d="M12 12h6"/>
                    <path d="M12 9h6"/>
                </svg>
            </div>
        ),
        // ICÔNE QA TESTER – THÈME TESTING PUR, SANS TOUCHER AUX AUTRES
        "QA Tester": (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-600 via-teal-700 to-cyan-800 flex items-center justify-center shadow-2xl relative overflow-hidden ring-4 ring-emerald-400/70">
                <div className="absolute inset-0 bg-gradient-to-tr from-white/40 via-transparent to-transparent opacity-60"></div>
                <div className="absolute inset-0 bg-emerald-400/20 blur-2xl"></div>

                <svg width="56" height="56" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-2xl relative z-10">
                    <circle cx="50" cy="50" r="40" stroke="white" strokeWidth="4" fill="none" opacity="0.3"/>
                    <circle cx="50" cy="50" r="34" fill="white" opacity="0.07"/>

                    {/* Code brackets */}
                    <path d="M 28 30 L 22 36 L 28 42" stroke="#34d399" strokeWidth="5" fill="none" strokeLinecap="round"/>
                    <path d="M 72 30 L 78 36 L 72 42" stroke="#34d399" strokeWidth="5" fill="none" strokeLinecap="round"/>
                    <path d="M 38 20 L 38 28" stroke="#34d399" strokeWidth="4" fill="none"/>
                    <path d="M 62 20 L 62 28" stroke="#34d399" strokeWidth="4" fill="none"/>
                    <path d="M 38 72 L 38 80" stroke="#34d399" strokeWidth="4" fill="none"/>
                    <path d="M 62 72 L 62 80" stroke="#34d399" strokeWidth="4" fill="none"/>

                    {/* Terminal */}
                    <rect x="25" y="48" width="50" height="28" rx="4" fill="#1f2937" opacity="0.9"/>
                    <rect x="28" y="51" width="44" height="22" rx="2" fill="#111827"/>
                    <rect x="32" y="56" width="20" height="2" rx="1" fill="#6ee7b7"/>
                    <rect x="32" y="61" width="34" height="2" rx="1" fill="#6ee7b7"/>
                    <rect x="32" y="66" width="28" height="2" rx="1" fill="#6ee7b7"/>

                    {/* Grand check */}
                    <g transform="translate(65,22)">
                        <circle cx="0" cy="0" r="16" fill="#10b981"/>
                        <path d="M -7 -3 L -2 4 L 10 -8" stroke="white" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
                    </g>

                    {/* Play button */}
                    <path d="M 28 22 L 44 30 L 28 38 Z" fill="#fbbf24" stroke="#f59e0b" strokeWidth="3"/>

                    {/* Warning */}
                    <g transform="translate(75,68)">
                        <path d="M 0 -8 L -6 4 L 6 4 Z" fill="#fb923c"/>
                        <text x="0" y="3" fontSize="10" fill="white" fontWeight="bold" textAnchor="middle">!</text>
                    </g>
                </svg>

                <div className="absolute inset-0 rounded-xl ring-4 ring-emerald-400/50 animate-ping"></div>
            </div>
        ),
        // 🆕 NEW: BankChat icon
    BankChat: (
        <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-sky-500 via-blue-600 to-slate-900 flex items-center justify-center shadow-2xl relative overflow-hidden ring-4 ring-sky-300/60">
            {/* light overlay */}
            <div className="absolute inset-0 bg-gradient-to-tr from-white/25 via-transparent to-transparent opacity-80"></div>
            <div className="absolute -top-6 -right-6 w-16 h-16 bg-sky-300/40 rounded-full blur-2xl" />

            <svg
                width="52"
                height="52"
                viewBox="0 0 100 100"
                className="drop-shadow-2xl relative z-10"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
            >
                {/* outer circle */}
                <circle cx="50" cy="50" r="40" fill="rgba(15,23,42,0.85)" stroke="#e5f2ff" strokeWidth="3" />

                {/* bank building */}
                <path
                    d="M22 42 L50 26 L78 42 Z"
                    fill="#e5f2ff"
                    stroke="#bfdbfe"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <rect
                    x="26"
                    y="42"
                    width="48"
                    height="26"
                    rx="3"
                    fill="#0f172a"
                    stroke="#60a5fa"
                    strokeWidth="2.5"
                />

                {/* pillars */}
                <rect x="30" y="46" width="4" height="16" rx="1.5" fill="#bae6fd" />
                <rect x="40" y="46" width="4" height="16" rx="1.5" fill="#bae6fd" />
                <rect x="50" y="46" width="4" height="16" rx="1.5" fill="#bae6fd" />
                <rect x="60" y="46" width="4" height="16" rx="1.5" fill="#bae6fd" />

                {/* growth chart */}
                <polyline
                    points="30,64 40,58 50,60 60,52 70,54"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <circle cx="70" cy="54" r="3" fill="#22c55e" />

                {/* coin with currency */}
                <g transform="translate(70,30)">
                    <circle cx="0" cy="0" r="10" fill="#facc15" stroke="#f59e0b" strokeWidth="2" />
                    <text
                        x="0"
                        y="4"
                        fontSize="10"
                        textAnchor="middle"
                        fill="#1f2937"
                        fontWeight="bold"
                    >
                        €
                    </text>
                </g>
            </svg>

            {/* glow ping */}
            <div className="absolute inset-0 rounded-xl ring-4 ring-sky-300/60 opacity-60 animate-pulse"></div>
        </div>
    ),
    };

    const STATIC_AGENT_COMPONENTS: Record<string, JSX.Element> = {
        Recruiter: <Recruiter />,
    };

    const getColorForAgent = (name: string): string => {
        let hash = 0;
        for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
        const hue = Math.abs(hash) % 360;
        return `hsl(${hue}, 70%, 55%)`;
    };

    const handleAgentClick = (
        agentId: string | undefined,
        agentName: string,
        workspaceId?: string
    ): void => {
        if (agentName === "LegalAgent") {
            navigate("/legal");
        } else if (agentName === "Recruiter") {
            navigate("/recruiter");
        } else if (agentName === "FinanceBot") {
            navigate("/finance");
        } else if (agentName === "Smart Docs") {
            navigate("/smartdocs");
        } else if (agentName === "GovFlow") {
            navigate("/govflow");
        } else if (agentName === "QA Tester") {
            navigate("/qatester");
        } else if (agentName === "BankChat") {
        navigate("/bank-agent"); // 🆕 route BankChat
        } 
        else if (STATIC_AGENT_COMPONENTS[agentName]) {
            setSelectedStaticAgent(agentName);
        } else {
            navigate("/convers", {
                state: { agentId, workspaceId, prompt: "" },
            });
        }
    };

    const handleDeleteAgent = async (agentId: string | undefined, agentName: string) => {
        if (!agentId || agentId.startsWith("static-")) return;
        if (!window.confirm(`Supprimer "${agentName}" ?`)) return;
        try {
            const numericId = Number(agentId);
            if (Number.isNaN(numericId)) return;
            await deleteAgent(numericId);
            setAgents(prev => prev.filter(a => a.id !== agentId));
        } catch (err) {
            alert("Erreur suppression");
        }
    };

    const handleEditAgent = (agent: AgentConfig) => {
        if (agent.id?.startsWith("static-")) return;
        setEditingAgent(agent);
    };

    const handleUpdateSubmit = async (updatedData: Partial<AgentConfig>) => {
        if (!editingAgent) return;
        const numericId = Number(editingAgent.id);
        const payload = {
            name: updatedData.name,
            description: updatedData.description,
            base_prompt: updatedData.basePrompt,
            temperature: updatedData.temperature,
            client_id: updatedData.clientId,
            workspace_id: updatedData.workspaceId,
        };
        try {
            const updated = await updateAgent(numericId, payload);
            setAgents(prev => prev.map(a => (a.id === editingAgent.id ? { ...a, ...updated } : a)));
            setEditingAgent(null);
        } catch (err) {
            alert("Erreur mise à jour");
        }
    };

    if (selectedStaticAgent) {
        return <div className="static-agent-container">{STATIC_AGENT_COMPONENTS[selectedStaticAgent]}</div>;
    }

    return (
        <div>
            {editingAgent && (
                <EditAgentModal
                    agent={editingAgent}
                    onClose={() => setEditingAgent(null)}
                    onSubmit={handleUpdateSubmit}
                />
            )}

            <div className="page-header">
                <h1>Agents Neural AI</h1>
                <p>Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier</p>
            </div>

            <section id="agents" className="agents-section">
                {loading && <p className="text-center">Chargement...</p>}
                {error && <p className="text-red-500 text-center">Erreur : {error}</p>}

                <div className="agents-grid">
                    {agents.map((agent) => {
                        const idString = String(agent.id || "");
                        const isStatic = idString.startsWith("static-");

                        return (
                            <div
                                key={agent.id || agent.name}
                                className="agent-card group relative overflow-hidden rounded-2xl bg-white/80 backdrop-blur-sm shadow-lg hover:shadow-2xl hover:scale-105 transition-all duration-300"
                            >
                                <div className="agent-card-top">
                                    {STATIC_AGENT_ICONS[agent.name] ? (
                                        <div className="agent-custom-icon transition-transform group-hover:scale-110">
                                            {STATIC_AGENT_ICONS[agent.name]}
                                        </div>
                                    ) : (
                                        <div
                                            className="agent-icon w-12 h-12 rounded-full"
                                            style={{ backgroundColor: getColorForAgent(agent.name) }}
                                        ></div>
                                    )}

                                    {!isStatic && (
                                        <div className="agent-actions opacity-0 group-hover:opacity-100 transition-all duration-300 flex gap-3 bg-blue-50/80 backdrop-blur-sm p-3 rounded-xl border border-blue-200/50 shadow-sm absolute top-4 right-4 z-10">
                                            <button onClick={() => handleEditAgent(agent)} title="Modifier" className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 hover:rotate-3 active:scale-95 active:rotate-0">
                                                <FiEdit3 size={16} className="drop-shadow-sm" />
                                            </button>
                                            <button onClick={() => handleDeleteAgent(agent.id, agent.name)} title="Supprimer" className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 hover:-rotate-3 active:scale-95 active:rotate-0">
                                                <FiTrash2 size={16} className="drop-shadow-sm" />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <h3 className="text-xl font-bold text-gray-800">{agent.name}</h3>
                                <p className="text-sm text-gray-600 mt-1">{agent.description || "Aucune description disponible."}</p>

                                <span className="agent-status inline-flex items-center gap-2 mt-3 text-sm">
                                    <span className="status-dot inline-block w-3 h-3 rounded-full animate-pulse" style={{ backgroundColor: getColorForAgent(agent.name) }}></span>
                                    <span className="text-green-600 font-medium">Actif</span>
                                </span>

                                <button
                                    onClick={() => handleAgentClick(agent.id, agent.name, agent.workspaceId)}
                                    className="mt-4 w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white font-semibold rounded-lg shadow-md hover:shadow-xl transition-all duration-300"
                                >
                                    {agent.name === "LegalAgent" ? "Analyser un contrat" :
                                     agent.name === "Recruiter" ? "Lancer le recrutement" :
                                     agent.name === "FinanceBot" ? "Analyse financière" :
                                     agent.name === "Smart Docs" ? "Créer un document" :
                                     agent.name === "GovFlow" ? "Démarrer Gov Flow" :
                                     agent.name === "QA Tester" ? "Générer des tests" :
                                     agent.name === "BankChat" ? "Assistant bancaire" :
                                     "Ouvrir l'agent"}
                                </button>
                            </div>
                        );
                    })}
                </div>
            </section>
        </div>
    );
};

export default AgentsList;