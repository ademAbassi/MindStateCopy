import React, { useEffect, useState } from "react";
import "../styles.css"; // already contains .agents-section, .agent-card, etc.
import { getagents } from "../../api/agents";
import type { AgentConfig } from "../../types";
import Header from "../Header";

const agentsList: React.FC = () => {
  const [agents, setagents] = useState<AgentConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchagents();
  }, []);

  const fetchagents = async () => {
  setLoading(true);
  setError(null);
  try {
    const data = await getagents();

    // Normalize the response to always be an array
    const agentsArray = Array.isArray(data)
      ? data
      : Array.isArray(data.agents)
      ? data.agents
      : [];

    setagents(agentsArray);
  } catch (err: any) {
    setError(err.message || "Erreur lors du chargement des agents.");
  } finally {
    setLoading(false);
  }
};


  // Simple color generator based on name hash
  const getColorForAgent = (name: string): string => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 70%, 55%)`;
  };

  return (
    <div>
        <Header/>
    <div className="page-header">
    <h1 data-fr="agents Neural AI" data-en="Neural AI agents" data-ar="وكلاء الذكاء الاصطناعي العصبي">agents Neural AI</h1>
    <p data-fr="Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier"
       data-en="Specialized AI assistants designed to automate and optimize your business processes"
       data-ar="مساعدو ذكاء اصطناعي متخصصون مصممون لأتمتة وتحسين عمليات عملك">
       Des assistants IA spécialisés conçus pour automatiser et optimiser vos processus métier
    </p>
  </div>
    <section id="agents" className="agents-section">
      

      {loading && <p style={{ textAlign: "center" }}>Chargement...</p>}
      {error && <p style={{ color: "red", textAlign: "center" }}>❌ {error}</p>}

      <div className="agents-grid">
        {agents.map((agent) => (
          <div key={agent.id} className="agent-card">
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

export default agentsList;
