import React, { useEffect, useState } from "react";
import "./workspace.css";
import "../styles.css";
import {
    createWorkspace,
    listWorkspaces,
    selectWorkspace,
    WorkspaceIn
} from "../../api/workspaces";
import { Workspace } from "../../types";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import Header from "../Header";

const WorkspacesInterface: React.FC = () => {
    const { userId, isAuthenticated } = useKeycloakUser();

    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState({ name: "", description: "" });
    const [error, setError] = useState<string | null>(null);

    // Load workspaces only when authenticated + userId available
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
                client_id: "mindstate"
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

    const handleSelectWorkspace = async (id: string) => {
        try {
            await selectWorkspace("mindstate", id);
            alert(`Espace sélectionné : ${id}`);
        } catch (err: any) {
            alert(err.message || "Impossible de sélectionner cet espace");
        }
    };

    return (
        <div>
            {/* Page Header */}
            <div className="page-header">
                <h1>Espaces de Travail</h1>
                <p>Organisez vos projets et collaborez avec vos équipes</p>
            </div>

            {/* Create Workspace Button */}
            <button
                className="create-workspace-btn"
                onClick={() => setShowModal(true)}
            >
                + Créer un espace de travail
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

                        <h2>Créer un nouvel espace de travail</h2>

                        <form
                            className="create-workspace-form"
                            onSubmit={handleCreateWorkspace}
                        >
                            <div>
                                <label>Nom de l’espace *</label>
                                <input
                                    type="text"
                                    placeholder="Ex: Projet Marketing"
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({ ...form, name: e.target.value })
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
                                            description: e.target.value
                                        })
                                    }
                                />
                            </div>

                            {error && <p style={{ color: "red" }}>❌ {error}</p>}

                            <div className="create-workspace-actions">
                                <button
                                    className="create-workspace-submit"
                                    type="submit"
                                    disabled={creating || !userId}
                                >
                                    {creating ? "Création en cours..." : "Créer l’espace"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Loading */}
            {loading && <p style={{ textAlign: "center" }}>Chargement...</p>}

            {/* Error */}
            {error && !showModal && (
                <p style={{ color: "red", textAlign: "center" }}>❌ {error}</p>
            )}

            {/* Workspaces Grid */}
            <div className="workspaces-grid">
                {workspaces.map((ws) => (
                    <div
                        key={ws.id}
                        className="workspace-card"
                        onClick={() => handleSelectWorkspace(ws.id)}
                    >
                        <div className="workspace-header">
                            <div className="workspace-icon">{ws.icon || "🏢"}</div>
                            <div className="workspace-info">
                                <h3>{ws.name}</h3>
                                <div className="workspace-members">
                                    {ws.members ? `${ws.members} membres` : "0 membre"}
                                </div>
                            </div>
                        </div>

                        <p className="workspace-description">
                            {ws.description || "Aucune description."}
                        </p>

                        <div className="workspace-stats">
                            <div className="stat">
                                <span className="stat-number">{ws.documents || 0}</span>
                                <span className="stat-label">Documents</span>
                            </div>
                            <div className="stat">
                                <span className="stat-number">{ws.tasks || 0}</span>
                                <span className="stat-label">Tâches</span>
                            </div>
                            <div className="stat">
                                <span className="stat-number">{ws.agents || 0}</span>
                                <span className="stat-label">Agents</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default WorkspacesInterface;