// src/components/Workspaces/WorkspacesInterface.tsx
import React, { useEffect, useState } from "react";
import "./workspace.css";
import "../styles.css";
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
            alert("Veuillez entrer un nom d’espace de travail.");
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
            await selectWorkspace(id); // optionnel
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
        <div>
            {/* Page Header */}
            <div className="page-header">
                <h1>Espaces de Travail</h1>
                <p>
                    Organisez vos projets et collaborez avec vos
                    équipes
                </p>
            </div>

            {/* Create Workspace Button */}
            <button
                className="create-workspace-btn"
                onClick={handleOpenCreateModal}
            >
                + Créer un espace de travail
            </button>

            {/* Modal */}
            {showModal && (
                <div className="create-workspace-overlay">
                    <div className="create-workspace-box">
                        <button
                            className="close-btn"
                            onClick={handleCloseModal}
                        >
                            ×
                        </button>

                        <h2>
                            {editing
                                ? "Modifier l’espace de travail"
                                : "Créer un nouvel espace"}
                        </h2>

                        <form
                            className="create-workspace-form"
                            onSubmit={
                                editing
                                    ? handleUpdateWorkspace
                                    : handleCreateWorkspace
                            }
                        >
                            <div>
                                <label>Nom de l’espace *</label>
                                <input
                                    type="text"
                                    placeholder="Ex: Projet Marketing"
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
                                <label>Description</label>
                                <textarea
                                    placeholder="Décrivez brièvement l’objectif..."
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            description: e.target.value,
                                        })
                                    }
                                />
                            </div>

                            {error && (
                                <p style={{ color: "red" }}>
                                    ❌ {error}
                                </p>
                            )}

                            <div className="create-workspace-actions">
                                <button
                                    className="create-workspace-submit"
                                    type="submit"
                                    disabled={creating || !userId}
                                >
                                    {editing
                                        ? "Mettre à jour"
                                        : creating
                                        ? "Création en cours..."
                                        : "Créer l’espace"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Loading */}
            {loading && (
                <p style={{ textAlign: "center" }}>
                    Chargement...
                </p>
            )}

            {/* Error */}
            {error && !showModal && (
                <p
                    style={{
                        color: "red",
                        textAlign: "center",
                    }}
                >
                    ❌ {error}
                </p>
            )}

            {/* Workspaces Grid */}
            <div className="workspaces-grid">
                {workspaces.map((ws) => (
                    <div key={ws.id} className="workspace-card">
                        <div className="workspace-actions">
                            <Pencil
                                className="action-icon edit-icon"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openEditModal(ws);
                                }}
                            />
                            <Trash2
                                className="action-icon delete-icon"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteWorkspace(ws.id);
                                }}
                            />
                        </div>

                        <div
                            onClick={() =>
                                handleOpenWorkspace(ws.id)
                            }
                        >
                            <div className="workspace-header">
                                <div className="workspace-icon">
                                    {ws.icon || "🏢"}
                                </div>
                                <div className="workspace-info">
                                    <h3>{ws.name}</h3>
                                    <div className="workspace-members">
                                        {ws.members
                                            ? `${ws.members} membres`
                                            : "0 membre"}
                                    </div>
                                </div>
                            </div>

                            <p className="workspace-description">
                                {ws.description ||
                                    "Aucune description."}
                            </p>

                            <div className="workspace-stats">
                                <div className="stat">
                                    <span className="stat-number">
                                        {ws.documents || 0}
                                    </span>
                                    <span className="stat-label">
                                        Documents
                                    </span>
                                </div>
                                <div className="stat">
                                    <span className="stat-number">
                                        {ws.tasks || 0}
                                    </span>
                                    <span className="stat-label">
                                        Tâches
                                    </span>
                                </div>
                                <div className="stat">
                                    <span className="stat-number">
                                        {ws.agents || 0}
                                    </span>
                                    <span className="stat-label">
                                        Agents
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default WorkspacesInterface;
