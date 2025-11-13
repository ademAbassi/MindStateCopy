import React, { useEffect, useState } from "react";
import "../styles.css";
import { getAgents } from "../../api/agents";
import type { AgentConfig } from "../../types";
import Header from "../Header";
import { useNavigate } from "react-router-dom";
import RecruiterIcon from "./RecruiterIcon";

const AgentsList: React.FC = () => {
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);


  const navigate = useNavigate();

  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
  setLoading(true);
  setError(null);

  // Always define the static Recruiter agent
  const recruiterAgent: AgentConfig = {
    id: "static-recruiter",
    name: "Recruiter",
    description:
      "The Recruiter agent is designed to simplify your job search. It analyzes your CV in detail, identifies your strengths and skills, and matches them with relevant job opportunities tailored to your profile. By leveraging intelligent filtering and contextual analysis, it ensures that you don’t waste time on irrelevant offers. Instead, you receive curated recommendations that align with your career goals and experience. This agent acts as your personal career assistant, helping you navigate the job market efficiently and strategically.",
  };

  try {
    const data = await getAgents();

    const agentsArray = Array.isArray(data)
      ? data
      : Array.isArray(data?.agents)
      ? data.agents
      : [];

    // 👉 ALWAYS include static agent FIRST
    setAgents([recruiterAgent, ...agentsArray]);
  } catch (err: any) {
    // Backend failed → but static recruiter still shows
    setAgents([recruiterAgent]);

    setError("Impossible de charger les agents dynamiques.");
  } finally {
    setLoading(false);
  }
};

const STATIC_AGENT_ICONS: Record<string, JSX.Element> = {
  Recruiter: <RecruiterIcon />,  // example future agent
  // Add more static agents here
};

  const getColorForAgent = (name: string): string => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 70%, 55%)`;
  };

  const handleChat = (agentId: string | number) => {
    navigate("/convers", {
      state: {
        agentId,
        prompt: "", // start empty
        userId: "client_001", // or get from your auth
      },
    });
  };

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
        {loading && <p style={{ textAlign: "center" }}>Chargement...</p>}
        {error && <p style={{ color: "red", textAlign: "center" }}>❌ {error}</p>}

        <div className="agents-grid">
          {agents.map((agent) => (
            <div key={agent.id} className="agent-card">
              {STATIC_AGENT_ICONS[agent.name] ? (
  <div className="agent-custom-icon">
    {STATIC_AGENT_ICONS[agent.name]}
  </div>
) : (
  // Default circle icon for backend agents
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

              {/* 🟧 ADD CHAT BUTTON */}
              <button
                onClick={() => handleChat(agent.id)}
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
                Chat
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
