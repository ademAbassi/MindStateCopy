// src/components/Workspaces/WorkspacesInterface.tsx
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
    createWorkspace,
    listWorkspaces,
    selectWorkspace,
    WorkspaceIn,
    updateWorkspace,
    deleteWorkspace,
} from "../../api/workspaces";
import { Workspace } from "../../types";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { useNavigate } from "react-router-dom";
import {
    IconPlus,
    IconDotsVertical,
    IconPencil,
    IconTrash,
    IconX,
} from "@tabler/icons-react";
import DeleteWorkspaceModal from "./Deleteworkspacemodal";

const translations = {
    Français: {
        title: "Espaces de travail",
        createNew: "Créer un nouvel espace",
        edit: "Modifier",
        delete: "Supprimer",
        emptyTitle: "Il n'y a pas un espace de travail à afficher !",
        emptyCtaPrefix: "Commencez et",
        emptyCtaLink: "créez votre premier espace",
        emptyCtaSuffix: "pour organiser votre travail et vos agents",
        loadError: "Impossible de charger les espaces.",
        unauthenticated: "Utilisateur non authentifié.",
        nameRequired: "Veuillez entrer un nom d'espace de travail.",
        createError: "Erreur lors de la création.",
        updateTitle: "Modifier l'espace",
        createTitle: "Créer un nouvel espace",
        nameLabel: "Nom de l'espace de travail",
        namePlaceholder: "Ex: Projet Marketing",
        descriptionLabel: "Description",
        descriptionPlaceholder: "Décrire brièvement l'objectif...",
        cancel: "Annuler",
        updating: "Modification...",
        creating: "Création...",
        updateAction: "Modifier l'espace",
        createAction: "Créer l'espace",
    },
    English: {
        title: "Workspaces",
        createNew: "Create a new workspace",
        edit: "Edit",
        delete: "Delete",
        emptyTitle: "There are no workspaces to display!",
        emptyCtaPrefix: "Get started and",
        emptyCtaLink: "create your first workspace",
        emptyCtaSuffix: "to organize your work and agents",
        loadError: "Unable to load workspaces.",
        unauthenticated: "User not authenticated.",
        nameRequired: "Please enter a workspace name.",
        createError: "Error while creating.",
        updateTitle: "Edit workspace",
        createTitle: "Create a new workspace",
        nameLabel: "Workspace name",
        namePlaceholder: "Ex: Marketing Project",
        descriptionLabel: "Description",
        descriptionPlaceholder: "Briefly describe the goal...",
        cancel: "Cancel",
        updating: "Updating...",
        creating: "Creating...",
        updateAction: "Edit workspace",
        createAction: "Create workspace",
    },
    Espagnol: {
        title: "Espacios de trabajo",
        createNew: "Crear un nuevo espacio",
        edit: "Editar",
        delete: "Eliminar",
        emptyTitle: "No hay espacios de trabajo para mostrar.",
        emptyCtaPrefix: "Empiece y",
        emptyCtaLink: "cree su primer espacio",
        emptyCtaSuffix: "para organizar su trabajo y agentes",
        loadError: "No se pudieron cargar los espacios.",
        unauthenticated: "Usuario no autenticado.",
        nameRequired: "Por favor ingrese un nombre del espacio.",
        createError: "Error al crear.",
        updateTitle: "Editar espacio",
        createTitle: "Crear un nuevo espacio",
        nameLabel: "Nombre del espacio de trabajo",
        namePlaceholder: "Ej.: Proyecto de Marketing",
        descriptionLabel: "Descripción",
        descriptionPlaceholder: "Describa brevemente el objetivo...",
        cancel: "Cancelar",
        updating: "Actualizando...",
        creating: "Creando...",
        updateAction: "Editar espacio",
        createAction: "Crear espacio",
    },
    Deutsch: {
        title: "Arbeitsbereiche",
        createNew: "Neuen Arbeitsbereich erstellen",
        edit: "Bearbeiten",
        delete: "Löschen",
        emptyTitle: "Es gibt keine Arbeitsbereiche zum Anzeigen.",
        emptyCtaPrefix: "Legen Sie los und",
        emptyCtaLink: "erstellen Sie Ihren ersten Arbeitsbereich",
        emptyCtaSuffix: "um Ihre Arbeit und Agenten zu organisieren",
        loadError: "Arbeitsbereiche konnten nicht geladen werden.",
        unauthenticated: "Benutzer nicht authentifiziert.",
        nameRequired: "Bitte geben Sie einen Arbeitsbereichsnamen ein.",
        createError: "Fehler beim Erstellen.",
        updateTitle: "Arbeitsbereich bearbeiten",
        createTitle: "Neuen Arbeitsbereich erstellen",
        nameLabel: "Name des Arbeitsbereichs",
        namePlaceholder: "Z. B. Marketingprojekt",
        descriptionLabel: "Beschreibung",
        descriptionPlaceholder: "Beschreiben Sie kurz das Ziel...",
        cancel: "Abbrechen",
        updating: "Wird aktualisiert...",
        creating: "Wird erstellt...",
        updateAction: "Arbeitsbereich bearbeiten",
        createAction: "Arbeitsbereich erstellen",
    },
};

