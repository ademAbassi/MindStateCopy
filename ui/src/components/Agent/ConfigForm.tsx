import {useEffect, useState} from "react";
import {createAgent} from "../../api/agents";
import {AgentConfig} from "../../types";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import {useNavigate} from "react-router-dom";
import toast from "react-hot-toast";
import {listWorkspaces} from "../../api/workspaces";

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
    const {userId} = useKeycloakUser();
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        workspaceId: ""
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);

    const translations = {
        Français: {
            title: "Créer un agent",
            agentNameLabel: "Nom de l'agent",
            agentNamePlaceholder: "Entrez le nom de l'agent",
            descriptionLabel: "Description",
            descriptionPlaceholder: "Entrez la description de l'agent",
            rulesLabel: "Règles et rôle de l'agent",
            rulesPlaceholder: "Décrivez le prompt principal de l'agent",
            workspaceLabel: "Sélectionner un espace de travail",
            workspaceLoading: "Chargement des espaces de travail...",
            workspaceEmpty: "Aucun espace de travail disponible",
            creativityLabel: "Créativité",
            cancel: "Annuler",
            submit: "Créer agent",
            submitting: "Création...",
            loadWorkspacesError: "Échec du chargement des espaces de travail",
            createSuccess: "Agent créé avec succès !",
            createError: "La création de l'agent a échoué",
        },
        English: {
            title: "Create an agent",
            agentNameLabel: "Agent name",
            agentNamePlaceholder: "Enter the agent name",
            descriptionLabel: "Description",
            descriptionPlaceholder: "Enter the agent description",
            rulesLabel: "Agent rules and role",
            rulesPlaceholder: "Describe the agent's main prompt",
            workspaceLabel: "Select a workspace",
            workspaceLoading: "Loading workspaces...",
            workspaceEmpty: "No workspace available",
            creativityLabel: "Creativity",
            cancel: "Cancel",
            submit: "Create agent",
            submitting: "Creating...",
            loadWorkspacesError: "Failed to load workspaces",
            createSuccess: "Agent created successfully!",
            createError: "Agent creation failed",
        },
        Espagnol: {
            title: "Crear un agente",
            agentNameLabel: "Nombre del agente",
            agentNamePlaceholder: "Ingrese el nombre del agente",
            descriptionLabel: "Descripción",
            descriptionPlaceholder: "Ingrese la descripción del agente",
            rulesLabel: "Reglas y rol del agente",
            rulesPlaceholder: "Describa el prompt principal del agente",
            workspaceLabel: "Seleccionar un espacio de trabajo",
            workspaceLoading: "Cargando espacios de trabajo...",
            workspaceEmpty: "No hay espacios de trabajo disponibles",
            creativityLabel: "Creatividad",
            cancel: "Cancelar",
            submit: "Crear agente",
            submitting: "Creando...",
            loadWorkspacesError: "Error al cargar espacios de trabajo",
            createSuccess: "¡Agente creado con éxito!",
            createError: "La creación del agente falló",
        },
        Deutsch: {
            title: "Agent erstellen",
            agentNameLabel: "Agentenname",
            agentNamePlaceholder: "Agentennamen eingeben",
            descriptionLabel: "Beschreibung",
            descriptionPlaceholder: "Agentenbeschreibung eingeben",
            rulesLabel: "Agentenregeln und Rolle",
            rulesPlaceholder: "Beschreiben Sie den Hauptprompt des Agenten",
            workspaceLabel: "Arbeitsbereich auswählen",
            workspaceLoading: "Arbeitsbereiche werden geladen...",
            workspaceEmpty: "Keine Arbeitsbereiche verfügbar",
            creativityLabel: "Kreativität",
            cancel: "Abbrechen",
            submit: "Agent erstellen",
            submitting: "Erstellen...",
            loadWorkspacesError: "Arbeitsbereiche konnten nicht geladen werden",
            createSuccess: "Agent erfolgreich erstellt!",
            createError: "Agent konnte nicht erstellt werden",
        },
    };

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener("storage", handleStorageChange);

        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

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
                toast.error(error.message || t.loadWorkspacesError);
            } finally {
                setIsLoadingWorkspaces(false);
            }
        })();
    }, [userId, currentLanguage]);

    const handleChange = (
        e: React.ChangeEvent<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >
    ) => {
        const {name, value} = e.target;
        setAgent(prev => ({
            ...prev,
            [name]: name === "temperature" ? parseFloat(value) : value,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            const payload = {...agent, userId};
            const res = await createAgent(payload);
            if (onCreated && res.id) onCreated(res.id);

            toast.success(t.createSuccess);
            setTimeout(() => {
                navigate("/agents");
            }, 600);

        } catch (err: any) {
            toast.error(
                err?.response?.data?.message ||
                err?.message ||
                t.createError
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="config-form-wrapper">
            <div className="config-form-container">
                <div className="form-header">
                    <h2 className="form-title">{t.title}</h2>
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
                        <label className="form-label">{t.agentNameLabel}</label>
                        <input
                            required
                            className="input"
                            type="text"
                            name="name"
                            value={agent.name}
                            onChange={handleChange}
                            placeholder={t.agentNamePlaceholder}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">{t.descriptionLabel}</label>
                        <textarea
                            className="input textarea"
                            name="description"
                            value={agent.description}
                            onChange={handleChange}
                            placeholder={t.descriptionPlaceholder}
                            rows={2}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">{t.rulesLabel}</label>
                        <textarea
                            required
                            className="input textarea"
                            name="basePrompt"
                            value={agent.basePrompt}
                            onChange={handleChange}
                            placeholder={t.rulesPlaceholder}
                            rows={2}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-label">{t.workspaceLabel}</label>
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
                                    {t.workspaceLoading}
                            </option>
                        )}

                        {!isLoadingWorkspaces && workspaces.length === 0 && (
                            <option value="">
                                    {t.workspaceEmpty}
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
                            <label className="form-label">{t.creativityLabel}</label>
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
                            {t.cancel}
                        </button>
                        <button
                            className="btn-submit"
                            type="submit"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? t.submitting : t.submit}
                        </button>
                    </div>
                </form>
                <style>{`
    .config-form-wrapper {
        width: 100%;
        min-height: 100dvh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem 1rem;
    }

    .config-form-container {
        width: 100%;
        max-width: 440px;
        max-height: calc(100dvh - 4rem);
        background: var(--app-surface, white);
        border-radius: 16px;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05), 0 10px 15px rgba(0, 0, 0, 0.1);
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .form-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 1.25rem 1.5rem;
        border-bottom: 1px solid #f0f0f0;
        flex-shrink: 0;
    }

    .form-title {
        font-size: 1.125rem;
        font-weight: 600;
        color: var(--app-text, #111827);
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
        color: var(--app-text-secondary, #6b7280);
        font-size: 1.125rem;
        cursor: pointer;
        transition: all 0.2s ease;
    }

    .close-button:hover {
        background: var(--app-hover, #f3f4f6);
        color: var(--app-text, #111827);
    }

    .form {
        padding: 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        overflow-y: auto;
        flex: 1;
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
        color: var(--app-text, #374151);
    }

    .temperature-value {
        font-size: 0.75rem;
        font-weight: 600;
        color: #8b5cf6;
        background: var(--app-hover, #f5f3ff);
        padding: 0.2rem 0.5rem;
        border-radius: 4px;
    }

    .input {
        width: 100%;
        padding: 0.625rem 0.875rem;
        border: 1px solid var(--app-border, #e5e7eb);
        border-radius: 8px;
        font-family: inherit;
        font-size: 0.8125rem;
        color: var(--app-text, #111827);
        background: var(--app-surface, white);
        transition: all 0.2s ease;
        box-sizing: border-box;
    }

    .input::placeholder {
        color: var(--app-text-muted, #9ca3af);
    }

    .input:focus {
        outline: none;
        border-color: #8b5cf6;
        box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.1);
    }

    .textarea {
        resize: vertical;
        min-height: 60px;
        max-height: 120px;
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

    .slider {
        width: 100%;
        height: 6px;
        border-radius: 6px;
        background: #8b5cf6;
        outline: none;
        appearance: none;
        cursor: pointer;
        position: relative;
    }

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
        background: var(--app-surface, white);
        color: var(--app-text-secondary, #6b7280);
        border: 1px solid var(--app-border, #e5e7eb);
    }

    .btn-cancel:hover {
        background: var(--app-hover, #f9fafb);
        color: var(--app-text, #111827);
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

    @media (max-width: 640px) {
        .config-form-wrapper {
            padding: 1rem 0.75rem;
        }

        .config-form-container {
            max-height: calc(100dvh - 2rem);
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
        .config-form-wrapper {
            padding: 0.5rem;
        }

        .config-form-container {
            max-width: 100%;
            max-height: calc(100dvh - 1rem);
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

