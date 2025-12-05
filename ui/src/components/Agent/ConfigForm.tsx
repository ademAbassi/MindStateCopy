import { useState,useEffect  } from "react";
import { createAgent } from "../../api/agents";
import { AgentConfig } from "../../types";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { listWorkspaces } from "../../api/workspaces";
export interface Workspace {
    id: string;
    name: string;
    description?: string;
    user_id: string;
}

export default function ConfigForm({
    onCreated,
}: {
    onCreated: (agentId: string) => void;
}) {
    const navigate = useNavigate();
    const { userId } = useKeycloakUser();

    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        clientId: "mindstate",
        workspaceId: ""
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);

    // 🔥 Load workspaces for this user
    useEffect(() => {
        if (!userId) return;

        (async () => {
            try {
                const data = await listWorkspaces(userId);
                const wsList = data.workspaces || [];
                setWorkspaces(wsList);

                // Optionally preselect first workspace if none chosen yet
                if (wsList.length > 0 && !agent.workspaceId) {
                    setAgent(prev => ({
                        ...prev,
                        workspaceId: wsList[0].id,
                    }));
                }
            } catch (error: any) {
                toast.error(error.message || "Failed to load workspaces");
            } finally {
                setIsLoadingWorkspaces(false);
            }
        })();
    }, [userId])
        const handleChange = (
        e: React.ChangeEvent<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >
    ) => {
        const { name, value } = e.target;
        setAgent(prev => ({
            ...prev,
            [name]: name === "temperature" ? parseFloat(value) : value,
        }));
    };


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        
        try {
            const payload = { ...agent, userId };
            const res = await createAgent(payload);
            if (onCreated && res.id) onCreated(res.id);

            toast.success("Agent créé avec succès !");
            setTimeout(() => {
                navigate("/agents");
            }, 600);

        } catch (err: any) {
            toast.error(
                err?.response?.data?.message ||
                err?.message ||
                "La création de l'agent a échoué"
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
    className="
      w-full
      min-h-[calc(100vh-var(--header-height)-var(--footer-height))]
      flex
      items-center
      justify-center
      p-4
      bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50
      relative
      overflow-hidden
    "
  >
            {/* Background Elements */}
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute -top-20 -left-20 w-72 h-72 bg-blue-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-pulse"></div>
                <div className="absolute -bottom-20 -right-20 w-72 h-72 bg-purple-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-pulse delay-1000"></div>
            </div>

            <div className="container relative z-10 w-full max-w-md">
                <div className="heading">Create AI Agent</div>
                
                <form className="form" onSubmit={handleSubmit}>
                    <input 
                        required 
                        className="input" 
                        type="text" 
                        name="name" 
                        value={agent.name}
                        onChange={handleChange}
                        placeholder="Agent Name"
                    />
                    <input 
                        className="input" 
                        type="text" 
                        name="description" 
                        value={agent.description}
                        onChange={handleChange}
                        placeholder="Description"
                    />
                    <textarea 
                        required 
                        className="input" 
                        name="basePrompt" 
                        value={agent.basePrompt}
                        onChange={handleChange}
                        placeholder="Base system prompt"
                        rows={2}
                    />
                    <select
                        required
                        name="workspaceId"
                        className="input"
                        value={agent.workspaceId}
                        onChange={handleChange}
                        disabled={isLoadingWorkspaces || workspaces.length === 0}
                    >
                        {isLoadingWorkspaces && (
                            <option value="">
                                Loading workspaces...
                            </option>
                        )}

                        {!isLoadingWorkspaces && workspaces.length === 0 && (
                            <option value="">
                                No workspace available
                            </option>
                        )}

                        {!isLoadingWorkspaces &&
                            workspaces.length > 0 &&
                            workspaces.map(ws => (
                                <option key={ws.id} value={ws.id}>
                                    {/* 👇 Here you PRINT NAME, not ID */}
                                    {ws.name}
                                </option>
                            ))}
                    </select>
                    
                    <div className="slider-container">
                        <div className="slider-label">
                            <span>Temperature: {agent.temperature.toFixed(2)}</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            name="temperature"
                            value={agent.temperature}
                            onChange={handleChange}
                            className="slider"
                        />
                    </div>

                    <div className="buttons">
                        <button 
                            className="cancel-button" 
                            type="button"
                            onClick={() => navigate("/agents")}
                        >
                            Cancel
                        </button>
                        <button 
                            className="create-button" 
                            type="submit"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? "Creating..." : "Create Agent"}
                        </button>
                    </div>

                    <p className="footer-text">
                        Already have an agent?{" "}
                        <span 
                            className="footer-link"
                            onClick={() => navigate("/agents")}
                        >
                            View Agents
                        </span>
                    </p>
                </form>

                <style>{`
                    .container {
                        width: 100%;
                        max-width: 400px;
                        background: #F8F9FD;
                        background: linear-gradient(0deg, rgb(255, 255, 255) 0%, rgb(244, 247, 251) 100%);
                        border-radius: 16px;
                        padding: 25px;
                        border: 5px solid rgb(255, 255, 255);
                        box-shadow: 
                            rgba(133, 189, 215, 0.8784313725) 0px 20px 20px -15px,
                            rgba(0, 0, 0, 0.1) 0px 0px 30px -5px;
                        display: flex;
                        flex-direction: column;
                    }

                    .heading {
                        text-align: center;
                        font-weight: 900;
                        font-size: 22px;
                        background: linear-gradient(135deg, #FF8B66 0%, #FF6B9D 25%, #E73C7E 50%, #C471ED 75%, #A855F7 100%);
                        background-clip: text;
                        -webkit-background-clip: text;
                        -webkit-text-fill-color: transparent;
                        margin-bottom: 15px;
                    }

                    .form {
                        display: flex;
                        flex-direction: column;
                        gap: 12px;
                    }

                    .input {
                        width: 100%;
                        background: white;
                        border: none;
                        padding: 12px 15px;
                        border-radius: 10px;
                        box-shadow: #cff0ff 0px 4px 4px -3px;
                        border: 1px solid #e2e8f0;
                        font-family: inherit;
                        font-size: 13px;
                        box-sizing: border-box;
                    }

                    .input::placeholder {
                        color: rgb(170, 170, 170);
                    }

                    .input:focus {
                        outline: none;
                        border: 1px solid #A855F7;
                    }

                    .slider-container {
                        background: white;
                        padding: 15px;
                        border-radius: 10px;
                        box-shadow: #cff0ff 0px 4px 4px -3px;
                        border: 1px solid #e2e8f0;
                    }

                    .slider-label {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 10px;
                        font-size: 13px;
                        color: #666;
                        font-weight: 600;
                    }

                    .slider {
                        width: 100%;
                        height: 5px;
                        border-radius: 6px;
                        background: linear-gradient(45deg, #FF8B66, #A855F7);
                        outline: none;
                        appearance: none;
                    }

                    .slider::-webkit-slider-thumb {
                        appearance: none;
                        height: 18px;
                        width: 18px;
                        border-radius: 50%;
                        background: white;
                        border: 2px solid #A855F7;
                        cursor: pointer;
                        box-shadow: 0 2px 4px rgba(168, 85, 247, 0.3);
                    }

                    .buttons {
                        display: flex;
                        gap: 10px;
                        margin-top: 20px;
                    }

                    .cancel-button, .create-button {
                        flex: 1;
                        font-weight: bold;
                        padding: 12px;
                        border-radius: 10px;
                        border: none;
                        font-family: inherit;
                        font-size: 14px;
                        cursor: pointer;
                        transition: all 0.2s ease;
                    }

                    .cancel-button {
                        background: white;
                        color: #666;
                        border: 1px solid #e2e8f0;
                    }

                    .cancel-button:hover {
                        background: #f7fafc;
                    }

                    .create-button {
                        background: linear-gradient(135deg, #FF8B66, #A855F7);
                        color: white;
                    }

                    .create-button:hover:not(:disabled) {
                        transform: translateY(-1px);
                    }

                    .create-button:disabled {
                        opacity: 0.7;
                        cursor: not-allowed;
                    }

                    .footer-text {
                        text-align: center;
                        color: #666;
                        font-size: 12px;
                        margin-top: 16px;
                        /* ✅ SUPPRIMÉ border-top ET padding-top */
                    }

                    .footer-link {
                        color: #A855F7;
                        font-weight: 600;
                        cursor: pointer;
                    }

                    .footer-link:hover {
                        text-decoration: underline;
                    }
                `}</style>
            </div>
        </div>
    );
}