const WorkspacesInterface: React.FC = () => {
    const { userId, isAuthenticated } = useKeycloakUser();
    const navigate = useNavigate();

    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState({ name: "", description: "" });
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [workspaceToDelete, setWorkspaceToDelete] = useState<Workspace | null>(null);
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const t = useMemo(
        () => translations[currentLanguage as keyof typeof translations] || translations.Français,
        [currentLanguage]
    );

    const openEditModal = (ws: Workspace) => {
        setForm({ name: ws.name, description: ws.description || "" });
        setEditingId(ws.id);
        setEditing(true);
        setError(null);
        setShowModal(true);
        setOpenMenuId(null);
    };

    useEffect(() => {
        if (isAuthenticated && userId) {
            fetchWorkspaces();
        }
    }, [isAuthenticated, userId]);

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

    const fetchWorkspaces = async () => {
        if (!userId) return;

        setLoading(true);
        setError(null);
        try {
            const data = await listWorkspaces(userId);
            setWorkspaces(data.workspaces || []);
        } catch (err: any) {
            setError(err.message || t.loadError);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (showModal) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [showModal]);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = () => setOpenMenuId(null);
        if (openMenuId) {
            document.addEventListener("click", handleClickOutside);
            return () => document.removeEventListener("click", handleClickOutside);
        }
    }, [openMenuId]);

    const openDeleteModal = (ws: Workspace, e: React.MouseEvent) => {
        e.stopPropagation();
        setWorkspaceToDelete(ws);
        setDeleteModalOpen(true);
        setOpenMenuId(null);
    };

    const handleConfirmDelete = async () => {
        if (!workspaceToDelete) return;

        try {
            await deleteWorkspace(workspaceToDelete.id);
            setWorkspaces((prev) => prev.filter((w) => w.id !== workspaceToDelete.id));
        } catch (err: any) {
            alert(err.message);
        }
        setDeleteModalOpen(false);
        setWorkspaceToDelete(null);
    };

    const handleCloseDeleteModal = () => {
        setDeleteModalOpen(false);
        setWorkspaceToDelete(null);
    };

    const handleUpdateWorkspace = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!editingId || !userId) return;

        try {
            const payload: WorkspaceIn = {
                name: form.name,
                description: form.description,
                user_id: userId,
            };

            const updated = await updateWorkspace(editingId, payload);

            setWorkspaces((prev) =>
                prev.map((w) => (w.id === editingId ? updated : w))
            );

            setShowModal(false);
            setEditing(false);
            setEditingId(null);
            setForm({ name: "", description: "" });
        } catch (err: any) {
            alert(err.message);
        }
    };

    const handleCreateWorkspace = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!userId) {
            setError(t.unauthenticated);
            return;
        }

        if (!form.name.trim()) {
            alert(t.nameRequired);
            return;
        }

        setCreating(true);
        setError(null);

        try {
            const payload: WorkspaceIn = {
                name: form.name,
                description: form.description,
                user_id: userId,
            };

            const newWs = await createWorkspace(payload);

            setWorkspaces((prev) => [newWs, ...prev]);
            setForm({ name: "", description: "" });
            setShowModal(false);
        } catch (err: any) {
            setError(err.message || t.createError);
        } finally {
            setCreating(false);
        }
    };

    const handleOpenWorkspace = async (id: string) => {
        try {
            await selectWorkspace(id);
        } catch (err) {
            console.warn("selectWorkspace error:", err);
        }
        navigate(`/workspaces/${id}`);
    };

    const handleOpenCreateModal = () => {
        setEditing(false);
        setEditingId(null);
        setForm({ name: "", description: "" });
        setError(null);
        setShowModal(true);
    };

    const handleCloseModal = () => {
        setShowModal(false);
        setEditing(false);
        setEditingId(null);
        setForm({ name: "", description: "" });
    };

    const toggleMenu = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setOpenMenuId(openMenuId === id ? null : id);
    };

    const formatDateTime = (date: Date) => {
        const year = date.getFullYear();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${minutes}`;
    };

    return (
        <div
            className="workspace-page-root w-full min-h-screen inline-flex flex-col justify-start items-center overflow-x-hidden"
            style={{
                padding: 24,
                background: 'transparent',
                borderRadius: 16,
                gap: 32,
            }}
        >
            {/* Header */}
            <div 
                className="self-stretch flex flex-col justify-start items-start sm:flex-row sm:justify-between sm:items-center"
                style={{ padding: 12, gap: 12 }}
            >
                <div 
                    className="text-black text-[clamp(24px,6vw,32px)] font-semibold tracking-[-0.04em] w-full sm:w-auto text-center sm:text-left"
                >
                    {t.title}
                </div>
                <button
                    className="flex justify-center items-center overflow-hidden w-full sm:w-auto mt-4 sm:mt-0 px-5 py-3 sm:px-6 sm:py-3 bg-[var(--brand-primary)] rounded-2xl text-white font-semibold text-[clamp(14px,4vw,16px)]"
                    onClick={handleOpenCreateModal}
                >
                    <IconPlus className="w-5 h-5 text-white mr-2 sm:mr-3" stroke={2} />
                    <span 
                        className="whitespace-nowrap"
                    >
                        {t.createNew}
                    </span>
                </button>
            </div>

            {/* Loading */}
            {loading && (
                <div className="flex justify-center py-12 w-full">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--brand-primary)]"></div>
                </div>
            )}

            {/* Workspaces Grid */}
            {!loading && workspaces.length > 0 && (
                <div 
                    className="self-stretch grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 md:gap-6"
                    style={{ paddingLeft: 12, paddingRight: 12 }}
                >
                    {workspaces.map((ws) => (
                        <div
                            key={ws.id}
                            className="
                                workspace-card-item flex flex-col justify-start items-start cursor-pointer
                                outline outline-1 outline-[#F0F0F0] outline-offset-[-1px]
                                hover:outline-[var(--brand-primary)] hover:bg-white/40 transition-all duration-200
                                rounded-xl p-4 sm:p-5 min-h-[140px]
                            "
                            style={{ background: 'transparent' }}
                            onClick={() => handleOpenWorkspace(ws.id)}
                        >
                            {/* Header avec icône, nom et menu */}
                            <div className="self-stretch flex justify-between items-start gap-3">
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <div
                                        className="flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F5EDFF] flex-shrink-0"
                                    >
                                        <svg 
                                            xmlns="http://www.w3.org/2000/svg" 
                                            width="24" 
                                            height="24" 
                                            viewBox="0 0 24 24" 
                                            fill="none"
                                            className="w-6 h-6 sm:w-7 sm:h-7"
                                        >
                                            <g clipPath="url(#clip0_942_13405)">
                                                <path d="M9 3H12L14 5H19C19.5304 5 20.0391 5.21071 20.4142 5.58579C20.7893 5.96086 21 6.46957 21 7V14C21 14.5304 20.7893 15.0391 20.4142 15.4142C20.0391 15.7893 19.5304 16 19 16H9C8.46957 16 7.96086 15.7893 7.58579 15.4142C7.21071 15.0391 7 14.5304 7 14V5C7 4.46957 7.21071 3.96086 7.58579 3.58579C7.96086 3.21071 8.46957 3 9 3Z" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                <path d="M17 16V18C17 18.5304 16.7893 19.0391 16.4142 19.4142C16.0391 19.7893 15.5304 20 15 20H5C4.46957 20 3.96086 19.7893 3.58579 19.4142C3.21071 19.0391 3 18.5304 3 18V9C3 8.46957 3.21071 7.96086 3.58579 7.58579C3.96086 7.21071 4.46957 7 5 7H7" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                            </g>
                                            <defs>
                                                <clipPath id="clip0_942_13405">
                                                    <rect width="24" height="24" fill="white"/>
                                                </clipPath>
                                            </defs>
                                        </svg>
                                    </div>
                                    
                                    <span 
                                        className="text-[#525252] text-[clamp(14px,4vw,16px)] font-medium truncate flex-1"
                                    >
                                        {ws.name}
                                    </span>
                                </div>

                                {/* Menu Button */}
                                <div className="relative flex-shrink-0">
                                    <button
                                        className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-stone-300 hover:text-zinc-600 transition-colors"
                                        onClick={(e) => toggleMenu(ws.id, e)}
                                    >
                                        <IconDotsVertical className="w-5 h-5 sm:w-6 sm:h-6" stroke={2} />
                                    </button>

                                    {openMenuId === ws.id && (
                                        <div 
                                            className="
                                                workspace-dropdown-menu absolute right-0 top-10 sm:top-12 z-50 bg-white py-1 rounded-xl
                                                shadow-[0px_0px_20px_rgba(0,0,0,0.10)] outline outline-1 outline-[#F0F0F0]
                                                min-w-[140px] sm:min-w-[160px]
                                            "
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <button
                                                className="w-full flex items-center hover:bg-zinc-50 transition-colors px-4 py-2.5 sm:px-5 sm:py-3 text-sm sm:text-base"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    openEditModal(ws);
                                                }}
                                            >
                                                <IconPencil className="w-4 h-4 sm:w-5 sm:h-5 mr-2 sm:mr-3" stroke={1.5} />
                                                {t.edit}
                                            </button>
                                            <button
                                                className="w-full flex items-center hover:bg-red-50 transition-colors px-4 py-2.5 sm:px-5 sm:py-3 text-sm sm:text-base text-[#EF4444]"
                                                onClick={(e) => openDeleteModal(ws, e)}
                                            >
                                                <IconTrash className="w-4 h-4 sm:w-5 sm:h-5 mr-2 sm:mr-3" stroke={1.5} />
                                                {t.delete}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Empty State */}
            {!loading && workspaces.length === 0 && !error && (
                <div 
                    className="
                        self-stretch flex flex-col justify-start items-center
                        mx-3 sm:mx-6 md:mx-12 lg:mx-16
                        px-4 sm:px-6 py-10 sm:py-12 md:py-16
                        bg-[#FCFCFC] rounded-xl outline outline-1 outline-[#F0F0F0]
                    "
                >
                    <div 
                        className="flex flex-col justify-start items-center gap-4 sm:gap-6"
                    >
                        {/* Icon */}
                        <svg 
                            xmlns="http://www.w3.org/2000/svg" 
                            width="50" 
                            height="48" 
                            viewBox="0 0 50 48" 
                            fill="none"
                            className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24"
                        >
                            <path d="M25 0C25.663 0.000141594 26.2988 0.263627 26.7675 0.7325L31.0375 5H42.5C44.413 4.99989 46.2538 5.73081 47.6456 7.04321C49.0375 8.35561 49.8753 10.1503 49.9875 12.06L50 12.5V30C50 31.9891 49.2098 33.8968 47.8033 35.3033C46.3968 36.7098 44.4891 37.5 42.5 37.5H40V40C40 41.9891 39.2098 43.8968 37.8033 45.3033C36.3968 46.7098 34.4891 47.5 32.5 47.5H7.5C5.51088 47.5 3.60322 46.7098 2.1967 45.3033C0.790177 43.8968 0 41.9891 0 40V17.5C0 15.5109 0.790177 13.6032 2.1967 12.1967C3.60322 10.7902 5.51088 10 7.5 10H10V7.5C10 5.51088 10.7902 3.60322 12.1967 2.1967C13.6032 0.790177 15.5109 0 17.5 0H25ZM10 15H7.5C6.83696 15 6.20107 15.2634 5.73223 15.7322C5.26339 16.2011 5 16.837 5 17.5V40C5 40.663 5.26339 41.2989 5.73223 41.7678C6.20107 42.2366 6.83696 42.5 7.5 42.5H32.5C33.163 42.5 33.7989 42.2366 34.2678 41.7678C34.7366 41.2989 35 40.663 35 40V37.5H17.5C15.5109 37.5 13.6032 36.7098 12.1967 35.3033C10.7902 33.8968 10 31.9891 10 30V15Z" fill="#CDACFF"/>
                        </svg>

                        <div 
                            className="text-[#595959] text-[clamp(16px,4vw,18px)] font-medium text-center"
                        >
                            {t.emptyTitle}
                        </div>

                        <div 
                            className="text-[#8C8C8C] text-[clamp(14px,3.5vw,16px)] text-center px-4 sm:px-6"
                        >
                            {t.emptyCtaPrefix}{" "}
                            <span 
                                className="text-[var(--brand-primary)] underline cursor-pointer hover:opacity-80 transition-opacity"
                                onClick={handleOpenCreateModal}
                            >
                                {t.emptyCtaLink}
                            </span>{" "}
                            {t.emptyCtaSuffix}
                        </div>
                    </div>
                </div>
            )}

            {/* Error State */}
            {error && !showModal && (
                <div 
                    className="
                        self-stretch mx-3 sm:mx-6 md:mx-12 lg:mx-16
                        px-4 py-4 sm:py-5 bg-[#FEF2F2] rounded-xl
                        outline outline-1 outline-[#FECACA] text-[#DC2626] text-sm sm:text-base text-center
                    "
                >
                    ❌ {error}
                </div>
            )}

            {/* Modal */}
            {showModal && createPortal(
                <div 
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4 sm:p-6"
                    onClick={handleCloseModal}
                >
                    <div 
                        className="
                            workspace-modal-content inline-flex flex-col justify-start items-start w-full max-w-[480px] sm:max-w-[520px]
                            p-6 sm:p-8 bg-white rounded-2xl shadow-[0px_0px_20px_rgba(0,0,0,0.10)]
                            border border-[#D9D9D9] outline outline-[0.70px] outline-[#D9D9D9] outline-offset-[-0.70px]
                            gap-6 sm:gap-8 max-h-[90vh] overflow-y-auto
                        "
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div 
                            className="self-stretch inline-flex justify-start items-center flex-wrap gap-4 sm:gap-6"
                        >
                            <div 
                                className="flex-1 text-[#262626] text-[clamp(20px,5vw,24px)] font-semibold tracking-[-0.04em]"
                            >
                                {editing ? t.updateTitle : t.createTitle}
                            </div>
                            <button
                                className="relative flex items-center justify-center rounded-full
           hover:bg-gray-100 hover:opacity-70 transition-opacity"
                                style={{ width: 32, height: 32 }}
                                onClick={handleCloseModal}
                            >
                                <IconX
                                    className="w-6 h-6 sm:w-7 sm:h-7"
                                    style={{ color: '#BFBFBF' }}
                                    stroke={1.5}
                                />
                            </button>
                        </div>

                        <form 
                            className="self-stretch flex flex-col justify-start items-start gap-5 sm:gap-6"
                            onSubmit={editing ? handleUpdateWorkspace : handleCreateWorkspace}
                        >
                            {/* Name Input */}
                            <div 
                                className="self-stretch flex flex-col justify-start items-start gap-2 sm:gap-3"
                            >
                                <div className="self-stretch text-[#595959] text-sm sm:text-base font-medium">
                                    {t.nameLabel}{" "}
                                    <span className="text-[#D93C2E]">*</span>
                                </div>
                                <div 
                                    className="
                                        self-stretch inline-flex justify-start items-center h-11 sm:h-12
                                        px-3 sm:px-4 rounded-xl bg-white border border-[#D9D9D9]
                                        outline outline-[0.70px] outline-[#D9D9D9]
                                    "
                                >
                                    <input
                                        type="text"
                                        placeholder={t.namePlaceholder}
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        className="w-full border-none outline-none bg-transparent text-[#262626] text-sm sm:text-base"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Description Input */}
                            <div 
                                className="self-stretch flex flex-col justify-start items-start gap-2 sm:gap-3"
                            >
                                <div 
                                    className="self-stretch text-[#595959] text-sm sm:text-base font-medium"
                                >
                                    {t.descriptionLabel}
                                </div>
                                <div 
                                    className="
                                        self-stretch inline-flex justify-start items-start h-28 sm:h-32
                                        px-3 sm:px-4 py-3 rounded-xl bg-white border border-[#D9D9D9]
                                        outline outline-[0.70px] outline-[#D9D9D9]
                                    "
                                >
                                    <textarea
                                        placeholder={t.descriptionPlaceholder}
                                        value={form.description}
                                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                                        className="w-full h-full border-none outline-none bg-transparent resize-none text-[#262626] text-sm sm:text-base"
                                    />
                                </div>
                            </div>

                            {error && (
                                <p 
                                    className="text-[#D93C2E] text-sm sm:text-base"
                                >
                                    {error}
                                </p>
                            )}

                            {/* Actions */}
                            <div 
                                className="self-stretch inline-flex flex-col sm:flex-row justify-end items-center gap-3 sm:gap-4 mt-4 sm:mt-6"
                            >
                                <button
                                    type="button"
                                    className="
                                        flex-1 sm:flex-none flex justify-center items-center
                                        px-5 sm:px-6 py-3 rounded-xl bg-[#FCFCFC] border border-[#D9D9D9]
                                        text-[#595959] text-sm sm:text-base font-medium hover:bg-gray-100 transition-colors
                                    "
                                    onClick={handleCloseModal}
                                >
                                    {t.cancel}
                                </button>
                                <button
                                    type="submit"
                                    className="
                                        flex-1 sm:flex-none flex justify-center items-center
                                        px-5 sm:px-6 py-3 rounded-xl bg-[var(--brand-primary)] text-white
                                        text-sm sm:text-base font-medium hover:bg-purple-800 transition-colors
                                        disabled:opacity-50 disabled:cursor-not-allowed
                                    "
                                    disabled={creating || !form.name.trim()}
                                >
                                    {editing ? t.updateAction : creating ? t.creating : t.createAction}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
            {/* Delete Confirmation Modal */}
            <DeleteWorkspaceModal
                isOpen={deleteModalOpen}
                workspaceName={workspaceToDelete?.name || ""}
                onClose={handleCloseDeleteModal}
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
};

export default WorkspacesInterface;
