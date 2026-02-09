// src/components/Clients/ClientsInterface.tsx
import React, {useEffect, useState} from "react";
import "./Workspace/workspace.css"; // reuse the same styles
import "./styles.css";
import {useKeycloakUser} from "../auth/KeycloakProvider";
import {Pencil, Trash2} from "lucide-react";
import {Client as ClientApiType, LLM} from "../types";
import {getDefaultLLM, getLLMs, setDefaultLLM} from "../api/llms";
import toast from 'react-hot-toast';
import {ClientConfig, createClient, deleteClient, getClients, updateClient,} from "../api/clients";

const ClientsInterface: React.FC = () => {
    const {isAuthenticated, userId} = useKeycloakUser();
    const [availableLLMs, setAvailableLLMs] = useState<LLM[]>([]);
    const [defaultModel, setDefaultModel] = useState<string>("");
    const [showLLMList, setShowLLMList] = useState<boolean>(false);
    const [clients, setClients] = useState<ClientApiType[]>([]);
    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [editing, setEditing] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);

    const [form, setForm] = useState<{
        name: string;
        prompt: string;
        selected_workspace_id: string;
    }>({
        name: "",
        prompt: "#4F46E5", // default color
        selected_workspace_id: "",
    });

    // === AJOUT : Gestion de la langue ===
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const translations = {
        Français: {
            title: "Clients",
            description: "Gérez vos clients et leurs couleurs associées",
            createButton: "+ Créer un client",
            modalCreateTitle: "Créer un nouveau client",
            modalEditTitle: "Modifier le client",
            nameLabel: "Nom du client *",
            namePlaceholder: "Ex: Entreprise X",
            colorLabel: "Couleur (prompt) *",
            colorPlaceholder: "#4F46E5",
            workspaceLabel: "ID de l’espace de travail (optionnel)",
            workspacePlaceholder: "workspace_id lié à ce client",
            createSubmit: "Créer le client",
            updateSubmit: "Mettre à jour",
            creating: "Création en cours...",
            loading: "Chargement...",
            errorLoad: "Impossible de charger les clients.",
            confirmDelete: "Voulez-vous vraiment supprimer ce client ?",
            deleteError: "Erreur lors de la suppression.",
            colorLabelInCard: "Couleur:",
            linkedWorkspace: "Workspace lié :",
            configuredClient: "Client configuré avec une couleur associée.",
            projects: "Projets",
            users: "Utilisateurs",
            agents: "Agents",
            selectModel: "Choisir le modèle global"
        },
        English: {
            title: "Clients",
            description: "Manage your clients and their associated colors",
            createButton: "+ Create a client",
            modalCreateTitle: "Create a new client",
            modalEditTitle: "Edit client",
            nameLabel: "Client name *",
            namePlaceholder: "Ex: Company X",
            colorLabel: "Color (prompt) *",
            colorPlaceholder: "#4F46E5",
            workspaceLabel: "Workspace ID (optional)",
            workspacePlaceholder: "workspace_id linked to this client",
            createSubmit: "Create client",
            updateSubmit: "Update",
            creating: "Creating...",
            loading: "Loading...",
            errorLoad: "Unable to load clients.",
            confirmDelete: "Are you sure you want to delete this client?",
            deleteError: "Error deleting client.",
            colorLabelInCard: "Color:",
            linkedWorkspace: "Linked workspace:",
            configuredClient: "Client configured with an associated color.",
            projects: "Projects",
            users: "Users",
            agents: "Agents",
            selectModel: "Choose the global model"
        },
        Espagnol: {
            title: "Clientes",
            description: "Gestiona tus clientes y sus colores asociados",
            createButton: "+ Crear un cliente",
            modalCreateTitle: "Crear un nuevo cliente",
            modalEditTitle: "Editar cliente",
            nameLabel: "Nombre del cliente *",
            namePlaceholder: "Ej: Empresa X",
            colorLabel: "Color (prompt) *",
            colorPlaceholder: "#4F46E5",
            workspaceLabel: "ID del espacio de trabajo (opcional)",
            workspacePlaceholder: "workspace_id vinculado a este cliente",
            createSubmit: "Crear cliente",
            updateSubmit: "Actualizar",
            creating: "Creando...",
            loading: "Cargando...",
            errorLoad: "No se pudieron cargar los clientes.",
            confirmDelete: "¿Realmente quieres eliminar este cliente?",
            deleteError: "Error al eliminar cliente.",
            colorLabelInCard: "Color:",
            linkedWorkspace: "Espacio de trabajo vinculado:",
            configuredClient: "Cliente configurado con un color asociado.",
            projects: "Proyectos",
            users: "Usuarios",
            agents: "Agentes",
            selectModel: "Elija el modelo global"
        },
        Deutsch: {
            title: "Kunden",
            description: "Verwalten Sie Ihre Kunden und deren zugehörigen Farben",
            createButton: "+ Kunden erstellen",
            modalCreateTitle: "Neuen Kunden erstellen",
            modalEditTitle: "Kunden bearbeiten",
            nameLabel: "Kundenname *",
            namePlaceholder: "Beispiel: Unternehmen X",
            colorLabel: "Farbe (Prompt) *",
            colorPlaceholder: "#4F46E5",
            workspaceLabel: "Arbeitsbereich-ID (optional)",
            workspacePlaceholder: "workspace_id mit diesem Kunden verknüpft",
            createSubmit: "Kunden erstellen",
            updateSubmit: "Aktualisieren",
            creating: "Erstelle...",
            loading: "Lade...",
            errorLoad: "Kunden konnten nicht geladen werden.",
            confirmDelete: "Möchten Sie diesen Kunden wirklich löschen?",
            deleteError: "Fehler beim Löschen des Kunden.",
            colorLabelInCard: "Farbe:",
            linkedWorkspace: "Verknüpfter Arbeitsbereich:",
            configuredClient: "Kunde mit zugehöriger Farbe konfiguriert.",
            projects: "Projekte",
            users: "Benutzer",
            agents: "Agenten",
            selectModel: "Kies het globale model"
        },
    };
    /* ----------------------------- Load LLMs ----------------------------- */
    useEffect(() => {
        const loadLLMs = async () => {
            try {
                if (!userId) return;
                const [llmsData, defaultLLMData] = await Promise.all([
                    getLLMs(),
                    getDefaultLLM("global", "global"),
                ]);
                setAvailableLLMs(llmsData.llms);
                setDefaultModel(defaultLLMData.id);
            } catch {
            }
        };

        loadLLMs();
    }, [userId]);

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    // Écoute du changement de langue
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

    // Load clients when authenticated
    useEffect(() => {
        if (isAuthenticated) {
            fetchClients();
        }
    }, [isAuthenticated]);

    const fetchClients = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await getClients();
            setClients(data || []);
        } catch (err: any) {
            setError(t.errorLoad);
        } finally {
            setLoading(false);
        }
    };

    const handleDefaultModelChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newModel = e.target.value;
        setDefaultModel(newModel);
        setError(null);
        try {
            await setDefaultLLM({
                scope: "global",
                scope_id: "global",
                model: newModel,
            });
        } catch (err: any) {
            setError(err?.message || "Erreur lors de la mise à jour du modèle.");
        }
    };

    const handleModelClick = async (modelId: string, modelName?: string) => {
        setDefaultModel(modelId);
        setError(null);
        try {
            await setDefaultLLM({scope: 'global', scope_id: 'global', model: modelId});
            toast.success(`Default model set to ${modelName || modelId}`);
            setShowLLMList(false);
        } catch (err: any) {
            const msg = err?.message || "Erreur lors de la mise à jour du modèle.";
            setError(msg);
            toast.error(msg);
        }
    };

    const openCreateModal = () => {
        setForm({
            name: "",
            prompt: "#4F46E5",
            selected_workspace_id: "",
        });
        setEditing(false);
        setEditingId(null);
        setShowModal(true);
    };

    const openEditModal = (client: ClientApiType) => {
        setForm({
            name: client.name,
            prompt: client.prompt || "#4F46E5",
            selected_workspace_id: client.selected_workspace_id || "",
        });
        setEditingId(client.id);
        setEditing(true);
        setShowModal(true);
    };

    const handleCreateClient = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!form.name.trim()) {
            alert("Veuillez entrer un nom de client.");
            return;
        }

        setCreating(true);
        setError(null);

        try {
            const payload: ClientConfig = {
                name: form.name,
                prompt: form.prompt,
                selected_workspace_id:
                    form.selected_workspace_id || undefined,
            };

            const newClient = await createClient(payload);

            setClients((prev) => [newClient, ...prev]);
            setForm({
                name: "",
                prompt: "#4F46E5",
                selected_workspace_id: "",
            });
            setShowModal(false);
        } catch (err: any) {
            setError(err.message || "Erreur lors de la création du client.");
        } finally {
            setCreating(false);
        }
    };

    const handleUpdateClient = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!editingId) return;

        try {
            const payload: ClientConfig = {
                name: form.name,
                prompt: form.prompt,
                selected_workspace_id:
                    form.selected_workspace_id || undefined,
            };

            const updated = await updateClient(editingId, payload);

            setClients((prev) =>
                prev.map((c) => (c.id === editingId ? updated : c))
            );

            setShowModal(false);
            setEditing(false);
            setEditingId(null);
        } catch (err: any) {
            alert(err.message || "Erreur lors de la mise à jour.");
        }
    };

    const handleDeleteClient = async (id: string) => {
        if (!window.confirm(t.confirmDelete))
            return;

        try {
            await deleteClient(id);
            setClients((prev) => prev.filter((c) => c.id !== id));
        } catch (err: any) {
            alert(t.deleteError);
        }
    };

    // Optional: select client (e.g. set active client for chat)
    const handleSelectClient = (id: string) => {
        // You can later call an endpoint like /clients/select if you add it
        alert(`Client sélectionné : ${id}`);
    };

    return (
        <div>
            {/* Page Header */}
            <div className="page-header">
                <h1>{t.title}</h1>
                <p>{t.description}</p>
            </div>

            {/* Default model selector (collapsible professional listing) */}
            <div style={{margin: '0.5rem'}}>
                <div
                    onClick={() => setShowLLMList((s) => !s)}
                    className=" m-4 w-60 p-3 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 inline-flex justify-between items-center gap-2 cursor-pointer"
                    aria-expanded={showLLMList}
                >
                    <div className="inline-flex flex-col items-start">
                        <div className="text-xs text-zinc-500">{t.selectModel}</div>
                        <div
                            className="text-sm font-medium text-neutral-800">{availableLLMs.find(m => m.id === defaultModel)?.name || defaultModel || 'Aucun modèle sélectionné'}</div>
                    </div>
                    <div className="text-zinc-400">{showLLMList ? '▴' : '▾'}</div>
                </div>

                {showLLMList && (
                    <div
                        className="w-60 p-3 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 mt-2 inline-flex flex-col justify-start items-start gap-2">
                        <div className="self-stretch rounded-lg flex flex-col justify-start items-start gap-1">
                            {availableLLMs.map((m) => (
                                <div key={m.id}
                                     className={`self-stretch p-2 rounded-lg inline-flex justify-start items-center gap-2 hover:bg-neutral-50 cursor-pointer ${m.id === defaultModel ? 'bg-neutral-100' : ''}`}
                                     onClick={() => handleModelClick(m.id, m.name)}>
                                    <div
                                        className="justify-start text-zinc-600 text-sm font-medium font-['Inter']">{m.name || m.id}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Create Client Button */}
            <button
                className="create-workspace-btn"
                onClick={openCreateModal}
            >
                {t.createButton}
            </button>

            {/* Modal */}
            {showModal && (
                <div className="create-workspace-overlay">
                    <div className="create-workspace-box">
                        <button
                            className="close-btn"
                            onClick={() => setShowModal(false)}
                        >
                            ×
                        </button>

                        <h2>
                            {editing
                                ? t.modalEditTitle
                                : t.modalCreateTitle}
                        </h2>

                        <form
                            className="create-workspace-form"
                            onSubmit={
                                editing
                                    ? handleUpdateClient
                                    : handleCreateClient
                            }
                        >
                            <div>
                                <label>{t.nameLabel}</label>
                                <input
                                    type="text"
                                    placeholder={t.namePlaceholder}
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name: e.target.value,
                                        })
                                    }
                                />
                            </div>

                            <div>
                                <label>{t.colorLabel}</label>
                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "0.75rem",
                                    }}
                                >
                                    <input
                                        type="color"
                                        value={form.prompt}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                prompt: e.target.value,
                                            })
                                        }
                                        style={{
                                            width: "40px",
                                            height: "40px",
                                            padding: 0,
                                            borderRadius: "8px",
                                            border: "none",
                                            cursor: "pointer",
                                        }}
                                    />
                                    <input
                                        type="text"
                                        placeholder={t.colorPlaceholder}
                                        value={form.prompt}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                prompt: e.target.value,
                                            })
                                        }
                                        style={{flex: 1}}
                                    />
                                </div>
                            </div>

                            <div>
                                <label>{t.workspaceLabel}</label>
                                <input
                                    type="text"
                                    placeholder={t.workspacePlaceholder}
                                    value={form.selected_workspace_id}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            selected_workspace_id:
                                            e.target.value,
                                        })
                                    }
                                />
                            </div>

                            {error && (
                                <p style={{color: "red"}}>❌ {error}</p>
                            )}

                            <div className="create-workspace-actions">
                                <button
                                    className="create-workspace-submit"
                                    type="submit"
                                    disabled={creating}
                                >
                                    {editing
                                        ? t.updateSubmit
                                        : creating
                                            ? t.creating
                                            : t.createSubmit}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Loading */}
            {loading && (
                <p style={{textAlign: "center"}}>{t.loading}</p>
            )}

            {/* Error */}
            {error && !showModal && (
                <p style={{color: "red", textAlign: "center"}}>
                    ❌ {error}
                </p>
            )}

            {/* Clients Grid */}
            <div className="workspaces-grid">
                {clients.map((client) => (
                    <div key={client.id} className="workspace-card">
                        {/* ACTION ICONS */}
                        <div className="workspace-actions">
                            <Pencil
                                className="action-icon edit-icon"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openEditModal(client);
                                }}
                            />
                            <Trash2
                                className="action-icon delete-icon"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteClient(client.id);
                                }}
                            />
                        </div>

                        {/* CARD CLICK */}
                        <div onClick={() => handleSelectClient(client.id)}>
                            <div className="workspace-header">
                                <div
                                    className="workspace-icon"
                                    style={{
                                        backgroundColor: client.prompt,
                                        color: "#fff",
                                        borderRadius: "999px",
                                        padding: "0.3rem 0.6rem",
                                        fontSize: "0.9rem",
                                    }}
                                >
                                    🎨
                                </div>
                                <div className="workspace-info">
                                    <h3>{client.name}</h3>
                                    <div className="workspace-members">
                                        {t.colorLabelInCard} {client.prompt}
                                    </div>
                                    {client.selected_workspace_id && (
                                        <div className="workspace-members">
                                            {t.linkedWorkspace}{" "}
                                            {client.selected_workspace_id}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <p className="workspace-description">
                                {t.configuredClient}
                            </p>

                            <div className="workspace-stats">
                                <div className="stat">
                                    <span className="stat-number">
                                        {client.projects ?? 0}
                                    </span>
                                    <span className="stat-label">
                                        {t.projects}
                                    </span>
                                </div>
                                <div className="stat">
                                    <span className="stat-number">
                                        {client.users ?? 0}
                                    </span>
                                    <span className="stat-label">{t.users}</span>
                                </div>
                                <div className="stat">
                                    <span className="stat-number">
                                        {client.agents ?? 0}
                                    </span>
                                    <span className="stat-label">{t.agents}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default ClientsInterface;