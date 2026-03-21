import React, { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { BreadcrumbIcon, AddAgentIcon, AddDocumentIcon, ThreeDotsIcon } from "./WorkspaceDetail";
import { Workspace } from "../../types";
import { IconPencil, IconTrash, IconX } from "@tabler/icons-react";
import { updateWorkspace, deleteWorkspace, WorkspaceIn } from "../../api/workspaces";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import DeleteWorkspaceModal from "./Deleteworkspacemodal";

interface WorkspaceHeaderProps {
    workspace: Workspace | null;
    loadingWs: boolean;
    onNavigate: (path: string) => void;
    onTitleClick?: () => void;
    onAddAgent: () => void;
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
    onAddDocument,
    onFileChange,
    uploading,
    fileInputRef,
    onWorkspaceUpdated
}: WorkspaceHeaderProps) {
    const { userId } = useKeycloakUser();
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [form, setForm] = useState({ name: "", description: "" });
    const [error, setError] = useState<string | null>(null);
    const [updating, setUpdating] = useState(false);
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
        },
    };

    const t = useMemo(
        () => translations[currentLanguage as keyof typeof translations] || translations.Français,
        [currentLanguage]
    );

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = () => setOpenMenuId(null);
        if (openMenuId) {
            document.addEventListener("click", handleClickOutside);
            return () => document.removeEventListener("click", handleClickOutside);
        }
    }, [openMenuId]);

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

            // Mettre à jour le workspace dans le parent si la fonction est fournie
            if (onWorkspaceUpdated) {
                onWorkspaceUpdated(updated);
            }

            setEditModalOpen(false); // Toujours fermer le modal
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
            // Navigate back to workspaces list after deletion
            onNavigate("/workspaces");
        } catch (err: any) {
            alert(err.message);
        }
        setDeleteModalOpen(false);
    };

    const handleCloseEditModal = () => {
        setEditModalOpen(false);
        setError(null);
        // Reset form to current workspace values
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

    return (
        <>
            <div 
                style={{ 
                    display: "flex", 
                    justifyContent: "space-between", 
                    alignItems: "center", 
                    width: "100%", // Prend toute la largeur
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
                    <button
                        onClick={onAddAgent}
                        style={{
                            display: "flex",
                            padding: "12px 20px",
                            justifyContent: "center",
                            alignItems: "center",
                            gap: 8,
                            borderRadius: 32,
                            background: "#7C3AED",
                            border: "none",
                            color: "#FFF",
                            fontSize: 16,
                            fontWeight: 600,
                            cursor: "pointer",
                        }}
                        className="hover:bg-purple-800 transition-colors"
                    >
                        <AddAgentIcon />
                        {t.addAgent}
                    </button>
                    <button
                        onClick={onAddDocument}
                        disabled={uploading}
                        style={{
                            display: "flex",
                            padding: "12px 20px",
                            justifyContent: "center",
                            alignItems: "center",
                            gap: 8,
                            borderRadius: 32,
                            background: "var(--app-hover, #FAFAFA)",
                            border: "1px solid var(--app-border, #D9D9D9)",
                            color: "var(--app-text, #454545)",
                            fontSize: 16,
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

            {/* Edit Modal */}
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
                        {/* Modal Header */}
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
                            {/* Name Input */}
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

                            {/* Description Input */}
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

                            {/* Actions */}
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
                                        background: '#7A1ECB',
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
