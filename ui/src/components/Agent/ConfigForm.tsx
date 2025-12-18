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
                            rows={2}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">Règles et rôle de l'agent</label>
                        <textarea
                            required
                            className="input textarea"
                            name="basePrompt"
                            value={agent.basePrompt}
                            onChange={handleChange}
                            placeholder="Décrivez le prompt principal de l'agent"
                            rows={2}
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
                        <div className="temperature-header">
                            <label className="form-label">Température</label>
                            <span className="temperature-value">{agent.temperature.toFixed(2)}</span>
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
                        height: 100vh;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 1rem;
                        background: #f9fafb;
                        overflow: hidden;
                    }

                    .config-form-container {
                        width: 100%;
                        max-width: 440px;
                        background: white;
                        border-radius: 16px;
                        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05), 0 10px 15px rgba(0, 0, 0, 0.1);
                        overflow: hidden;
                    }

                    .form-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        padding: 1.25rem 1.5rem;
                        border-bottom: 1px solid #f0f0f0;
                    }

                    .form-title {
                        font-size: 1.125rem;
                        font-weight: 600;
                        color: #111827;
                        margin: 0;
                    }

                    .close-button {
                        width: 28px;
                        height: 28px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        background: transparent;
                        border: none;
                        border-radius: 6px;
                        color: #6b7280;
                        font-size: 1.125rem;
                        cursor: pointer;
                        transition: all 0.2s ease;
                    }

                    .close-button:hover {
                        background: #f3f4f6;
                        color: #111827;
                    }

                    .form {
                        padding: 1.5rem;
                        display: flex;
                        flex-direction: column;
                        gap: 1rem;
                    }

                    .form-field {
                        display: flex;
                        flex-direction: column;
                        gap: 0.375rem;
                    }

                    .temperature-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 0.5rem;
                    }

                    .form-label {
                        font-size: 0.8125rem;
                        font-weight: 500;
                        color: #374151;
                    }

                    .temperature-value {
                        font-size: 0.75rem;
                        font-weight: 600;
                        color: #8b5cf6;
                        background: #f5f3ff;
                        padding: 0.2rem 0.5rem;
                        border-radius: 4px;
                    }

                    .input {
                        width: 100%;
                        padding: 0.625rem 0.875rem;
                        border: 1px solid #e5e7eb;
                        border-radius: 8px;
                        font-family: inherit;
                        font-size: 0.8125rem;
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
                        box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.1);
                    }

                    .textarea {
                        resize: vertical;
                        min-height: 60px;
                        max-height: 70px;
                    }

                    .select {
                        cursor: pointer;
                        appearance: none;
                        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E");
                        background-repeat: no-repeat;
                        background-position: right 0.75rem center;
                        background-size: 1rem;
                        padding-right: 2.25rem;
                    }

                    /* BARRE CONTINUE SANS BLANC */
                    .slider {
                        width: 100%;
                        height: 6px;
                        border-radius: 6px;
                        background: #8b5cf6;
                        outline: none;
                        appearance: none;
                        cursor: pointer;
                        position: relative;
                        overflow: hidden;
                    }

                    /* Pour éviter le blanc au début */
                    .slider::before {
                        content: '';
                        position: absolute;
                        top: 0;
                        left: 0;
                        width: 100%;
                        height: 100%;
                        background: #8b5cf6;
                        border-radius: 6px;
                    }

                    .slider::-webkit-slider-thumb {
                        appearance: none;
                        width: 18px;
                        height: 18px;
                        border-radius: 50%;
                        background: white;
                        border: 2px solid #8b5cf6;
                        cursor: pointer;
                        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
                        transition: all 0.2s ease;
                        position: relative;
                        z-index: 2;
                    }

                    .slider::-webkit-slider-thumb:hover {
                        transform: scale(1.1);
                        box-shadow: 0 2px 4px rgba(139, 92, 246, 0.3);
                    }

                    .slider::-moz-range-thumb {
                        width: 18px;
                        height: 18px;
                        border-radius: 50%;
                        background: white;
                        border: 2px solid #8b5cf6;
                        cursor: pointer;
                        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
                        transition: all 0.2s ease;
                        position: relative;
                        z-index: 2;
                    }

                    /* Pour Firefox */
                    .slider::-moz-range-track {
                        background: #8b5cf6;
                        border-radius: 6px;
                        height: 6px;
                        border: none;
                    }

                    .form-actions {
                        display: flex;
                        gap: 0.75rem;
                        margin-top: 0.5rem;
                    }

                    .btn-cancel,
                    .btn-submit {
                        flex: 1;
                        padding: 0.75rem 1.25rem;
                        border-radius: 8px;
                        font-family: inherit;
                        font-size: 0.8125rem;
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
                        box-shadow: 0 2px 4px rgba(139, 92, 246, 0.3);
                    }

                    .btn-submit:disabled {
                        opacity: 0.6;
                        cursor: not-allowed;
                    }

                    /* Responsive */
                    @media (max-width: 640px) {
                        .config-form-wrapper {
                            padding: 0.75rem;
                        }

                        .form-header {
                            padding: 1rem 1.25rem;
                        }

                        .form {
                            padding: 1.25rem;
                            gap: 1rem;
                        }

                        .form-actions {
                            flex-direction: column;
                        }
                    }

                    @media (max-width: 480px) {
                        .config-form-container {
                            max-width: 100%;
                            border-radius: 12px;
                        }

                        .form-header {
                            padding: 0.875rem 1rem;
                        }

                        .form {
                            padding: 1rem;
                            gap: 0.875rem;
                        }
                    }
                `}</style>
            </div>
        </div>
    );
}