import React, {useEffect, useState} from "react";
import "../styles.css";
import {getAgents} from "../../api/agents";
import type {AgentConfig} from "../../types";
import {useNavigate} from "react-router-dom";
import RecruiterIcon from "../Specialized/Recruiter/RecruiterIcon";
import Recruiter from "../Specialized/Recruiter/Recruiter";

const AgentsList: React.FC = () => {
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // NEW: state for static agent selection
    const [selectedStaticAgent, setSelectedStaticAgent] = useState<string | null>(null);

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

        try {
            const data = await getAgents();

            const agentsArray = Array.isArray(data)
                ? data
                : Array.isArray(data?.agents)
                    ? data.agents
                    : [];

            setAgents([recruiterAgent, ...agentsArray]);
        } catch (err) {
            setAgents([recruiterAgent]);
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
                userId: "client_001",
                prompt: "",
            },
        });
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
            <div className="page-header">
                <h1 data-fr="Agents Neural AI" data-en="Neural AI Agents" data-ar="وكلاء الذكاء الاصطناعي العصبي">
                    Agents Neural AI
                </h1>
                <p
                    data-fr="Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier"
                    data-en="Specialized AI assistants designed to automate and optimize your business processes"
                    data-ar="مساعدو ذكاء اصطناعي متخصصون مصممون لأتمتة وتحسين عمليات عملك"
                >
                    Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier
                </p>
            </div>

            <section id="agents" className="agents-section">
                {loading && <p style={{textAlign: "center"}}>Chargement...</p>}
                {error && <p style={{color: "red", textAlign: "center"}}>❌ {error}</p>}

                <div className="agents-grid">
                    {agents.map((agent) => (
                        <div key={agent.id} className="agent-card">
                            {/* ICON */}
                            {STATIC_AGENT_ICONS[agent.name] ? (
                                <div className="agent-custom-icon">{STATIC_AGENT_ICONS[agent.name]}</div>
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
                    ))}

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
