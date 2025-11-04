import {useState} from "react";
import {createAgent} from "../agents/api";
import {AgentConfig} from "../types";

export default function AgentConfigForm({ onCreated }: { onCreated: (agentId: string) => void }) {

// export default function AgentConfigForm({onCreated}: { onCreated: () => void })
// { 
    console.log(" AgentConfigForm monté !");
    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        clientId: "",
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setAgent({...agent, [e.target.name]: e.target.value});
    };

    // const handleSubmit = async (e: React.FormEvent) => {
    //     e.preventDefault();
    //     console.log("handleSubmit déclenché");
    //     try {
    //         const res = await createAgent(agent);
    //         console.log("Agent créé avec succès :", res);
    //     } catch (err) {
    //         console.error("Erreur lors de la création de l'agent :", err);
    //     }
    //     // };


    //     onCreated();
    // };
    const handleSubmit = async (e: React.FormEvent) => {
            e.preventDefault();
            console.log("handleSubmit déclenché");
            try {
                const res = await createAgent(agent);
                console.log("Agent créé avec succès :", res);

                
                // Redirige vers le Chat de cet agent
                if (onCreated && res.id) onCreated(res.id);
            } catch (err) {
                console.error("Erreur lors de la création de l'agent :", err);
            }
            };


    return (
        <form onSubmit={handleSubmit}
              className="card space-y-4 bg-white shadow-md rounded-xl p-4 w-full max-w-lg mx-auto space-y-4">
            <h2 className="text-2xl font-semibold text-primary">Configure your AI Agent</h2>

            <input
                name="name"
                placeholder="Agent Name"
                value={agent.name}
                onChange={handleChange}
                className="border rounded-md w-full p-3 rounded-xl bg-surface/60 border border-primary/20 text-text focus:border-primary/40 focus:ring-1 focus:ring-primary/40"
                required
            />

            <input
                name="description"
                placeholder="Description"
                value={agent.description}
                onChange={handleChange}
                className="border rounded-md w-full p-3 rounded-xl bg-surface/60 border border-primary/20 text-text focus:border-primary/40 focus:ring-1 focus:ring-primary/40"
            />

            <textarea
                name="basePrompt"
                placeholder="Base system prompt (agent personality)"
                value={agent.basePrompt}
                onChange={handleChange}
                className="border rounded-md h-28 w-full p-3 rounded-xl bg-surface/60 border border-primary/20 text-text focus:border-primary/40 focus:ring-1 focus:ring-primary/40"
                required
            />

            <input
                name="clientId"
                placeholder="Client ID"
                value={agent.clientId}
                onChange={handleChange}
                className="border rounded-md w-full p-3 rounded-xl bg-surface/60 border border-primary/20 text-text focus:border-primary/40 focus:ring-1 focus:ring-primary/40"
                required
            />


            <div className="card space-y-3">
                <label className="block">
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
                        className="w-full"
                    />
                    <span className="text-sm text-primary font-medium w-12 text-right">
                        {agent.temperature.toFixed(2)}
                    </span>
                </div>
            </div>

            
            <button type="submit" className="btn bg-blue-600 text-white rounded-md px-4 py-2 w-full">
            Create Agent
            </button>

        </form>
    );
}
