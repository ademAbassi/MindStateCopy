import { useState, useEffect } from "react";

import { getAgents } from "../api/agents";

import AgentConfigForm from "../components/AgentConfigForm";
import ChatInterface from "../components/Conversation/ChatInterface";

export default function Dashboard() {
    const [agents, setAgents] = useState<any[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
    const [view, setView] = useState<"chat" | "agentForm">("chat");

    const refresh = async () => {
        const data = await getAgents();
        setAgents(data);
        if (!selectedAgent && data.length > 0) {
            setSelectedAgent(data[0].id);
        }
    };

    useEffect(() => {
        refresh();
    }, []);

    return (
        <div className="flex flex-col w-full min-h-screen bg-white">
            {view === "chat" ? (
                <ChatInterface
                    agentId={selectedAgent}
                    onAddAgentClick={() => setView("agentForm")}
                />
            ) : (
                <div className="space-y-6">
                    <AgentConfigForm
                        onCreated={(newAgentId) => {
                            refresh();
                            setSelectedAgent(newAgentId);
                            setView("chat");
                        }}
                    />

                    <div className="grid grid-cols-3 gap-4">
                        {agents.map((agent) => (
                            <div
                                key={agent.id}
                                onClick={() => {
                                    setSelectedAgent(agent.id);
                                    setView("chat");
                                }}
                                className={`p-3 border rounded-md cursor-pointer hover:bg-orange-50 ${
                                    selectedAgent === agent.id ? "border-orange-500" : "border-gray-300"
                                }`}
                            >
                                <h3 className="font-semibold text-gray-800">{agent.name}</h3>
                                <p className="text-sm text-gray-500">{agent.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
