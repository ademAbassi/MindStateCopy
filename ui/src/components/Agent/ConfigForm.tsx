import { useState } from "react";
import { createAgent } from "../../api/agents";
import { AgentConfig } from "../../types";
import Header from "../Header";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import "../styles.css";

export default function ConfigForm({
    onCreated,
}: {
    onCreated: (agentId: string) => void;
}) {
    const navigate = useNavigate();

    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        clientId: "mindstate",
        workspaceId: ""
    });
    const { userId, isAuthenticated } = useKeycloakUser();

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setAgent({
            ...agent,
            userId: userId,
            clientId: agent.clientId || undefined,
            workspaceId: agent.workspaceId || undefined,
            [name]: name === "temperature" ? parseFloat(value) : value,
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...agent,
                clientId: agent.clientId || undefined,
                workspaceId: agent.workspaceId || undefined,
            };
            const res = await createAgent(payload);
            if (onCreated && res.id) onCreated(res.id);

            // Succès → toast + redirection
            toast.success("Agent créé avec succès !", {
                style: {
                    background: "linear-gradient(135deg, #667eea, #764ba2)",
                    color: "white",
                    fontWeight: "bold",
                    borderRadius: "12px",
                    padding: "16px",
                },
                duration: 2000,
            });

            setTimeout(() => {
                navigate("/agents");
            }, 600);

        } catch (err: any) {
            // Erreur → belle alerte rouge/orange
            toast.error(
                err?.response?.data?.message ||
                err?.message ||
                "La création de l'agent a échoué",
                {
                    style: {
                        background: "linear-gradient(135deg, #ff5f6d, #ffc371)",
                        color: "white",
                        fontWeight: "bold",
                        borderRadius: "12px",
                        padding: "16px",
                    },
                    duration: 5000,
                }
            );
        }
    };

    return (
        <div>
            <div className="min-h-screen flex items-center justify-center bg-[color:var(--gray-light)] px-4 py-10">
                <div className="bg-[color:var(--white)] shadow-xl rounded-3xl p-10 w-full max-w-lg">
                    <h2 className="text-3xl font-bold text-center mb-6
    bg-[linear-gradient(135deg,#FF8B66_0%,#FF6B9D_25%,#E73C7E_50%,#C471ED_75%,#A855F7_100%)]
    bg-clip-text text-transparent">
                        Configure your AI Agent
                    </h2>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* Agent Name */}
                        <input
                            name="name"
                            placeholder="Agent Name"
                            value={agent.name}
                            onChange={handleChange}
                            className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--orange)] placeholder-gray-500"
                            required
                        />

                        {/* Description */}
                        <input
                            name="description"
                            placeholder="Description"
                            value={agent.description}
                            onChange={handleChange}
                            className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--orange)] placeholder-gray-500"
                        />

                        {/* Base Prompt */}
                        <textarea
                            name="basePrompt"
                            placeholder="Base system prompt (agent personality)"
                            value={agent.basePrompt}
                            onChange={handleChange}
                            className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 h-28 shadow-sm text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--orange)] placeholder-gray-500"
                            required
                        />

                        {/* Client ID */}
                        <input
                            name="clientId"
                            placeholder="Client ID"
                            value={agent.clientId}
                            onChange={handleChange}
                            className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--orange)] placeholder-gray-500"
                            required
                        />

                        {/* Temperature Slider */}
                        <div className="space-y-2 mt-4">
                            <label className="block text-sm font-semibold text-[color:var(--black-soft)]">
                                Temperature:
                            </label>
                            <div className="flex items-center gap-4">
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.01"
                                    name="temperature"
                                    value={agent.temperature}
                                    onChange={handleChange}
                                    className="gradient-range"
                                />
                                <span className="text-sm font-medium text-[color:purple] w-10 text-right">
                                    {Number(agent.temperature).toFixed(2)}
                                </span>
                            </div>
                        </div>

                        {/* Submit Button */}
                        <div className="pt-4">
                            <button
                                type="submit"
                                className="w-full py-3 rounded-2xl font-semibold text-[color:var(--white)] bg-[color:pink] hover:scale-105 hover:shadow-md transition-transform duration-200"
                            >
                                Create Agent
                            </button>
                        </div>
                    </form>

                    <p className="text-center text-[color:var(--black-soft)] text-sm mt-6">
                        Already have an agent?{" "}
                        <span className="text-[color:var(--orange)] font-medium hover:underline cursor-pointer">
                            View Agents
                        </span>
                    </p>
                </div>
            </div>
        </div>
    );
}