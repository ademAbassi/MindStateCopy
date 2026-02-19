import { useState, useEffect } from "react";
import { createAgent } from "../../api/agents";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { listWorkspaces } from "../../api/workspaces";
import toast from "react-hot-toast";
import "../styles.css";

interface Workspace {
    id: string;
    name: string;
    description?: string;
    user_id: string;
}

export default function AgentInlineForm({ onCreated }: { onCreated: (id: string) => void }) {
    const { userId } = useKeycloakUser();
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const [agent, setAgent] = useState({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        clientId: "mindstate",
        workspaceId: "",
    });

    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);

    const translations = {
        Français: {
            title: "Configurer votre agent IA",
            agentNamePlaceholder: "Nom de l'agent",
            descriptionPlaceholder: "Description",
            basePromptPlaceholder: "Prompt système de base",
            clientIdPlaceholder: "ID client",
            loadingWorkspaces: "Chargement des espaces de travail...",
            noWorkspace: "Aucun espace de travail disponible",
            temperatureLabel: "Température :",
            createAgent: "Créer un agent",
            createSuccess: "Agent créé avec succès !",
            createError: "La création de l'agent a échoué",
            loadWorkspacesError: "Échec du chargement des espaces de travail",
        },
        English: {
            title: "Configure your AI Agent",
            agentNamePlaceholder: "Agent name",
            descriptionPlaceholder: "Description",
            basePromptPlaceholder: "Base system prompt",
            clientIdPlaceholder: "Client ID",
            loadingWorkspaces: "Loading workspaces...",
            noWorkspace: "No workspace available",
            temperatureLabel: "Temperature:",
            createAgent: "Create Agent",
            createSuccess: "Agent created successfully!",
            createError: "Agent creation failed",
            loadWorkspacesError: "Failed to load workspaces",
        },
        Espagnol: {
            title: "Configura tu agente de IA",
            agentNamePlaceholder: "Nombre del agente",
            descriptionPlaceholder: "Descripción",
            basePromptPlaceholder: "Prompt del sistema base",
            clientIdPlaceholder: "ID del cliente",
            loadingWorkspaces: "Cargando espacios de trabajo...",
            noWorkspace: "No hay espacios de trabajo disponibles",
            temperatureLabel: "Temperatura:",
            createAgent: "Crear agente",
            createSuccess: "¡Agente creado con éxito!",
            createError: "La creación del agente falló",
            loadWorkspacesError: "Error al cargar espacios de trabajo",
        },
        Deutsch: {
            title: "Ihren KI-Agenten konfigurieren",
            agentNamePlaceholder: "Agentenname",
            descriptionPlaceholder: "Beschreibung",
            basePromptPlaceholder: "Basis-Systemprompt",
            clientIdPlaceholder: "Client-ID",
            loadingWorkspaces: "Arbeitsbereiche werden geladen...",
            noWorkspace: "Keine Arbeitsbereiche verfügbar",
            temperatureLabel: "Temperatur:",
            createAgent: "Agent erstellen",
            createSuccess: "Agent erfolgreich erstellt!",
            createError: "Agent konnte nicht erstellt werden",
            loadWorkspacesError: "Arbeitsbereiche konnten nicht geladen werden",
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

    // 🔥 Load workspaces for this user (same logic as ConfigForm)
    useEffect(() => {
        if (!userId) return;

        (async () => {
            try {
                const data = await listWorkspaces(userId);
                const wsList = data.workspaces || [];
                setWorkspaces(wsList);

                // Preselect first workspace if none chosen yet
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
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => {
        const { name, value } = e.target;
        setAgent(prev => ({
            ...prev,
            [name]: name === "temperature" ? parseFloat(value) : value,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = { ...agent, userId }; // same pattern as ConfigForm
            const res = await createAgent(payload);

            toast.success(t.createSuccess, {
                style: {
                    background: "linear-gradient(135deg, #667eea, #764ba2)",
                    color: "white",
                    fontWeight: "bold",
                    borderRadius: "12px",
                    padding: "16px",
                },
                duration: 2000,
            });

            if (onCreated && res.id) onCreated(res.id);
        } catch (err: any) {
            toast.error(err?.message || t.createError, {
                style: {
                    background: "linear-gradient(135deg, #ff5f6d, #ff71c9ff)",
                    color: "white",
                    fontWeight: "bold",
                    borderRadius: "12px",
                    padding: "16px",
                },
                duration: 5000,
            });
        }
    };

    return (
        <div className="p-10 w-full max-w-lg mx-auto">
            <h2
                className="text-3xl font-bold text-center mb-6
                bg-[linear-gradient(135deg,#FF8B66_0%,#FF6B9D_25%,#E73C7E_50%,#C471ED_75%,#A855F7_100%)]
                bg-clip-text text-transparent"
            >
                {t.title}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-5">
                <input
                    name="name"
                    placeholder={t.agentNamePlaceholder}
                    value={agent.name}
                    onChange={handleChange}
                    className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm"
                    required
                />

                <input
                    name="description"
                    placeholder={t.descriptionPlaceholder}
                    value={agent.description}
                    onChange={handleChange}
                    className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm"
                />

                <textarea
                    name="basePrompt"
                    placeholder={t.basePromptPlaceholder}
                    value={agent.basePrompt}
                    onChange={handleChange}
                    className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 h-28 shadow-sm"
                    required
                />

                <input
                    name="clientId"
                    placeholder={t.clientIdPlaceholder}
                    value={agent.clientId}
                    onChange={handleChange}
                    className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm"
                    required
                />

                {/* 🔥 Workspace select with SAME behavior as ConfigForm, but inline style */}
                <select
                    required
                    name="workspaceId"
                    value={agent.workspaceId}
                    onChange={handleChange}
                    disabled={isLoadingWorkspaces || workspaces.length === 0}
                    className="w-full bg-[color:var(--gray-light)] rounded-2xl p-3 shadow-sm"
                >
                    {isLoadingWorkspaces && <option value="">{t.loadingWorkspaces}</option>}

                    {!isLoadingWorkspaces && workspaces.length === 0 && (
                        <option value="">{t.noWorkspace}</option>
                    )}

                    {!isLoadingWorkspaces &&
                        workspaces.length > 0 &&
                        workspaces.map(ws => (
                            <option key={ws.id} value={ws.id}>
                                {ws.name}
                            </option>
                        ))}
                </select>

                <div className="space-y-2 mt-4">
                    <label className="block text-sm font-semibold">{t.temperatureLabel}</label>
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
                        <span className="text-sm font-medium w-10 text-right">
                            {Number(agent.temperature).toFixed(2)}
                        </span>
                    </div>
                </div>

                <button
                    type="submit"
                    className="w-full py-3 rounded-2xl font-semibold text-white bg-pink hover:scale-105 transition"
                >
                    {t.createAgent}
                </button>
            </form>

            {/* existing styles kept as-is */}
            <style>{`
                .container {
                    width: 400px;
                    height: 500px;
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
                    background: linear-gradient(135deg, #ff66cfff 0%, #FF6B9D 25%, #E73C7E 50%, #C471ED 75%, #A855F7 100%);
                    background-clip: text;
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    margin-bottom: 15px;
                }

                .form {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    margin-top: 5px;
                }

                .input {
                    width: 100%;
                    background: white;
                    border: none;
                    padding: 12px 15px;
                    border-radius: 10px;
                    margin-top: 12px;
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
                    margin-top: 12px;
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
                    background: linear-gradient(45deg, #ff66cfff, #A855F7);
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
                    margin-top: auto;
                    padding-top: 15px;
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
                    background: linear-gradient(135deg, #ff66cfff, #A855F7);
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
                    margin-top: 15px;
                }

                .footer-link {
                    color: #A855F7;
                    font-weight: 600;
                    cursor: pointer;
                }

                .footer-link:hover {
                    text-decoration: underline;
                }

                .agent-modal-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.6);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 9999;
                }

                .agent-modal-box {
                    position: relative;
                    background: white;
                    border-radius: 16px;
                    padding: 24px;
                    max-width: 600px;
                    width: 90%;
                    max-height: 90vh;
                    overflow-y: auto;
                    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                }

                .close-btn {
                    position: absolute;
                    top: 16px;
                    right: 16px;
                    background: none;
                    border: none;
                    font-size: 32px;
                    cursor: pointer;
                    color: #666;
                    line-height: 1;
                    padding: 0;
                    width: 32px;
                    height: 32px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .close-btn:hover {
                    color: #000;
                }
            `}</style>
        </div>
    );
}
