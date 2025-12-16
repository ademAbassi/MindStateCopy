// src/components/Workspaces/WorkspacesInterface.tsx
import React, { useEffect, useState } from "react";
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
    IconFiles,
    IconBrain,
    IconDotsVertical,
    IconPencil,
    IconTrash,
    IconX,
    IconFolderOpen,
} from "@tabler/icons-react";
import DeleteWorkspaceModal from "./Deleteworkspacemodal";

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

    const fetchWorkspaces = async () => {
        if (!userId) return;

        setLoading(true);
        setError(null);
        try {
            const data = await listWorkspaces(userId);
            setWorkspaces(data.workspaces || []);
        } catch (err: any) {
            setError(err.message || "Impossible de charger les espaces.");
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
            setError("Utilisateur non authentifié.");
            return;
        }

        if (!form.name.trim()) {
            alert("Veuillez entrer un nom d'espace de travail.");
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
            setError(err.message || "Erreur lors de la création.");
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
            className="w-full min-h-screen inline-flex flex-col justify-start items-center overflow-hidden"
            style={{
                padding: 24,
                background: 'white',
                borderRadius: 16,
                outline: '1px #F0F0F0 solid',
                outlineOffset: '-1px',
                gap: 32,
            }}
        >
            {/* Header */}
            <div 
                className="self-stretch flex flex-col justify-start items-start"
                style={{ padding: 12, gap: 12 }}
            >
                <div className="self-stretch inline-flex justify-between items-center">
                    <div 
                        style={{
                            color: 'black',
                            fontSize: 32,
                            fontFamily: 'Inter',
                            fontWeight: '600',
                            letterSpacing: '-0.04em',
                        }}
                    >
                        Espaces de travail
                    </div>
                    <button
                        className="flex justify-center items-center overflow-hidden"
                        style={{
                            paddingLeft: 16,
                            paddingRight: 16,
                            paddingTop: 12,
                            paddingBottom: 12,
                            background: '#7A1ECB',
                            borderRadius: 16,
                            gap: 10,
                        }}
                        onClick={handleOpenCreateModal}
                    >
                        <IconPlus className="w-5 h-5 text-white" stroke={2} />
                        <span 
                            style={{
                                color: 'white',
                                fontSize: 16,
                                fontFamily: 'Inter',
                                fontWeight: '600',
                            }}
                        >
                            Créer un nouvel espace
                        </span>
                    </button>
                </div>
            </div>

            {/* Loading */}
            {loading && (
                <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#7A1ECB]"></div>
                </div>
            )}

            {/* Workspaces Grid */}
            {!loading && workspaces.length > 0 && (
                <div 
                    className="self-stretch flex flex-wrap"
                    style={{ paddingLeft: 12, paddingRight: 12, gap: 12 }}
                >
                    {workspaces.map((ws) => (
                        <div
  key={ws.id}
  className="
    inline-flex justify-end items-start cursor-pointer
    outline outline-1 outline-[#F0F0F0] outline-offset-[-1px]
    hover:outline-[#7A1ECB]
    transition-all duration-200
  "
  style={{
    padding: 16,
    background: 'white',
    borderRadius: 12,
    gap: 16,
  }}
  onClick={() => handleOpenWorkspace(ws.id)}
>

                            {/* Content */}
                            <div 
                                className="inline-flex flex-col justify-start items-start"
                                style={{ gap: 12 }}
                            >
                                {/* Title */}
                                <div className="self-stretch inline-flex justify-start items-center" style={{ gap: 8 }}>
                                    <span 
                                        style={{
                                            color: '#525252',
                                            fontSize: 18,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                        }}
                                    >
                                        {ws.name}
                                    </span>
                                </div>

                                {/* Documents & Agents */}
                                <div className="inline-flex justify-start items-start" style={{ gap: 8 }}>
                                    {/* Documents */}
                                    <div 
                                        className="flex justify-start items-center"
                                        style={{
                                            maxWidth: 160,
                                            minWidth: 144,
                                            paddingTop: 8,
                                            paddingBottom: 8,
                                            gap: 6,
                                        }}
                                    >
                                        <IconFiles className="w-6 h-6 text-zinc-600" stroke={1.5} />
                                        <span 
                                            style={{
                                                color: '#525252',
                                                fontSize: 16,
                                                fontFamily: 'Inter',
                                                fontWeight: '500',
                                            }}
                                        >
                                            Documents
                                        </span>
                                        <span 
                                            style={{
                                                color: '#D4D4D4',
                                                fontSize: 16,
                                                fontFamily: 'Inter',
                                                fontWeight: '500',
                                            }}
                                        >
                                            {ws.documents ?? 0}
                                        </span>
                                    </div>

                                    {/* Agents */}
                                    <div 
                                        className="flex justify-start items-center"
                                        style={{
                                            maxWidth: 128,
                                            minWidth: 112,
                                            paddingTop: 8,
                                            paddingBottom: 8,
                                            gap: 6,
                                        }}
                                    >
                                        <IconBrain className="w-6 h-6 text-zinc-600" stroke={1.5} />
                                        <span 
                                            style={{
                                                color: '#525252',
                                                fontSize: 16,
                                                fontFamily: 'Inter',
                                                fontWeight: '500',
                                            }}
                                        >
                                            Agents
                                        </span>
                                        <span 
                                            style={{
                                                color: '#D4D4D4',
                                                fontSize: 16,
                                                fontFamily: 'Inter',
                                                fontWeight: '500',
                                            }}
                                        >
                                            {ws.agents_count ?? 0}
                                        </span>
                                    </div>
                                </div>

                                {/* Date */}
                                <div 
                                    className="self-stretch"
                                    style={{
                                        color: '#A3A3A3',
                                        fontSize: 14,
                                        fontFamily: 'Inter',
                                        fontWeight: '500',
                                    }}
                                >
                                    {formatDateTime(new Date(ws.updated_at || ws.created_at || new Date()))}
                                </div>
                            </div>

                            {/* Menu Button */}
                            <div className="relative">
                                <button
                                    className="w-6 h-6 flex items-center justify-center text-stone-300 
                                               hover:text-zinc-600 transition-colors"
                                    onClick={(e) => toggleMenu(ws.id, e)}
                                >
                                    <IconDotsVertical className="w-5 h-5" stroke={2} />
                                </button>

                                {/* Dropdown Menu */}
                                {openMenuId === ws.id && (
                                    <div 
                                        className="absolute right-0 top-8 z-50 bg-white py-1"
                                        style={{
                                            borderRadius: 12,
                                            boxShadow: '0px 0px 20px rgba(0, 0, 0, 0.10)',
                                            outline: '1px #F0F0F0 solid',
                                            minWidth: 140,
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <button
                                            className="w-full flex items-center hover:bg-zinc-50 transition-colors"
                                            style={{
                                                padding: '8px 16px',
                                                gap: 8,
                                                color: '#525252',
                                                fontSize: 14,
                                                fontFamily: 'Inter',
                                            }}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                openEditModal(ws);
                                            }}
                                        >
                                            <IconPencil className="w-4 h-4" stroke={1.5} />
                                            Modifier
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
    onClick={(e) => openDeleteModal(ws, e)}
>
    <IconTrash className="w-4 h-4" stroke={1.5} />
    Supprimer
</button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Empty State */}
            {!loading && workspaces.length === 0 && !error && (
                <div 
                    className="self-stretch flex flex-col justify-start items-center"
                    style={{
                        marginLeft: 12,
                        marginRight: 12,
                        paddingLeft: 12,
                        paddingRight: 12,
                        paddingTop: 24,
                        paddingBottom: 24,
                        background: '#FCFCFC',
                        borderRadius: 12,
                        outline: '1px #F0F0F0 solid',
                        gap: 24,
                    }}
                >
                    <div 
                        className="flex flex-col justify-start items-center"
                        style={{
                            paddingTop: 12,
                            paddingBottom: 12,
                            gap: 8,
                        }}
                    >
                        {/* Icon */}
                        <svg xmlns="http://www.w3.org/2000/svg" width="50" height="48" viewBox="0 0 50 48" fill="none">
  <path d="M25 0C25.663 0.000141594 26.2988 0.263627 26.7675 0.7325L31.0375 5H42.5C44.413 4.99989 46.2538 5.73081 47.6456 7.04321C49.0375 8.35561 49.8753 10.1503 49.9875 12.06L50 12.5V30C50 31.9891 49.2098 33.8968 47.8033 35.3033C46.3968 36.7098 44.4891 37.5 42.5 37.5H40V40C40 41.9891 39.2098 43.8968 37.8033 45.3033C36.3968 46.7098 34.4891 47.5 32.5 47.5H7.5C5.51088 47.5 3.60322 46.7098 2.1967 45.3033C0.790177 43.8968 0 41.9891 0 40V17.5C0 15.5109 0.790177 13.6032 2.1967 12.1967C3.60322 10.7902 5.51088 10 7.5 10H10V7.5C10 5.51088 10.7902 3.60322 12.1967 2.1967C13.6032 0.790177 15.5109 0 17.5 0H25ZM10 15H7.5C6.83696 15 6.20107 15.2634 5.73223 15.7322C5.26339 16.2011 5 16.837 5 17.5V40C5 40.663 5.26339 41.2989 5.73223 41.7678C6.20107 42.2366 6.83696 42.5 7.5 42.5H32.5C33.163 42.5 33.7989 42.2366 34.2678 41.7678C34.7366 41.2989 35 40.663 35 40V37.5H17.5C15.5109 37.5 13.6032 36.7098 12.1967 35.3033C10.7902 33.8968 10 31.9891 10 30V15Z" fill="#CDACFF"/>
</svg>

                        {/* Title */}
                        <div 
                            style={{
                                color: '#595959',
                                fontSize: 18,
                                fontFamily: 'Inter',
                                fontWeight: '500',
                            }}
                        >
                            Il n'y a pas un espace de travail à afficher !
                        </div>

                        {/* Description with clickable link */}
                        <div style={{ textAlign: 'center' }}>
                            <span 
                                style={{
                                    color: '#8C8C8C',
                                    fontSize: 16,
                                    fontFamily: 'Inter',
                                    fontWeight: '500',
                                }}
                            >
                                Commencez et{' '}
                            </span>
                            <span 
                                className="cursor-pointer hover:opacity-80 transition-opacity"
                                style={{
                                    color: '#7A1ECB',
                                    fontSize: 16,
                                    fontFamily: 'Inter',
                                    fontWeight: '500',
                                    textDecoration: 'underline',
                                }}
                                onClick={handleOpenCreateModal}
                            >
                                créez votre premier espace
                            </span>
                            <span 
                                style={{
                                    color: '#8C8C8C',
                                    fontSize: 16,
                                    fontFamily: 'Inter',
                                    fontWeight: '500',
                                }}
                            >
                                {' '}pour organiser votre travail et vos agents
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Error State */}
            {error && !showModal && (
                <div 
                    className="self-stretch"
                    style={{
                        marginLeft: 12,
                        marginRight: 12,
                        padding: 16,
                        background: '#FEF2F2',
                        borderRadius: 12,
                        outline: '1px #FECACA solid',
                        color: '#DC2626',
                        fontSize: 14,
                        fontFamily: 'Inter',
                    }}
                >
                    ❌ {error}
                </div>
            )}

            {/* Modal */}
            {showModal && createPortal(
                <div 
                    className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
                    style={{ background: 'rgba(0, 0, 0, 0.40)' }}
                    onClick={handleCloseModal}
                >
                    <div 
                        className="inline-flex flex-col justify-start items-start"
                        style={{
                            width: 480,
                            paddingLeft: 24,
                            paddingRight: 24,
                            paddingTop: 20,
                            paddingBottom: 20,
                            background: 'white',
                            boxShadow: '0px 0px 20px rgba(0, 0, 0, 0.10)',
                            borderRadius: 16,
                            outline: '0.70px #D9D9D9 solid',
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
                                    color: '#262626',
                                    fontSize: 24,
                                    fontFamily: 'Inter',
                                    fontWeight: '600',
                                    letterSpacing: '-0.04em',
                                }}
                            >
                                {editing ? "Modifier l'espace" : "Créer un nouvel espace"}
                            </div>
                            <button
                                className="relative overflow-hidden hover:opacity-70 transition-opacity"
                                style={{ width: 24, height: 24 }}
                                onClick={handleCloseModal}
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
                            onSubmit={editing ? handleUpdateWorkspace : handleCreateWorkspace}
                        >
                            {/* Name Input */}
                            <div 
                                className="self-stretch flex flex-col justify-start items-start"
                                style={{ gap: 12 }}
                            >
                                <div className="self-stretch">
                                    <span 
                                        style={{
                                            color: '#595959',
                                            fontSize: 14,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '18.2px',
                                        }}
                                    >
                                        Nom de l'espace de travail{' '}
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
                                        background: 'white',
                                        borderRadius: 12,
                                        outline: '0.70px #D9D9D9 solid',
                                        gap: 8,
                                    }}
                                >
                                    <input
                                        type="text"
                                        placeholder="Ex: Projet Marketing"
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        className="w-full border-none outline-none bg-transparent"
                                        style={{
                                            color: '#262626',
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
                                        color: '#595959',
                                        fontSize: 14,
                                        fontFamily: 'Inter',
                                        fontWeight: '500',
                                        lineHeight: '18.2px',
                                    }}
                                >
                                    Description
                                </div>
                                <div 
                                    className="self-stretch inline-flex justify-start items-start"
                                    style={{
                                        height: 120,
                                        paddingLeft: 8,
                                        paddingRight: 8,
                                        paddingTop: 12,
                                        paddingBottom: 12,
                                        background: 'white',
                                        borderRadius: 12,
                                        outline: '0.70px #D9D9D9 solid',
                                        gap: 8,
                                    }}
                                >
                                    <textarea
                                        placeholder="Décrire brièvement l'objectif..."
                                        value={form.description}
                                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                                        className="w-full h-full border-none outline-none bg-transparent resize-none"
                                        style={{
                                            color: '#262626',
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
                                        background: '#FCFCFC',
                                        borderRadius: 12,
                                        outline: '0.70px #D9D9D9 solid',
                                        outlineOffset: '-0.70px',
                                        gap: 8,
                                    }}
                                    onClick={handleCloseModal}
                                >
                                    <span 
                                        style={{
                                            color: '#595959',
                                            fontSize: 16,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                            lineHeight: '19.2px',
                                        }}
                                    >
                                        Annuler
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
                                    disabled={creating || !form.name.trim()}
                                >
                                    <span 
                                        style={{
                                            color: 'white',
                                            fontSize: 16,
                                            fontFamily: 'Inter',
                                            fontWeight: '500',
                                        }}
                                    >
                                        {editing ? "Modifier l'espace" : creating ? "Création..." : "Créer l'espace"}
                                    </span>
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