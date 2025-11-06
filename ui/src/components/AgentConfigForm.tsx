
import { useState } from "react";
import { createAgent } from "../agents/api";
import { AgentConfig } from "../types";
import curvedBg from "../assets/curved14.jpg";

export default function AgentConfigForm({ onCreated }: { onCreated: (agentId: string) => void }) {
  const [agent, setAgent] = useState<AgentConfig>({
    name: "",
    description: "",
    basePrompt: "",
    temperature: 0.7,
    clientId: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setAgent({
      ...agent,
      [name]: name === "temperature" ? parseFloat(value) : value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await createAgent(agent);
      if (onCreated && res.id) onCreated(res.id);
    } catch (err) {
      console.error("Erreur lors de la création de l'agent :", err);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-200 via-white to-blue-100"
      style={{
        backgroundImage: `url(${curvedBg})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="bg-white/80 backdrop-blur-xl shadow-2xl rounded-2xl p-8 w-full max-w-lg">
        <h2 className="text-3xl font-bold text-center text-gray-800 mb-6">
          Configure your AI Agent
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              name="name"
              placeholder="Agent Name"
              value={agent.name}
              onChange={handleChange}
              className="w-full border border-gray-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-400 shadow-inner bg-white/70"
              required
            />
          </div>

          <div>
            <input
              name="description"
              placeholder="Description"
              value={agent.description}
              onChange={handleChange}
              className="w-full border border-gray-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-400 shadow-inner bg-white/70"
            />
          </div>

          <div>
            <textarea
              name="basePrompt"
              placeholder="Base system prompt (agent personality)"
              value={agent.basePrompt}
              onChange={handleChange}
              className="w-full border border-gray-300 rounded-xl p-3 h-28 focus:outline-none focus:ring-2 focus:ring-blue-400 shadow-inner bg-white/70"
              required
            />
          </div>

          <div>
            <input
              name="clientId"
              placeholder="Client ID"
              value={agent.clientId}
              onChange={handleChange}
              className="w-full border border-gray-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-400 shadow-inner bg-white/70"
              required
            />
          </div>

          
          <div className="space-y-3 mt-4">
            <label className="block text-sm font-semibold text-gray-700">
              Temperature:
            </label>
            <div className="flex items-center gap-4">
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                name="temperature"
                value={agent.temperature}
                onChange={handleChange}
                className="w-full accent-blue-500 rounded-full appearance-none h-2 bg-gradient-to-r from-blue-200 to-blue-500 shadow-inner"
              />
              <span className="text-sm font-medium text-blue-700 w-10 text-right">
                {Number(agent.temperature).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300"
            >
              Create Agent
            </button>
          </div>
        </form>

        <p className="text-center text-gray-500 text-sm mt-6">
          Already have an agent?{" "}
          <span className="text-blue-600 font-medium hover:underline cursor-pointer">
            View Agents
          </span>
        </p>
      </div>
    </div>
  );
}
