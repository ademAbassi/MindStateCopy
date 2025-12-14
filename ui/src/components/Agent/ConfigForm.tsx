import { useState, useEffect } from "react";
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

    // Load workspaces for this user
    useEffect(() => {
        if (!userId) return;

        (async () => {
            try {
                const data = await listWorkspaces(userId);
                const wsList = data.workspaces || [];
                setWorkspaces(wsList);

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
    }, [userId]);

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
        <div className="config-form-wrapper">
            <div className="config-form-container">
                <div className="form-header">
                    <h2 className="form-title">Créer un agent</h2>
                    <button
                        type="button"
                        className="close-button"
                        onClick={() => navigate("/agents")}
                    >
                        ✕
                    </button>
                </div>

                <form className="form" onSubmit={handleSubmit}>
                    <div className="form-field">
                        <label className="form-label">Nom de l'agent</label>
                        <input
                            required
                            className="input"
                            type="text"
                            name="name"
                            value={agent.name}
                            onChange={handleChange}
                            placeholder="Entrez le nom de l'agent"
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">Description</label>
                        <textarea
                            className="input textarea"
                            name="description"
                            value={agent.description}
                            onChange={handleChange}
                            placeholder="Entrez la description de l'agent"
                            rows={3}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">Règles et rôle de l’agent</label>
                        <textarea
                            required
                            className="input textarea"
                            name="basePrompt"
                            value={agent.basePrompt}
                            onChange={handleChange}
                            placeholder="Décrivez le prompt principal de l'agent"
                            rows={3}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">Sélectionner un espace de travail</label>
                        <select
                            required
                            name="workspaceId"
                            className="input select"
                            value={agent.workspaceId}
                            onChange={handleChange}
                            disabled={isLoadingWorkspaces || workspaces.length === 0}
                        >
                            {isLoadingWorkspaces && (
                                <option value="">
                                    Chargement des espaces de travail...
                                </option>
                            )}

                            {!isLoadingWorkspaces && workspaces.length === 0 && (
                                <option value="">
                                    Aucun espace de travail disponible
                                </option>
                            )}

                            {!isLoadingWorkspaces &&
                                workspaces.length > 0 &&
                                workspaces.map(ws => (
                                    <option key={ws.id} value={ws.id}>
                                        {ws.name}
                                    </option>
                                ))}
                        </select>
                    </div>

                    <div className="form-field">
                        <label className="form-label">Température: {agent.temperature.toFixed(1)}</label>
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

                    <div className="form-actions">
                        <button
                            className="btn-cancel"
                            type="button"
                            onClick={() => navigate("/agents")}
                        >
                            Annuler
                        </button>
                        <button
                            className="btn-submit"
                            type="submit"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? "Création..." : "Créer agent"}
                        </button>
                    </div>
                </form>

                <style>{`
                    .config-form-wrapper {
                        width: 100%;
                        min-height: 100vh;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 2rem;
                        background: #f9fafb;
                    }

                    .config-form-container {
                        width: 100%;
                        max-width: 500px;
                        background: white;
                        border-radius: 16px;
                        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05), 0 10px 15px rgba(0, 0, 0, 0.1);
                        overflow: hidden;
                    }

                    .form-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        padding: 1.5rem 2rem;
                        border-bottom: 1px solid #f0f0f0;
                    }

                    .form-title {
                        font-size: 1.25rem;
                        font-weight: 600;
                        color: #111827;
                        margin: 0;
                    }

                    .close-button {
                        width: 32px;
                        height: 32px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        background: transparent;
                        border: none;
                        border-radius: 8px;
                        color: #6b7280;
                        font-size: 1.25rem;
                        cursor: pointer;
                        transition: all 0.2s ease;
                    }

                    .close-button:hover {
                        background: #f3f4f6;
                        color: #111827;
                    }

                    .form {
                        padding: 2rem;
                        display: flex;
                        flex-direction: column;
                        gap: 1.5rem;
                    }

                    .form-field {
                        display: flex;
                        flex-direction: column;
                        gap: 0.5rem;
                    }

                    .form-label {
                        font-size: 0.875rem;
                        font-weight: 500;
                        color: #374151;
                    }

                    .input {
                        width: 100%;
                        padding: 0.75rem 1rem;
                        border: 1px solid #e5e7eb;
                        border-radius: 10px;
                        font-family: inherit;
                        font-size: 0.875rem;
                        color: #111827;
                        background: white;
                        transition: all 0.2s ease;
                        box-sizing: border-box;
                    }

                    .input::placeholder {
                        color: #9ca3af;
                    }

                    .input:focus {
                        outline: none;
                        border-color: #8b5cf6;
                        box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
                    }

                    .textarea {
                        resize: vertical;
                        min-height: 80px;
                    }

                    .select {
                        cursor: pointer;
                        appearance: none;
                        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E");
                        background-repeat: no-repeat;
                        background-position: right 0.75rem center;
                        background-size: 1.25rem;
                        padding-right: 2.5rem;
                    }

                    .slider {
                        width: 100%;
                        height: 6px;
                        border-radius: 6px;
                        background: linear-gradient(90deg, #8b5cf6 0%, #ec4899 100%);
                        outline: none;
                        appearance: none;
                        cursor: pointer;
                    }

                    .slider::-webkit-slider-thumb {
                        appearance: none;
                        width: 20px;
                        height: 20px;
                        border-radius: 50%;
                        background: white;
                        border: 2px solid #8b5cf6;
                        cursor: pointer;
                        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
                        transition: all 0.2s ease;
                    }

                    .slider::-webkit-slider-thumb:hover {
                        transform: scale(1.1);
                        box-shadow: 0 3px 6px rgba(139, 92, 246, 0.3);
                    }

                    .slider::-moz-range-thumb {
                        width: 20px;
                        height: 20px;
                        border-radius: 50%;
                        background: white;
                        border: 2px solid #8b5cf6;
                        cursor: pointer;
                        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
                        transition: all 0.2s ease;
                    }

                    .form-actions {
                        display: flex;
                        gap: 1rem;
                        margin-top: 0.5rem;
                    }

                    .btn-cancel,
                    .btn-submit {
                        flex: 1;
                        padding: 0.875rem 1.5rem;
                        border-radius: 10px;
                        font-family: inherit;
                        font-size: 0.9rem;
                        font-weight: 600;
                        cursor: pointer;
                        transition: all 0.2s ease;
                        border: none;
                    }

                    .btn-cancel {
                        background: white;
                        color: #6b7280;
                        border: 1px solid #e5e7eb;
                    }

                    .btn-cancel:hover {
                        background: #f9fafb;
                        color: #111827;
                    }

                    .btn-submit {
                        background: #8b5cf6;
                        color: white;
                    }

                    .btn-submit:hover:not(:disabled) {
                        background: #7c3aed;
                        transform: translateY(-1px);
                        box-shadow: 0 4px 6px rgba(139, 92, 246, 0.3);
                    }

                    .btn-submit:disabled {
                        opacity: 0.6;
                        cursor: not-allowed;
                    }

                    /* Responsive */
                    @media (max-width: 640px) {
                        .config-form-wrapper {
                            padding: 1rem;
                        }

                        .form-header {
                            padding: 1.25rem 1.5rem;
                        }

                        .form {
                            padding: 1.5rem;
                            gap: 1.25rem;
                        }

                        .form-actions {
                            flex-direction: column;
                        }
                    }
                `}</style>
            </div>
        </div>
    );
}
