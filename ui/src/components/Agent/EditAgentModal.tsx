import React, { useState, useEffect } from "react";
import { AgentConfig } from "../../types";
import { FiX } from "react-icons/fi";

interface Props {
    agent: AgentConfig | null;
    onClose: () => void;
    onSubmit: (updated: Partial<AgentConfig>) => void;
}

const EditAgentModal: React.FC<Props> = ({ agent, onClose, onSubmit }) => {
    const [form, setForm] = useState<Partial<AgentConfig>>({});

    useEffect(() => {
        if (agent) {
            setForm({
                name: agent.name,
                description: agent.description,
                basePrompt: agent.basePrompt,
                temperature: agent.temperature,
                clientId: agent.clientId,
                workspaceId: agent.workspaceId,
            });
        }
    }, [agent]);

    if (!agent) return null;

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(form);
    };

    return (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">

            {/* MODAL */}
            <div className="relative bg-white shadow-2xl rounded-2xl p-8 w-full max-w-xl animate-fadeIn">

                {/* CLOSE ICON */}
                <button
                    onClick={onClose}
                    className="
    absolute top-4 right-4
    flex items-center justify-center
    w-10 h-10
    rounded-full
    bg-red-500
    text-white
    hover:bg-red-600
    transition-transform duration-200
    hover:scale-105
    focus:outline-none focus:ring-2 focus:ring-red-400
  "
                >
                    <FiX size={20} />
                </button>


                {/* TITLE */}
                <h2 className="text-2xl font-bold text-center text-[color:var(--primary-purple)] mb-6">
                    Edit AI Agent
                </h2>

                <form onSubmit={handleSubmit} className="space-y-5">

                    {/* NAME */}
                    <input
                        name="name"
                        placeholder="Agent name"
                        value={form.name || ""}
                        onChange={handleChange}
                        className="w-full bg-[color:var(--gray-light)] rounded-xl p-3 shadow-sm
                        text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--primary-purple)]"
                        required
                    />

                    {/* DESCRIPTION */}
                    <input
                        name="description"
                        placeholder="Description"
                        value={form.description || ""}
                        onChange={handleChange}
                        className="w-full bg-[color:var(--gray-light)] rounded-xl p-3 shadow-sm
                        text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--primary-purple)]"
                    />

                    {/* BASE PROMPT */}
                    <textarea
                        name="basePrompt"
                        placeholder="Base system prompt (agent personality)"
                        value={form.basePrompt || ""}
                        onChange={handleChange}
                        className="w-full bg-[color:var(--gray-light)] rounded-xl p-3 h-28 shadow-sm
                        text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--primary-purple)]"
                    />

                    {/* CLIENT ID */}
                    <input
                        name="clientId"
                        placeholder="Client ID"
                        value={form.clientId || ""}
                        onChange={handleChange}
                        className="w-full bg-[color:var(--gray-light)] rounded-xl p-3 shadow-sm
                        text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--primary-purple)]"
                    />

                    {/* WORKSPACE ID */}
                    <input
                        name="workspaceId"
                        placeholder="Workspace ID"
                        value={form.workspaceId || ""}
                        onChange={handleChange}
                        className="w-full bg-[color:var(--gray-light)] rounded-xl p-3 shadow-sm
                        text-[color:var(--black-soft)] focus:ring-2 focus:ring-[color:var(--primary-purple)]"
                    />

                    {/* TEMPERATURE */}
                    <div className="mt-4">
                        <label className="block text-sm font-semibold text-gray-700">
                            Temperature
                        </label>

                        <div className="flex items-center gap-4">
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.01"
                                name="temperature"
                                value={form.temperature ?? 0.7}
                                onChange={handleChange}
                                className="w-full accent-[color:var(--primary-purple)]
                                bg-gradient-to-r from-[color:var(--gray-light)]
                                to-[color:var(--primary-purple)] h-2 rounded-full"
                            />
                            <span className="text-sm font-medium text-[color:var(--primary-purple)] w-10 text-right">
                                {Number(form.temperature || 0).toFixed(2)}
                            </span>
                        </div>
                    </div>

                    {/* SUBMIT BUTTON */}
                    <button
                        type="submit"
                        className="w-full py-3 rounded-xl font-semibold text-white
                        bg-[color:var(--primary-purple)] hover:scale-105 hover:shadow-lg
                        transition-transform"
                    >
                        Save Changes
                    </button>

                </form>
            </div>
        </div>
    );
};

export default EditAgentModal;
