import React, { useMemo, useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { BreadcrumbIcon, AddAgentIcon, AddDocumentIcon, ThreeDotsIcon } from "./WorkspaceDetail";
import { Workspace } from "../../types";
import { IconPencil, IconTrash, IconX } from "@tabler/icons-react";
import { updateWorkspace, deleteWorkspace, WorkspaceIn } from "../../api/workspaces";
import { getAgentsByUser } from "../../api/agents";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { usePlatformAccess } from "../../contexts/PlatformAccessContext";
import DeleteWorkspaceModal from "./Deleteworkspacemodal";
import toast from "react-hot-toast";

interface Agent {
    id: string;
    name: string;
    description: string;
    basePrompt: string;
    temperature: number;
    clientId: string;
    workspaceId: string;
}

interface WorkspaceHeaderProps {
    workspace: Workspace | null;
    loadingWs: boolean;
    onNavigate: (path: string) => void;
    onTitleClick?: () => void;
    onAddAgent: () => void;  // Pour créer un agent
    onSelectAgent?: (agentId: string, agentName: string) => void;  // Pour sélectionner un agent
    onAddDocument: () => void;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    uploading: boolean;
    fileInputRef: React.RefObject<HTMLInputElement | null>;
    onWorkspaceUpdated?: (updatedWorkspace: Workspace) => void;
}

export default function WorkspaceHeader({
                                            workspace,
                                            loadingWs,
                                            onNavigate,
                                            onTitleClick,
                                            onAddAgent,
                                            onSelectAgent,
                                            onAddDocument,
                                            onFileChange,
                                            uploading,
                                            fileInputRef,
                                            onWorkspaceUpdated
                                        }: WorkspaceHeaderProps) {
    const { userId, isAuthenticated } = useKeycloakUser();
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [form, setForm] = useState({ name: "", description: "" });
    const [error, setError] = useState<string | null>(null);
    const [updating, setUpdating] = useState(false);

    const [agents, setAgents] = useState<Agent[]>([]);
    const [loadingAgents, setLoadingAgents] = useState(false);

    const [showAgentMenu, setShowAgentMenu] = useState(false);
    const agentMenuButtonRef = useRef<HTMLButtonElement>(null);
    const agentMenuPopoverRef = useRef<HTMLDivElement>(null);
    const { hasFeature } = usePlatformAccess();
    const canCreateAgent = hasFeature("agent_creation");

    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const translations = {
        Français: {
            workspaces: "Espaces de travail",
            loading: "Chargement...",
            projectFallback: "Projet",
            addAgent: "Ajouter un agent",
            uploading: "Téléversement...",
            addDocument: "Ajouter un document",
            edit: "Modifier",
            delete: "Supprimer",
            nameRequired: "Veuillez entrer un nom d'espace de travail.",
            updateError: "Erreur lors de la modification.",
            editWorkspace: "Modifier l'espace",
            nameLabel: "Nom de l'espace de travail",
            namePlaceholder: "Ex: Projet Marketing",
            descriptionLabel: "Description",
            descriptionPlaceholder: "Décrire brièvement l'objectif...",
            cancel: "Annuler",
            updating: "Modification...",
            updateAction: "Modifier l'espace",
            agentsTab: "Agents",
            createAgent: "Créer un agent",
            noAgents: "Aucun agent",
            loadingAgents: "Chargement des agents...",
        },
        English: {
            workspaces: "Workspaces",
            loading: "Loading...",
            projectFallback: "Project",
            addAgent: "Add agent",
            uploading: "Uploading...",
            addDocument: "Add document",
            edit: "Edit",
            delete: "Delete",
            nameRequired: "Please enter a workspace name.",
            updateError: "Error while updating.",
            editWorkspace: "Edit workspace",
            nameLabel: "Workspace name",
            namePlaceholder: "Ex: Marketing Project",
            descriptionLabel: "Description",
            descriptionPlaceholder: "Briefly describe the goal...",
            cancel: "Cancel",
            updating: "Updating...",
            updateAction: "Edit workspace",
            agentsTab: "Agents",
            createAgent: "Create agent",
            noAgents: "No agents",
            loadingAgents: "Loading agents...",
        },
        Espagnol: {
            workspaces: "Espacios de trabajo",
            loading: "Cargando...",
            projectFallback: "Proyecto",
            addAgent: "Agregar agente",
            uploading: "Cargando...",
            addDocument: "Agregar documento",
            edit: "Editar",
            delete: "Eliminar",
            nameRequired: "Por favor ingrese un nombre del espacio.",
            updateError: "Error al actualizar.",
            editWorkspace: "Editar espacio",
            nameLabel: "Nombre del espacio de trabajo",
            namePlaceholder: "Ej.: Proyecto de Marketing",
            descriptionLabel: "Descripción",
            descriptionPlaceholder: "Describa brevemente el objetivo...",
            cancel: "Cancelar",
            updating: "Actualizando...",
            updateAction: "Editar espacio",
            agentsTab: "Agentes",
            createAgent: "Crear agente",
            noAgents: "No hay agentes",
            loadingAgents: "Cargando agentes...",
        },
        Deutsch: {
            workspaces: "Arbeitsbereiche",
            loading: "Wird geladen...",
            projectFallback: "Projekt",
            addAgent: "Agent hinzufügen",
            uploading: "Hochladen...",
            addDocument: "Dokument hinzufügen",
            edit: "Bearbeiten",
            delete: "Löschen",
            nameRequired: "Bitte geben Sie einen Arbeitsbereichsnamen ein.",
            updateError: "Fehler beim Aktualisieren.",
            editWorkspace: "Arbeitsbereich bearbeiten",
            nameLabel: "Name des Arbeitsbereichs",
            namePlaceholder: "Z. B. Marketingprojekt",
            descriptionLabel: "Beschreibung",
            descriptionPlaceholder: "Beschreiben Sie kurz das Ziel...",
            cancel: "Abbrechen",
            updating: "Wird aktualisiert...",
            updateAction: "Arbeitsbereich bearbeiten",
            agentsTab: "Agenten",
            createAgent: "Agent erstellen",
            noAgents: "Keine Agenten",
            loadingAgents: "Agenten werden geladen...",
        },
    };

    const t = useMemo(
        () => translations[currentLanguage as keyof typeof translations] || translations.Français,
        [currentLanguage]
    );

    // Charger les agents du workspace
    useEffect(() => {
        if (!isAuthenticated || !userId || !workspace?.id) return;

        setLoadingAgents(true);
        getAgentsByUser(userId, workspace.id)
            .then((response) => {
                // Normaliser la réponse (peut être un tableau ou un objet avec agents)
                const agentsList = Array.isArray(response)
                    ? response
                    : (response?.agents || response?.data || []);
                setAgents(agentsList);
            })
            .catch((err) => {
                console.error("Erreur chargement agents:", err);
            })
            .finally(() => {
                setLoadingAgents(false);
            });
    }, [isAuthenticated, userId, workspace?.id]);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = () => setOpenMenuId(null);
        if (openMenuId) {
            document.addEventListener("click", handleClickOutside);
            return () => document.removeEventListener("click", handleClickOutside);
        }
    }, [openMenuId]);

    // Close agent menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                agentMenuPopoverRef.current &&
                !agentMenuPopoverRef.current.contains(event.target as Node) &&
                agentMenuButtonRef.current &&
                !agentMenuButtonRef.current.contains(event.target as Node)
            ) {
                setShowAgentMenu(false);
            }
        };

        if (showAgentMenu) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showAgentMenu]);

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

    // Initialize form when workspace changes
    useEffect(() => {
        if (workspace) {
            setForm({
                name: workspace.name,
                description: workspace.description || ""
            });
        }
    }, [workspace]);

    useEffect(() => {
        if (editModalOpen || deleteModalOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [editModalOpen, deleteModalOpen]);

    const handleEditClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        setOpenMenuId(null);
        setEditModalOpen(true);
        setError(null);
    };

    const openDeleteModal = (e: React.MouseEvent) => {
        e.stopPropagation();
        setDeleteModalOpen(true);
        setOpenMenuId(null);
    };

    const handleUpdateWorkspace = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!workspace || !userId) return;

        if (!form.name.trim()) {
            alert(t.nameRequired);
            return;
        }

        setUpdating(true);
        setError(null);

        try {
            const payload: WorkspaceIn = {
                name: form.name,
                description: form.description,
                user_id: userId,
            };

            const updated = await updateWorkspace(workspace.id, payload);

            if (onWorkspaceUpdated) {
                onWorkspaceUpdated(updated);
            }

            setEditModalOpen(false);
        } catch (err: any) {
            setError(err.message || t.updateError);
        } finally {
            setUpdating(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!workspace) return;

        try {
            await deleteWorkspace(workspace.id);
            onNavigate("/workspaces");
        } catch (err: any) {
            alert(err.message);
        }
        setDeleteModalOpen(false);
    };

    const handleCloseEditModal = () => {
        setEditModalOpen(false);
        setError(null);
        if (workspace) {
            setForm({
                name: workspace.name,
                description: workspace.description || ""
            });
        }
    };

    const handleCloseDeleteModal = () => {
        setDeleteModalOpen(false);
    };

    const handleAgentButtonClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        setShowAgentMenu(!showAgentMenu);
        // Recharger les agents si le menu s'ouvre et qu'il n'y en a pas
        if (!showAgentMenu && agents.length === 0 && !loadingAgents && workspace?.id && userId) {
            setLoadingAgents(true);
            getAgentsByUser(userId, workspace.id)
                .then((response) => {
                    const agentsList = Array.isArray(response)
                        ? response
                        : (response?.agents || response?.data || []);
                    setAgents(agentsList);
                })
                .catch(console.error)
                .finally(() => setLoadingAgents(false));
        }
    };

    const handleSelectAgent = (agent: Agent) => {
        if (onSelectAgent) {
            onSelectAgent(agent.id, agent.name);
        }
        setShowAgentMenu(false);
        toast.success(`${agent.name} sélectionné`);
    };

    const handleCreateAgent = () => {
        if (!canCreateAgent) {
            toast.error("Vous n'avez pas l'accÃ¨s Ã  la crÃ©ation d'agents.");
            return;
        }
        onAddAgent();
        setShowAgentMenu(false);
    };

    return (
        <>
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    width: "100%",
                    padding: 24,
                    border: "0.5px solid var(--app-border, #D9D9D9)",
                    background: "var(--app-surface, white)",
                    borderRadius: 16,
                    marginTop: "20px",
                    boxSizing: "border-box"
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ color: "var(--app-text-muted, #A3A3A3)", fontSize: 16, fontWeight: 500, cursor: "pointer" }} onClick={() => onNavigate("/workspaces")}>
                        {t.workspaces}
                    </div>
                    <BreadcrumbIcon />
                    <div
                        style={{ color: "var(--app-text, #262626)", fontSize: 16, fontWeight: 500, cursor: onTitleClick ? "pointer" : "default" }}
                        onClick={onTitleClick}
                    >
                        {loadingWs ? t.loading : workspace?.name || t.projectFallback}
                    </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    {/* Bouton Ajouter un agent avec dropdown */}
                    <div className="relative">
                        <button
                            ref={agentMenuButtonRef}
                            onClick={handleAgentButtonClick}
                            style={{
                                display: "flex",
                                padding: "8px 12px",
                                justifyContent: "center",
                                alignItems: "center",
                                gap: 5,
                                borderRadius: 28,
                                background: "var(--brand-primary, #C43A92)",
                                border: "none",
                                color: "#FFF",
                                fontSize: 14,
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                            className="hover:bg-purple-800 transition-colors"
                        >
                            <AddAgentIcon />
                            {t.addAgent}
                        </button>

                        {/* Dropdown Menu pour les agents */}
                        {showAgentMenu && agentMenuButtonRef.current && createPortal(
                            <>
                                <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => setShowAgentMenu(false)}
                                    style={{ zIndex: 9998 }}
                                />
                                <div
                                    ref={agentMenuPopoverRef}
                                    className="fixed z-50 bg-white rounded-2xl shadow-[0px_4px_12px_0px_rgba(0,0,0,0.10)] outline outline-[0.70px] outline-offset-[-0.70px] outline-zinc-300 overflow-hidden"
                                    style={{
                                        width: "280px",
                                        top: agentMenuButtonRef.current.getBoundingClientRect().bottom + 8,
                                        left: agentMenuButtonRef.current.getBoundingClientRect().right - 280,
                                        zIndex: 9999,
                                    }}
                                >
                                    <div className="flex flex-col p-2 gap-1">
                                        {/* Liste des agents existants */}
                                        {loadingAgents ? (
                                            <div className="px-3 py-4 text-center text-zinc-400 text-sm">
                                                {t.loadingAgents}
                                            </div>
                                        ) : agents.length > 0 ? (
                                            <>
                                                <div className="px-3 py-2 text-xs font-medium text-zinc-400 uppercase tracking-wider">
                                                    {t.agentsTab}
                                                </div>
                                                {agents.map((agent) => (
                                                    <div
                                                        key={agent.id}
                                                        onClick={() => handleSelectAgent(agent)}
                                                        className="p-3 rounded-lg hover:bg-[#FFF7F0] cursor-pointer transition-colors flex items-center gap-3 group"
                                                    >
                                                        <div className="w-8 h-8 bg-[#FFF0F5] rounded-full flex items-center justify-center flex-shrink-0">
                                                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                                                                <path d="M10.333 8.66667C9.71433 8.66667 9.121 8.912 8.683 9.35C8.245 9.788 8 10.3813 8 11V11.6667C8 12.2853 8.245 12.8787 8.683 13.3167C9.121 13.7547 9.71433 14 10.333 14C10.9517 14 11.545 13.7547 11.983 13.3167C12.421 12.8787 12.6667 12.2853 12.6667 11.6667V10.4667" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                                                                <path d="M5.66667 8.66667C6.28533 8.66667 6.87867 8.912 7.31667 9.35C7.75467 9.788 8 10.3813 8 11V11.6667C8 12.2853 7.75467 12.8787 7.31667 13.3167C6.87867 13.7547 6.28533 14 5.66667 14C5.048 14 4.45467 13.7547 4.01667 13.3167C3.57867 12.8787 3.33333 12.2853 3.33333 11.6667V10.4667" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                                                                <path d="M11.6667 10.6667C12.2853 10.6667 12.8787 10.4213 13.3167 9.98333C13.7547 9.54533 14 8.952 14 8.33333C14 7.71467 13.7547 7.12133 13.3167 6.68333C12.8787 6.24533 12.2853 6 11.6667 6H11.3333" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                                                                <path d="M12.6667 6.2V4.33333C12.6667 3.71467 12.4213 3.12133 11.9833 2.68333C11.5453 2.24533 10.952 2 10.3333 2C9.71467 2 9.12133 2.24533 8.68333 2.68333C8.24533 3.12133 8 3.71467 8 4.33333" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                                                                <path d="M4.33333 10.6667C3.71467 10.6667 3.12133 10.4213 2.68333 9.98333C2.24533 9.54533 2 8.952 2 8.33333C2 7.71467 2.24533 7.12133 2.68333 6.68333C3.12133 6.24533 3.71467 6 4.33333 6H4.66667" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                                                                <path d="M3.33333 6.2V4.33333C3.33333 3.71467 3.57867 3.12133 4.01667 2.68333C4.45467 2.24533 5.048 2 5.66667 2C6.28533 2 6.87867 2.24533 7.31667 2.68333C7.75467 3.12133 8 3.71467 8 4.33333V11" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                                                            </svg>
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="text-zinc-700 text-sm font-medium truncate">{agent.name}</div>
                                                            <div className="text-zinc-400 text-xs truncate">{agent.description || "Aucune description"}</div>
                                                        </div>
                                                    </div>
                                                ))}
                                                <div className="h-px bg-zinc-100 my-1" />
                                            </>
                                        ) : (
                                            <div className="p-3 rounded-lg flex items-center gap-3">
                                                <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0">
                                                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                                                        <circle cx="8" cy="8" r="6" stroke="#9CA3AF" strokeWidth="1.2"/>
                                                        <path d="M8 5V8L10 10" stroke="#9CA3AF" strokeWidth="1.2" strokeLinecap="round"/>
                                                    </svg>
                                                </div>
                                                <div className="flex-1">
                                                    <div className="text-zinc-500 text-sm font-medium">{t.noAgents}</div>
                                                    <div className="text-zinc-400 text-xs">Créez votre premier agent</div>
                                                </div>
                                            </div>
                                        )}
                                        {/* Option Créer un agent */}
                                        {canCreateAgent && <div
                                            onClick={handleCreateAgent}
                                            className="p-3 rounded-lg hover:bg-[#FFF7F0] cursor-pointer transition-colors flex items-center gap-3 group"
                                        >
                                            <div className="w-8 h-8 bg-[#FFF0F5] rounded-full flex items-center justify-center flex-shrink-0">
                                                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                                                    <path d="M8 3.33337V12.6667" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                    <path d="M3.33301 8H12.6663" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                </svg>
                                            </div>
                                            <div className="flex-1">
                                                <div className="text-[var(--brand-primary)] text-sm font-medium">{t.createAgent}</div>
                                                <div className="text-zinc-400 text-xs">Créez un nouvel agent IA</div>
                                            </div>
                                        </div>}
                                    </div>
                                </div>
                            </>,
                            document.body
                        )}
                    </div>

                    <button
                        onClick={onAddDocument}
                        disabled={uploading}
                        style={{
                            display: "flex",
                            padding: "8px 12px",
                            justifyContent: "center",
                            alignItems: "center",
                            gap: 5,
                            borderRadius: 28,
                            background: "var(--app-hover, #FAFAFA)",
                            border: "1px solid var(--app-border, #D9D9D9)",
                            color: "var(--app-text, #454545)",
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: "pointer",
                            opacity: uploading ? 0.6 : 1,
                        }}
                        className="hover:bg-neutral-100 transition-colors"
                    >
                        <AddDocumentIcon />
                        {uploading ? t.uploading : t.addDocument}
                    </button>
                    <input
                        type="file"
                        ref={fileInputRef}
                        style={{ display: "none" }}
                        onChange={onFileChange}
                        key="file-input-main"
                    />

                    {/* Trois points HORIZONTAUX avec menu */}
                    <div className="relative">
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(openMenuId === "header" ? null : "header");
                            }}
                            style={{
                                background: openMenuId === "header" ? "var(--app-hover, #F4F4F5)" : "transparent",
                                border: "none",
                                cursor: "pointer",
                                padding: 4,
                                borderRadius: 8,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center"
                            }}
                            className="hover:bg-neutral-100 transition-colors"
                        >
                            <ThreeDotsIcon />
                        </button>

                        {/* Dropdown Menu */}
                        {openMenuId === "header" && (
                            <div
                                className="workspace-header-dropdown absolute right-0 top-10 z-50 bg-white py-1"
                                style={{
                                    borderRadius: 12,
                                    boxShadow: '0px 0px 20px rgba(0, 0, 0, 0.10)',
                                    outline: '1px var(--app-border, #F0F0F0) solid',
                                    minWidth: 140,
                                }}
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button
                                    className="w-full flex items-center hover:bg-zinc-50 transition-colors"
                                    style={{
                                        padding: '8px 16px',
                                        gap: 8,
                                        color: 'var(--app-text-secondary, #525252)',
                                        fontSize: 14,
                                        fontFamily: 'Inter',
                                    }}
                                    onClick={handleEditClick}
                                >
                                    <IconPencil className="w-4 h-4" stroke={1.5} />
                                    {t.edit}
                                </button>
                                <button
                                    className="w-full flex items-center hover:bg-red-50 transition-colors"
                                    style={{
                                        padding: '8px 16px',
                                        gap: 8,
                                        color: '#EF4444',
                                        fontSize: 14,
                                        fontFamily: 'Inter',
                                    }}
                                    onClick={openDeleteModal}
                                >
                                    <IconTrash className="w-4 h-4" stroke={1.5} />
                                    {t.delete}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Edit Modal (reste identique) */}
            {editModalOpen && workspace && createPortal(
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
                    style={{ background: 'rgba(0, 0, 0, 0.40)' }}
                    onClick={handleCloseEditModal}
                >
                    <div
                        className="inline-flex flex-col justify-start items-start"
                        style={{
                            width: 480,
                            paddingLeft: 24,
                            paddingRight: 24,
                            paddingTop: 20,
                            paddingBottom: 20,
                            background: 'var(--app-surface, white)',
                            boxShadow: '0px 0px 20px rgba(0, 0, 0, 0.10)',
                            borderRadius: 16,
                            outline: '0.70px var(--app-border, #D9D9D9) solid',
                            outlineOffset: '-0.70px',
                            gap: 32,
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className="self-stretch inline-flex justify-start items-center flex-wrap content-center"
                            style={{ gap: 16 }}
                        >
                            <div
                                className="flex-1"
                                style={{
                                    color: 'var(--app-text, #262626)',
                                    fontSize: 24,
                                    fontFamily: 'Inter',
                                    fontWeight: '600',
                                    letterSpacing: '-0.04em',
                                }}
                            >
                                {t.editWorkspace}
                            </div>
                            <button
                                className="relative overflow-hidden hover:opacity-70 transition-opacity"
                                style={{ width: 24, height: 24 }}
                                onClick={handleCloseEditModal}
                            >
                                <IconX
                                    className="w-6 h-6"
                                    style={{ color: '#BFBFBF' }}
                                    stroke={1.5}
                                />
                            </button>
                        </div>

                        <form
                            className="self-stretch flex flex-col justify-start items-start"
                            style={{ gap: 16 }}
                            onSubmit={handleUpdateWorkspace}
                        >
                            <div
                                className="self-stretch flex flex-col justify-start items-start"
                                style={{ gap: 12 }}
                            >
                                <div className="self-stretch">
                                    <span
                                        style={{
                                            color: 'var(--app-text-secondary, #595959)',
                                            fontSize: 14,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '18.2px',
                                        }}
                                    >
                                        {t.nameLabel}{" "}
                                    </span>
                                    <span
                                        style={{
                                            color: '#D93C2E',
                                            fontSize: 14,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '18.2px',
                                        }}
                                    >
                                        *
                                    </span>
                                </div>
                                <div
                                    className="self-stretch inline-flex justify-start items-center"
                                    style={{
                                        height: 44,
                                        paddingLeft: 8,
                                        paddingRight: 8,
                                        paddingTop: 12,
                                        paddingBottom: 12,
                                        background: 'var(--app-surface, white)',
                                        borderRadius: 12,
                                        outline: '0.70px var(--app-border, #D9D9D9) solid',
                                        gap: 8,
                                    }}
                                >
                                    <input
                                        type="text"
                                        placeholder={t.namePlaceholder}
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        className="w-full border-none outline-none bg-transparent"
                                        style={{
                                            color: 'var(--app-text, #262626)',
                                            fontSize: 14,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '16.8px',
                                        }}
                                        required
                                    />
                                </div>
                            </div>

                            <div
                                className="self-stretch flex flex-col justify-start items-start"
                                style={{ gap: 12 }}
                            >
                                <div
                                    className="self-stretch"
                                    style={{
                                        color: 'var(--app-text-secondary, #595959)',
                                        fontSize: 14,
                                        fontFamily: 'Inter',
                                        fontWeight: '500',
                                        lineHeight: '18.2px',
                                    }}
                                >
                                    {t.descriptionLabel}
                                </div>
                                <div
                                    className="self-stretch inline-flex justify-start items-start"
                                    style={{
                                        height: 120,
                                        paddingLeft: 8,
                                        paddingRight: 8,
                                        paddingTop: 12,
                                        paddingBottom: 12,
                                        background: 'var(--app-surface, white)',
                                        borderRadius: 12,
                                        outline: '0.70px var(--app-border, #D9D9D9) solid',
                                        gap: 8,
                                    }}
                                >
                                    <textarea
                                        placeholder={t.descriptionPlaceholder}
                                        value={form.description}
                                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                                        className="w-full h-full border-none outline-none bg-transparent resize-none"
                                        style={{
                                            color: 'var(--app-text, #262626)',
                                            fontSize: 14,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '16.8px',
                                        }}
                                    />
                                </div>
                            </div>

                            {error && (
                                <p
                                    style={{
                                        color: '#D93C2E',
                                        fontSize: 14,
                                        fontFamily: 'Inter',
                                    }}
                                >
                                    {error}
                                </p>
                            )}

                            <div
                                className="self-stretch inline-flex justify-end items-center"
                                style={{ gap: 12 }}
                            >
                                <button
                                    type="button"
                                    className="flex-1 flex justify-center items-center hover:bg-zinc-100 transition-colors"
                                    style={{
                                        paddingLeft: 8,
                                        paddingRight: 8,
                                        paddingTop: 12,
                                        paddingBottom: 12,
                                        background: 'var(--app-hover, #FCFCFC)',
                                        borderRadius: 12,
                                        outline: '0.70px var(--app-border, #D9D9D9) solid',
                                        outlineOffset: '-0.70px',
                                        gap: 8,
                                    }}
                                    onClick={handleCloseEditModal}
                                >
                                    <span
                                        style={{
                                            color: 'var(--app-text-secondary, #595959)',
                                            fontSize: 16,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '19.2px',
                                        }}
                                    >
                                        {t.cancel}
                                    </span>
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 flex justify-center items-center hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                                    style={{
                                        paddingLeft: 16,
                                        paddingRight: 16,
                                        paddingTop: 12,
                                        paddingBottom: 12,
                                        background: 'var(--brand-primary, #C43A92)',
                                        borderRadius: 12,
                                        gap: 8,
                                    }}
                                    disabled={updating || !form.name.trim()}
                                >
                                    <span
                                        style={{
                                            color: 'white',
                                            fontSize: 16,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                        }}
                                    >
                                        {updating ? t.updating : t.updateAction}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* Delete Confirmation Modal */}
            {workspace && (
                <DeleteWorkspaceModal
                    isOpen={deleteModalOpen}
                    workspaceName={workspace.name}
                    onClose={handleCloseDeleteModal}
                    onConfirm={handleConfirmDelete}
                />
            )}
        </>
    );
}
