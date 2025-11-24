import React, {useEffect, useState} from "react";
import "../styles.css";
import {getAgents ,updateAgent, deleteAgent} from "../../api/agents";
import type {AgentConfig} from "../../types";
import {useNavigate} from "react-router-dom";
import RecruiterIcon from "../Specialized/Recruiter/RecruiterIcon";
import Recruiter from "../Specialized/Recruiter/Recruiter";
import { FiTrash2, FiEdit3 } from "react-icons/fi";
import EditAgentModal from "./EditAgentModal";

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // NEW: state for static agent selection
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);
    const [editingAgent, setEditingAgent] = useState<AgentConfig | null>(null)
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
            description:
                "The Recruiter AI helps analyze CVs, extract key skills, and match job opportunities."
        };

        const financeAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "",
            name: "Finance Bot",
            description:
                "The Finance Bot helps you analyse banking risk and compliance."
        };

        const smartDocsAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "",
            name: "Smart Docs",
            description:
                "Smart Docs helps you generate documents and create electronic signatures."
        };

        const govFlowAgent: AgentConfig = {
            basePrompt: "",
            temperature: 0,
            id: "",
            name: "Gov Flow",
            description:
                "Gov Flow helps you automate workflow, classification and extractions."
        };

        const specializedAgents = [recruiterAgent, financeAgent, smartDocsAgent, govFlowAgent];

        try {
            const data = await getAgents();

            const agentsArray = Array.isArray(data)
                ? data
                : Array.isArray(data?.agents)
                    ? data.agents
                    : [];

            setAgents([...specializedAgents, ...agentsArray]);
        } catch (err) {
            setAgents(specializedAgents);
            setError("Impossible de charger les agents dynamiques.");
        } finally {
            setLoading(false);
        }
    };

    // Icons for static agents
    const STATIC_AGENT_ICONS: Record<string, JSX.Element> = {
        Recruiter: <RecruiterIcon/>,
    };

    // Components for static agents
    const STATIC_AGENT_COMPONENTS: Record<string, JSX.Element> = {
        Recruiter: <Recruiter/>,
    };

    const getColorForAgent = (name: string): string => {
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        const hue = Math.abs(hash) % 360;
        return `hsl(${hue}, 70%, 55%)`;
    };

    // NEW — Handles static vs dynamic agent clicks
    const handleAgentClick = (agentId: string | undefined, agentName: string): void => {
        // Static agent → show internal component
        if (STATIC_AGENT_COMPONENTS[agentName]) {
            setSelectedStaticAgent(agentName);
            return;
        }

        // Dynamic agent → redirect to chat
        navigate("/convers", {
            state: {
                agentId,
                userId: "mindstate",
                prompt: "",
            },
        });
    };

    //update delete
    // 🆕 Handle delete (only dynamic agents)
    const handleDeleteAgent = async (agentId: string | undefined, agentName: string) => {
        if (!agentId || agentId === "static-recruiter") return;

        const confirmed = window.confirm(
            `Voulez-vous vraiment supprimer l'agent "${agentName}" ? Cette action est définitive.`
        );
        if (!confirmed) return;

        try {
            const numericId = Number(agentId);
            if (Number.isNaN(numericId)) {
                console.error("Invalid agent id (not numeric):", agentId);
                return;
            }

            await deleteAgent(numericId);

            // Update local state
            setAgents((prev) => prev.filter((a) => a.id !== agentId));
        } catch (err) {
            console.error(err);
            alert("Erreur lors de la suppression de l'agent.");
        }
    };

    const handleEditAgent = (agent: AgentConfig) => {
        if (agent.id === "static-recruiter") return;
        setEditingAgent(agent);
    };

    const handleUpdateSubmit = async (updatedData: Partial<AgentConfig>) => {
        if (!editingAgent) return;

        const numericId = Number(editingAgent.id);

        // Convert camelCase → snake_case
        const payload = {
            name: updatedData.name,
            description: updatedData.description,
            base_prompt: updatedData.basePrompt,     // FIX
            temperature: updatedData.temperature,     // OK
            client_id: updatedData.clientId,          // FIX
            workspace_id: updatedData.workspaceId,    // FIX
        };

        try {
            const updated = await updateAgent(numericId, payload);

            setAgents((prev) =>
                prev.map((a) =>
                    a.id === editingAgent.id ? { ...a, ...updated } : a
                )
            );
            await fetchAgents();
            setEditingAgent(null);
        } catch (err) {
            alert("Erreur lors de la mise à jour de l'agent.");
        }
    };


    // If static agent is selected → show static view instead of list
    if (selectedStaticAgent) {
        return (
            <div className="static-agent-container">
                {STATIC_AGENT_COMPONENTS[selectedStaticAgent]}
            </div>
        );
    }

    // DEFAULT VIEW → Agents list
    return (
        <div>
            {/* EDIT MODAL */}
            {editingAgent && (
                <EditAgentModal
                    agent={editingAgent}
                    onClose={() => setEditingAgent(null)}
                    onSubmit={handleUpdateSubmit}
                />
            )}
            <div className="page-header">
                <h1
                    data-fr="Agents Neural AI"
                    data-en="Neural AI Agents"
                    data-ar="وكلاء الذكاء الاصطناعي العصبي"
                >
                    Agents Neural AI
                </h1>
                <p
                    data-fr="Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier"
                    data-en="Specialized AI assistants designed to automate and optimize your business processes"
                    data-ar="مساعدو ذكاء اصطناعي متخصصون مصممون لأتمتة وتحسين عمليات عملك"
                >
                    Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus
                    métier
                </p>
            </div>

            <section id="agents" className="agents-section">
                {loading && <p style={{ textAlign: "center" }}>Chargement...</p>}
                {error && (
                    <p style={{ color: "red", textAlign: "center" }}>❌ {error}</p>
                )}

                <div className="agents-grid">
                    {agents.map((agent) => {
                        const isStatic = agent.id === "static-recruiter";

                        return (
                            <div key={agent.id} className="agent-card">
                                {/* TOP ROW: icon + actions */}
                                <div className="agent-card-top">
                                    {/* ICON */}
                                    {STATIC_AGENT_ICONS[agent.name] ? (
                                        <div className="agent-custom-icon">
                                            {STATIC_AGENT_ICONS[agent.name]}
                                        </div>
                                    ) : (
                                        <div
                                            className="agent-icon"
                                            style={{
                                                backgroundColor: getColorForAgent(agent.name),
                                                color: "#fff",
                                                fontSize: "18px",
                                                width: "16px",
                                                height: "16px",
                                                borderRadius: "50%",
                                            }}
                                        ></div>
                                    )}

                                    {/* 🆕 ACTIONS (only dynamic agents) */}
                                    {!isStatic && (
                                        <div className="agent-actions">
                                            <button
                                                className="icon-button icon-button-edit"
                                                onClick={() => handleEditAgent(agent)}
                                                title="Modifier l'agent"
                                            >
                                                <FiEdit3 />
                                            </button>
                                            <button
                                                className="icon-button icon-button-delete"
                                                onClick={() =>
                                                    handleDeleteAgent(agent.id, agent.name)
                                                }
                                                title="Supprimer l'agent"
                                            >
                                                <FiTrash2 />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <h3>{agent.name}</h3>
                                <p>{agent.description || "Aucune description disponible."}</p>

                                {/* Status */}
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

                                {/* Button */}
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
                                    Ouvrir
                                </button>
                            </div>
                        );
                    })}

                    {!loading && agents.length === 0 && !error && (
                        <p
                            style={{
                                gridColumn: "1 / -1",
                                textAlign: "center",
                                color: "var(--text-secondary)",
                                padding: "40px 0",
                            }}
                        >
                            Aucun agent trouvé pour le moment.
                        </p>
                    )}
                </div>
            </section>
        </div>
    );
};

export default AgentsList;
