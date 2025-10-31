import { useState } from "react";
import { createAgent } from "../agents/api";
import { AgentConfig } from "../types";

export default function AgentConfigForm({ onCreated }: { onCreated: () => void }) {
    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        clientId: "",
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setAgent({ ...agent, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await createAgent(agent);
        onCreated();
    };

    return (
        <form onSubmit={handleSubmit} className="bg-white shadow-md rounded-xl p-4 w-full max-w-lg mx-auto space-y-4">
            <h2 className="text-xl font-bold">Configure your AI Agent</h2>

            <input
                name="name"
                placeholder="Agent Name"
                value={agent.name}
                onChange={handleChange}
                className="border rounded-md w-full p-2"
                required
            />

            <input
                name="description"
                placeholder="Description"
                value={agent.description}
                onChange={handleChange}
                className="border rounded-md w-full p-2"
            />

            <textarea
                name="basePrompt"
                placeholder="Base system prompt (agent personality)"
                value={agent.basePrompt}
                onChange={handleChange}
                className="border rounded-md w-full p-2 h-28"
                required
            />

            <input
                name="clientId"
                placeholder="Client ID"
                value={agent.clientId}
                onChange={handleChange}
                className="border rounded-md w-full p-2"
                required
            />

            <label className="block">
                Temperature:
                <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    name="temperature"
                    value={agent.temperature}
                    onChange={handleChange}
                    className="w-full"
                />
            </label>

            <button className="bg-blue-600 text-white rounded-md px-4 py-2 w-full">
                Create Agent
            </button>
        </form>
    );
}
