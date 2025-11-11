import { useState, useEffect } from "react";

import { getAgents, selectAgent } from "../api/agents";

import AgentConfigForm from "../components/AgentConfigForm";
import ChatInterface from "../components/Conversation/ChatInterface";

export default function Dashboard() {
    const [agents, setAgents] = useState<any[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<number | null>(null);
    const [view, setView] = useState<"chat" | "agentForm">("chat");
    const USER_ID = "user_001";

    const refresh = async (autoSelect = false) => {
        const data = await getAgents();
        setAgents(data);
        if (autoSelect && data.length > 0) {
            const defaultAgentId = data[0].id;
            setSelectedAgent(defaultAgentId);
            await selectAgent(USER_ID, defaultAgentId.toString());
        }
    };

    const handleSelectAgent = async (agentId: number) => {
        setSelectedAgent(agentId);
        try {
            await selectAgent(USER_ID, agentId.toString());
        } catch (err) {
            console.error("Failed to select agent", err);
        }
    };

    useEffect(() => {
        refresh(true);
    }, []);

    return (
        <div className="flex flex-col w-full min-h-screen bg-white">
            {view === "chat" ? (
                <ChatInterface
                    agentId={selectedAgent}
                    userId={USER_ID}
                    onAddAgentClick={() => setView("agentForm")}
                />
            ) : (
                <div className="space-y-6">
                    <AgentConfigForm
                        onCreated={(newAgentId) => {
                            refresh();
                            handleSelectAgent(Number(newAgentId));
                            setView("chat");
                        }}
                    />

                    <div className="grid grid-cols-3 gap-4">
                        {agents.map((agent) => (
                            <div
                                key={agent.id}
                                onClick={() => {
                                    handleSelectAgent(agent.id);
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