import React, { useEffect, useState } from "react";
import "../styles.css";
import { getAgents, updateAgent, deleteAgent } from "../../api/agents";
import type { AgentConfig } from "../../types";
import { useNavigate } from "react-router-dom";
import RecruiterIcon from "../Specialized/Recruiter/RecruiterIcon";
import Recruiter from "../Specialized/Recruiter/Recruiter";
import { FiTrash2, FiEdit3 } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        fetchAgents();
    }, []);

    const fetchAgents = async (): Promise<void> => {
        setLoading(true);
        setError(null);

        const recruiterAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-recruiter",
            name: "Recruiter",
            description: "Analyse de CVs, extraction de compétences et matching avec des offres."
        };

        // Finance Bot – même structure que les autres, juste un ID fixe
        const financeAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "static-finance",               // ID fixe pour le reconnaître
            name: "Finance Bot",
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
            name: "Gov Flow",
            description: "Automatisation administrative, classification et extraction de données."
        };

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

    // Icônes – Finance Bot ajouté, même taille que RecruiterIcon
    const STATIC_AGENT_ICONS: Record<string, JSX.Element> = {
        Recruiter: <RecruiterIcon />,
        "Finance Bot": (
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center shadow-lg">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
            </div>
        ),
    };

    const STATIC_AGENT_COMPONENTS: Record<string, JSX.Element> = {
        Recruiter: <Recruiter />,
    };

    const getColorForAgent = (name: string): string => {
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        const hue = Math.abs(hash) % 360;
        return `hsl(${hue}, 70%, 55%)`;
    };

    // Clic → Finance Bot redirige vers /finance
    const handleAgentClick = (agentId: string | undefined, agentName: string): void => {
        if (agentName === "Finance Bot") {
            navigate("/finance");
            return;
        }

        if (STATIC_AGENT_COMPONENTS[agentName]) {
            setSelectedStaticAgent(agentName);
            return;
        }

        navigate("/convers", {
            state: { agentId, userId: "mindstate", prompt: "" },
        });
    };

    const handleDeleteAgent = async (agentId: string | undefined, agentName: string) => {
        if (!agentId || agentId.startsWith("static-")) return;

        const confirmed = window.confirm(`Voulez-vous vraiment supprimer l'agent "${agentName}" ? Cette action est définitive.`);
        if (!confirmed) return;

        try {
            const numericId = Number(agentId);
            if (Number.isNaN(numericId)) return;
            await deleteAgent(numericId);
            setAgents(prev => prev.filter(a => a.id !== agentId));
        } catch (err) {
            alert("Erreur lors de la suppression de l'agent.");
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
            await fetchAgents();
            setEditingAgent(null);
        } catch (err) {
            alert("Erreur lors de la mise à jour de l'agent.");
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
                {loading && <p style={{ textAlign: "center" }}>Chargement...</p>}
                {error && <p style={{ color: "red", textAlign: "center" }}>Erreur : {error}</p>}

                <div className="agents-grid">
                    {agents.map((agent) => {
                        const isStatic = agent.id?.startsWith("static-");

                        return (
                            <div key={agent.id || agent.name} className="agent-card">
                                <div className="agent-card-top">
                                    {STATIC_AGENT_ICONS[agent.name] ? (
                                        <div className="agent-custom-icon">
                                            {STATIC_AGENT_ICONS[agent.name]}
                                        </div>
                                    ) : (
                                        <div
                                            className="agent-icon"
                                            style={{
                                                backgroundColor: getColorForAgent(agent.name),
                                                width: "16px",
                                                height: "16px",
                                                borderRadius: "50%",
                                            }}
                                        ></div>
                                    )}

                                    {!isStatic && (
                                        <div className="agent-actions">
                                            <button onClick={() => handleEditAgent(agent)} title="Modifier">
                                                <FiEdit3 />
                                            </button>
                                            <button onClick={() => handleDeleteAgent(agent.id, agent.name)} title="Supprimer">
                                                <FiTrash2 />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <h3>{agent.name}</h3>
                                <p>{agent.description || "Aucune description disponible."}</p>

                                <span className="agent-status">
                                    <span
                                        className="status-dot"
                                        style={{
                                            background: getColorForAgent(agent.name),
                                            animation: "pulse 2s infinite",
                                        }}
                                    ></span>
                                    <span>Actif</span>
                                </span>

                                {/* Bouton identique aux autres, juste un texte différent pour Finance */}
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