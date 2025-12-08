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
import { Pencil, Trash2, FileText, Users, Plus, Check } from "lucide-react";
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
    const [selectedWorkspaces, setSelectedWorkspaces] = useState<Set<string>>(new Set());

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
            setSelectedWorkspaces((prev) => {
                const newSet = new Set(prev);
                newSet.delete(id);
                return newSet;
            });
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

    const toggleWorkspaceSelection = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setSelectedWorkspaces((prev) => {
            const newSet = new Set(prev);
            if (newSet.has(id)) {
                newSet.delete(id);
            } else {
                newSet.add(id);
            }
            return newSet;
        });
    };

    const formatDate = (date: Date) => {
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}-${month}-${year}`;
    };

    return (
        <div className="min-h-full bg-white p-6">
            {/* En-tête */}
            <div className="flex justify-between items-center mb-8">
                <h1 className="text-2xl font-semibold text-gray-900">
                    Espaces de travail
                </h1>
                
                {/* Bouton créer un espace */}
                <button
                    className="flex items-center justify-center gap-2
                               px-4 py-2.5 bg-purple-600 text-white rounded-lg
                               hover:bg-purple-700 transition-colors duration-200
                               text-sm font-medium"
                    onClick={handleOpenCreateModal}
                >
                    <Plus className="w-4 h-4" />
                    <span>Créer un nouvel espace</span>
                </button>
            </div>

            {/* Grid des workspaces avec dimensions exactes */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-7xl">
                {workspaces.map((ws) => (
                    <div
                        key={ws.id}
                        className="bg-white rounded-lg border border-gray-200 
                                   hover:border-purple-300 hover:shadow-sm
                                   transition-all duration-200 cursor-pointer relative
                                   /* Dimensions exactes : 318×105 */
                                   w-[318px] h-[105px]"
                    >
                        <div className="h-full p-6">
                            <div className="flex items-start h-full">
                                {/* Checkbox - padding left 12px */}
                                <div 
                                    className="flex-shrink-0 mr-3"
                                    onClick={(e) => toggleWorkspaceSelection(ws.id, e)}
                                >
                                    <div className={`
                                        w-4 h-4 rounded border flex items-center justify-center
                                        transition-all duration-150 mt-0.5
                                        ${selectedWorkspaces.has(ws.id) 
                                            ? 'bg-purple-600 border-purple-600' 
                                            : 'border-gray-300 hover:border-purple-400'}
                                    `}>
                                        {selectedWorkspaces.has(ws.id) && (
                                            <Check className="w-3 h-3 text-white" />
                                        )}
                                    </div>
                                </div>

                                {/* Contenu principal */}
                                <div 
                                    className="flex-1 min-w-0 h-full flex flex-col"
                                    onClick={() => handleOpenWorkspace(ws.id)}
                                >
                                    {/* Première ligne : Titre • Documents */}
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-sm font-medium text-gray-900 truncate">
                                            {ws.name}
                                        </span>
                                        <span className="text-gray-300 flex-shrink-0">•</span>
                                        <span className="text-xs text-gray-600 flex items-center gap-1 flex-shrink-0">
                                            <FileText className="w-3.5 h-3.5" />
                                            Documents
                                        </span>
                                        
                                        {/* Actions - position absolute top right */}
                                        <div className="ml-auto flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button
                                                className="p-1 text-gray-400 hover:text-blue-600 
                                                           hover:bg-blue-50 rounded"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    openEditModal(ws);
                                                }}
                                                title="Modifier"
                                            >
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                className="p-1 text-gray-400 hover:text-red-600 
                                                           hover:bg-red-50 rounded"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeleteWorkspace(ws.id);
                                                }}
                                                title="Supprimer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Deuxième ligne : Agents */}
                                    <div className="flex items-center gap-1 text-xs text-gray-600 mb-2">
                                        <Users className="w-3.5 h-3.5 text-gray-400" />
                                        <span>Agents: {ws.agents || 0}</span>
                                    </div>

                                    {/* Date en bas */}
                                    <div className="mt-auto text-xs text-gray-400">
                                        {formatDate(new Date())} 14:04
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Modal */}
            {showModal && createPortal(
                <div 
                    className="fixed inset-0 z-[9999] bg-black/40 flex items-center justify-center p-4"
                    onClick={handleCloseModal}
                >
                    <div 
                        className="bg-white rounded-lg shadow-xl w-full max-w-sm p-6 relative"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">
                            {editing ? "Modifier l'espace" : "Créer un nouvel espace"}
                        </h2>

                        <form 
                            className="space-y-4"
                            onSubmit={editing ? handleUpdateWorkspace : handleCreateWorkspace}
                        >
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Nom de l'espace *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Titre de l'espace de travail"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm
                                               focus:ring-2 focus:ring-purple-500 focus:border-purple-500
                                               outline-none"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Description
                                </label>
                                <textarea
                                    placeholder="Description (optionnelle)"
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm
                                               focus:ring-2 focus:ring-purple-500 focus:border-purple-500
                                               outline-none min-h-[80px] resize-none"
                                />
                            </div>

                            {error && <p className="text-red-500 text-sm">{error}</p>}

                            <div className="flex justify-end gap-3 pt-4">
                                <button
                                    type="button"
                                    className="px-4 py-2.5 text-gray-700 hover:text-gray-900 text-sm"
                                    onClick={handleCloseModal}
                                >
                                    Annuler
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2.5 bg-purple-600 text-white rounded-lg text-sm
                                               hover:bg-purple-700 font-medium
                                               disabled:opacity-50 disabled:cursor-not-allowed"
                                    disabled={creating || !form.name.trim()}
                                >
                                    {editing ? "Modifier" : creating ? "Création..." : "Créer"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* Loading */}
            {loading && (
                <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
                </div>
            )}

            {/* Empty State */}
            {!loading && workspaces.length === 0 && !error && (
                <div className="text-center py-16">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 mb-4">
                        <FileText className="w-8 h-8 text-gray-400" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900 mb-2">Aucun espace de travail</h3>
                    <p className="text-gray-500 text-sm mb-6">Commencez par créer votre premier espace</p>
                    <button
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-purple-600 text-white rounded-lg
                                   hover:bg-purple-700 transition-colors text-sm font-medium"
                        onClick={handleOpenCreateModal}
                    >
                        <Plus className="w-4 h-4" />
                        Créer un espace
                    </button>
                </div>
            )}

            {/* Error */}
            {error && !showModal && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 max-w-3xl mx-auto mt-4">
                    ❌ {error}
                </div>
            )}

            {/* Styles pour dimensions exactes */}
            <style>{`
                /* Dimensions exactes du workspace */
                .w-\[318px\] {
                    width: 318px;
                }
                .h-\[105px\] {
                    height: 105px;
                }
                
                /* Padding intérieur : 24px tout autour */
                .p-6 {
                    padding: 24px;
                }
                
                /* Border : 1px */
                .border {
                    border-width: 1px;
                }
                
                /* Checkbox à 12px du bord gauche */
                .mr-3 {
                    margin-right: 12px;
                }
                
                /* Grid gap : 24px */
                .gap-6 {
                    gap: 24px;
                }
                
                /* Texte avec taille spécifique */
                .text-sm {
                    font-size: 14px;
                    line-height: 1.4;
                }
                .text-xs {
                    font-size: 12px;
                    line-height: 1.3;
                }
                
                /* Icônes taille spécifique */
                .w-3\\.5 {
                    width: 14px;
                }
                .h-3\\.5 {
                    height: 14px;
                }
                .w-4 {
                    width: 16px;
                }
                .h-4 {
                    height: 16px;
                }
                .w-3 {
                    width: 12px;
                }
                .h-3 {
                    height: 12px;
                }
            `}</style>
        </div>
    );
};

export default WorkspacesInterface;