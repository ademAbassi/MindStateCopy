import {useState, useEffect} from "react";
import {getAgents} from "../agents/api";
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
            <div>
                <h1>AI Agents Dashboard</h1>
{/*                <p className="dashboard-text mt-2">
                    Configure and monitor adaptive agents across environments.
                </p>*/}
            </div>

            <AgentConfigForm onCreated={refresh}/>

            <div className="grid grid-cols-3 gap-4">
                {agents.map((agent) => (
                    <div
                        key={agent.id}
                        className={`p-3 border rounded-md cursor-pointer hover:bg-blue-50 ${selectedAgent === agent.id ? "border-blue-600" : ""}`}
                        onClick={() => setSelectedAgent(agent.id)}
                    >
                        <h3 className="font-semibold">{agent.name}</h3>
                        <p className="text-sm text-gray-500">{agent.description}</p>
                    </div>
                ))}
            </div>

            {selectedAgent && <ChatInterface agentId={selectedAgent}/>}
        </div>
    );
}
