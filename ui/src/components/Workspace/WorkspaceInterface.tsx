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
import { Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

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

    const openEditModal = (ws: Workspace) => {
        setForm({ name: ws.name, description: ws.description || "" });
        setEditingId(ws.id);
        setEditing(true);
        setError(null);
        setShowModal(true);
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

    const handleDeleteWorkspace = async (id: string) => {
        if (!window.confirm("Voulez-vous vraiment supprimer cet espace ?"))
            return;

        try {
            await deleteWorkspace(id);
            setWorkspaces((prev) => prev.filter((w) => w.id !== id));
        } catch (err: any) {
            alert(err.message);
        }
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

    return (
        <div className="min-h-full bg-white">
            {/* Page Header */}
            <div className="text-center py-12 px-6">
                <h1 className="text-4xl font-extrabold text-gray-900 mb-3">
                    Espaces de Travail
                </h1>
                <p className="text-gray-600 text-lg">
                    Organisez vos projets et collaborez avec vos équipes
                </p>
            </div>

            {/* Create Workspace Button */}
            <button
                className="mx-auto mb-10 block bg-gradient-to-r from-purple-600 via-pink-500 to-purple-600 
                           text-white px-8 py-4 rounded-xl font-bold text-base
                           hover:-translate-y-0.5 hover:shadow-xl transition-all duration-300
                           shadow-lg"
                onClick={handleOpenCreateModal}
            >
                + Créer un espace de travail
            </button>

            {/* Modal Overlay - Rendered via Portal to cover ENTIRE page */}
            {showModal && createPortal(
                <div 
                    className="fixed inset-0 z-[9999] 
                               bg-gray-900/70 backdrop-blur-md
                               flex items-center justify-center 
                               overflow-y-auto p-6
                               animate-[fadeIn_0.3s_ease-in-out]"
                    onClick={handleCloseModal}
                >
                    {/* Modal Box */}
                    <div 
                        className="bg-white rounded-3xl shadow-2xl w-[90%] max-w-[700px] 
                                   p-10 md:p-12 relative
                                   animate-[slideDown_0.4s_ease-out]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Close Button */}
                        <button
                            className="absolute top-5 right-6 w-9 h-9 rounded-full 
                                       bg-gray-100 text-gray-500 text-xl
                                       hover:bg-purple-600 hover:text-white
                                       transition-all duration-200 flex items-center justify-center"
                            onClick={handleCloseModal}
                        >
                            ×
                        </button>

                        <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 mb-6">
                            {editing
                                ? "Modifier l'espace de travail"
                                : "Créer un nouvel espace"}
                        </h2>

                        <form
                            className="flex flex-col gap-6"
                            onSubmit={editing ? handleUpdateWorkspace : handleCreateWorkspace}
                        >
                            <div className="flex flex-col gap-2">
                                <label className="font-semibold text-gray-900">
                                    Nom de l'espace *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Ex: Projet Marketing"
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({ ...form, name: e.target.value })
                                    }
                                    className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl
                                               text-gray-900 bg-white text-base
                                               focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10
                                               outline-none transition-all duration-200"
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="font-semibold text-gray-900">
                                    Description
                                </label>
                                <textarea
                                    placeholder="Décrivez brièvement l'objectif..."
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm({ ...form, description: e.target.value })
                                    }
                                    className="w-full px-4 py-3.5 border-2 border-gray-200 rounded-xl
                                               text-gray-900 bg-white text-base resize-y min-h-[120px]
                                               focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10
                                               outline-none transition-all duration-200"
                                />
                            </div>

                            {error && (
                                <p className="text-red-500 text-sm">❌ {error}</p>
                            )}

                            <div className="flex justify-center mt-4">
                                <button
                                    className="bg-gradient-to-r from-purple-600 via-pink-500 to-purple-600
                                               text-white px-10 py-3.5 rounded-xl font-bold text-base
                                               hover:-translate-y-0.5 hover:shadow-xl
                                               transition-all duration-300 shadow-lg
                                               disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                                    type="submit"
                                    disabled={creating || !userId}
                                >
                                    {editing
                                        ? "Mettre à jour"
                                        : creating
                                        ? "Création en cours..."
                                        : "Créer l'espace"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* Loading */}
            {loading && (
                <p className="text-center text-gray-600 py-8">Chargement...</p>
            )}

            {/* Error */}
            {error && !showModal && (
                <p className="text-center text-red-500 py-4">❌ {error}</p>
            )}

            {/* Workspaces Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 
                            max-w-7xl mx-auto px-6 md:px-12 pb-20">
                {workspaces.map((ws) => (
                    <div
                        key={ws.id}
                        className="bg-white rounded-2xl p-8 shadow-md border-2 border-transparent
                                   hover:-translate-y-1 hover:shadow-xl hover:border-purple-500
                                   transition-all duration-300 cursor-pointer relative"
                    >
                        {/* Action Icons */}
                        <div className="absolute top-3 right-3 flex gap-2.5 z-10">
                            <Pencil
                                className="w-5 h-5 text-blue-500 opacity-70 
                                           hover:scale-110 hover:opacity-100 
                                           transition-all duration-200 cursor-pointer"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openEditModal(ws);
                                }}
                            />
                            <Trash2
                                className="w-5 h-5 text-red-500 opacity-70 
                                           hover:scale-110 hover:opacity-100 
                                           transition-all duration-200 cursor-pointer"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteWorkspace(ws.id);
                                }}
                            />
                        </div>

                        <div onClick={() => handleOpenWorkspace(ws.id)}>
                            {/* Header */}
                            <div className="flex items-center gap-4 mb-5">
                                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-purple-100 to-pink-100
                                                flex items-center justify-center text-3xl">
                                    {ws.icon || "🏢"}
                                </div>
                                <div>
                                    <h3 className="text-xl font-extrabold text-gray-900 mb-1">
                                        {ws.name}
                                    </h3>
                                    <div className="text-sm text-gray-500">
                                        {ws.members
                                            ? `${ws.members} membres`
                                            : "0 membre"}
                                    </div>
                                </div>
                            </div>

                            {/* Description */}
                            <p className="text-gray-500 text-[15px] leading-relaxed mb-5">
                                {ws.description || "Aucune description."}
                            </p>

                            {/* Stats */}
                            <div className="flex gap-5 pt-5 border-t border-gray-100">
                                <div className="flex-1 text-center">
                                    <span className="block text-2xl font-extrabold text-purple-600">
                                        {ws.documents || 0}
                                    </span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">
                                        Documents
                                    </span>
                                </div>
                                <div className="flex-1 text-center">
                                    <span className="block text-2xl font-extrabold text-purple-600">
                                        {ws.tasks || 0}
                                    </span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">
                                        Tâches
                                    </span>
                                </div>
                                <div className="flex-1 text-center">
                                    <span className="block text-2xl font-extrabold text-purple-600">
                                        {ws.agents || 0}
                                    </span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">
                                        Agents
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Custom keyframes for animations */}
            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes slideDown {
                    from { opacity: 0; transform: translateY(-20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
        </div>
    );
};

export default WorkspacesInterface;