import { useState, useEffect } from "react";
import { getAgents } from "../agents/api";
import AgentConfigForm from "../components/AgentConfigForm";
import ChatInterface from "../components/ChatInterface";

export default function Dashboard() {
  const [agents, setAgents] = useState<any[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  const refresh = async () => {
    const data = await getAgents();
    setAgents(data);
  };

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-3xl font-bold text-primary">AI Agents Dashboard</h1>

      {!selectedAgent ? (
        <>
          <AgentConfigForm
            onCreated={(newAgentId) => {
              console.log("Redirection vers ChatInterface pour l’agent :", newAgentId);
              refresh();
              setSelectedAgent(newAgentId);
            }}
          />

          <div className="grid grid-cols-3 gap-4">
            {agents.map((agent) => (
              <div
                key={agent.id}
                onClick={() => setSelectedAgent(agent.id)}
                className={`p-3 border rounded-md cursor-pointer hover:bg-blue-50 ${
                  selectedAgent === agent.id ? "border-blue-600" : ""
                }`}
              >
                <h3 className="font-semibold">{agent.name}</h3>
                <p className="text-sm text-gray-500">{agent.description}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <ChatInterface agentId={selectedAgent} />
      )}
    </div>
  );
}
