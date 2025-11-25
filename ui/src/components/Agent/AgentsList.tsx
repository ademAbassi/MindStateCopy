import React, { useEffect, useState } from "react";
import "../styles.css";
import { getAgents, updateAgent, deleteAgent } from "../../api/agents";
import type { AgentConfig } from "../../types";
import { useNavigate } from "react-router-dom";
import RecruiterIcon from "../Specialized/Recruiter/RecruiterIcon";
import Recruiter from "../Specialized/Recruiter/Recruiter";   // Gardé pour affichage direct
import { FiTrash2, FiEdit3 } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null);
    const navigate = useNavigate();

    useEffect(() => { fetchAgents(); }, []);

    const fetchAgents = async (): Promise<void> => {
        setLoading(true);
        setError(null);

        const recruiterAgent: AgentConfig = { basePrompt: "", temperature: 0, id: "static-recruiter", name: "Recruiter", description: "Analyse de CVs, extraction de compétences et matching avec des offres." };
        const financeAgent: AgentConfig = { basePrompt: "", temperature: 0, id: "static-finance", name: "Finance Bot", description: "Analyse de bilans, KPIs financiers, risques bancaires et rapports PDF." };
        const smartDocsAgent: AgentConfig = { basePrompt: "", temperature: 0, id: "static-smartdocs", name: "Smart Docs", description: "Génération de documents et signature électronique intelligente." };
        const govFlowAgent: AgentConfig = { basePrompt: "", temperature: 0, id: "static-govflow", name: "Gov Flow", description: "Automatisation administrative, classification et extraction de données." };

        const specializedAgents = [recruiterAgent, financeAgent, smartDocsAgent, govFlowAgent];

        try {
    const data = await getAgents();
    const agentsArray = Array.isArray(data)
        ? data
        : Array.isArray(data?.agents)
            ? data.agents
            : [];

    setAgents([
    ...specializedAgents,
    ...agentsArray.map((a: AgentConfig) => ({
        ...a,
        id: String(a.id),  // normalize dynamic agent ids
    })),
]);
} catch (err) {
    setAgents(specializedAgents);
    setError("Impossible de charger les agents dynamiques.");
} finally {
            setLoading(false);
        }
    };

    // ICÔNES CUSTOM
    const STATIC_AGENT_ICONS: Record<string, JSX.Element> = {
        Recruiter: <RecruiterIcon />,
        "Finance Bot": (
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
    };

    // Composants affichés en plein écran (seulement Recruiter pour l'instant)
    const STATIC_AGENT_COMPONENTS: Record<string, JSX.Element> = {
        Recruiter: <Recruiter />,
    };

    const getColorForAgent = (name: string): string => {
        let hash = 0;
        for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
        const hue = Math.abs(hash) % 360;
        return `hsl(${hue}, 70%, 55%)`;
    };

    // ROUTAGE PROPRE
    const handleAgentClick = (agentId: string | undefined, agentName: string): void => {
        if (agentName === "Finance Bot") {
            navigate("/finance");
        } 
        else if (agentName === "Smart Docs") {
            navigate("/smartdocs");        // Ta nouvelle route
        } 
        else if (agentName === "Gov Flow") {
            navigate("/govflow");          // Futur
        } 
        else if (STATIC_AGENT_COMPONENTS[agentName]) {
            setSelectedStaticAgent(agentName);  // Recruiter → affichage direct
        } 
        else {
            // Agents normaux
            navigate("/convers", { state: { agentId, userId: "mindstate", prompt: "" } });
        }
    };

    // Le reste inchangé (delete, edit, etc.)
    const handleDeleteAgent = async (agentId: string | undefined, agentName: string) => {
        if (!agentId || agentId.startsWith("static-")) return;
        if (!window.confirm(`Supprimer "${agentName}" ?`)) return;
        try {
            const numericId = Number(agentId);
            if (Number.isNaN(numericId)) return;
            await deleteAgent(numericId);
            setAgents(prev => prev.filter(a => a.id !== agentId));
        } catch (err) { alert("Erreur suppression"); }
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
        } catch (err) { alert("Erreur mise à jour"); }
    };

    // Affichage direct du composant static (ex: Recruiter)
    if (selectedStaticAgent) {
        return <div className="static-agent-container">{STATIC_AGENT_COMPONENTS[selectedStaticAgent]}</div>;
    }

    return (
        <div>
            {editingAgent && <EditAgentModal agent={editingAgent} onClose={() => setEditingAgent(null)} onSubmit={handleUpdateSubmit} />}

            <div className="page-header">
                <h1>Agents Neural AI</h1>
                <p>Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier</p>
            </div>

            <section id="agents" className="agents-section">
                {loading && <p style={{ textAlign: "center" }}>Chargement...</p>}
                {error && <p style={{ color: "red", textAlign: "center" }}>Erreur : {error}</p>}

                <div className="agents-grid">
                    {agents.map((agent) => {
                        const isStatic = agent.id?.startsWith("static-");

                        return (
                            <div key={agent.id || agent.name} className="agent-card">
                                <div className="agent-card-top">
                                    {STATIC_AGENT_ICONS[agent.name] ? (
                                        <div className="agent-custom-icon">{STATIC_AGENT_ICONS[agent.name]}</div>
                                    ) : (
                                        <div className="agent-icon" style={{ backgroundColor: getColorForAgent(agent.name), width: "16px", height: "16px", borderRadius: "50%" }}></div>
                                    )}

                                    {!isStatic && (
                                        <div className="agent-actions">
                                            <button onClick={() => handleEditAgent(agent)} title="Modifier"><FiEdit3 /></button>
                                            <button onClick={() => handleDeleteAgent(agent.id, agent.name)} title="Supprimer"><FiTrash2 /></button>
                                        </div>
                                    )}
                                </div>

                                <h3>{agent.name}</h3>
                                <p>{agent.description || "Aucune description disponible."}</p>

                                <span className="agent-status">
                                    <span className="status-dot" style={{ background: getColorForAgent(agent.name), animation: "pulse 2s infinite" }}></span>
                                    <span>Actif</span>
                                </span>

                                <button
                                    onClick={() => handleAgentClick(agent.id, agent.name)}
                                    style={{
                                        marginTop: "10px",
                                        background: "var(--gradient-primary)",
                                        color: "white",
                                        padding: "8px 14px",
                                        borderRadius: "8px",
                                        border: "none",
                                        cursor: "pointer",
                                    }}
                                >
                                    {agent.name === "Finance Bot" ? "Analyse financière" : "Ouvrir"}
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