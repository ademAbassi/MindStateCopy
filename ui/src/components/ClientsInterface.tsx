// src/components/Clients/ClientsInterface.tsx
import React, { useEffect, useState } from "react";
import "./Workspace/workspace.css"; // reuse the same styles
import "./styles.css";
import { useKeycloakUser } from "../auth/KeycloakProvider";
import { Pencil, Trash2 ,XCircle } from "lucide-react";
import { Client as ClientApiType } from "../types";
import {
    getClients,
    createClient,
    updateClient,
    deleteClient,
    ClientConfig,
} from "../api/clients";

const ClientsInterface: React.FC = () => {
    const { isAuthenticated } = useKeycloakUser();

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
            setError(err.message || "Impossible de charger les clients.");
        } finally {
            setLoading(false);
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
        if (!window.confirm("Voulez-vous vraiment supprimer ce client ?"))
            return;

        try {
            await deleteClient(id);
            setClients((prev) => prev.filter((c) => c.id !== id));
        } catch (err: any) {
            alert(err.message || "Erreur lors de la suppression.");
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
                <h1>Clients</h1>
                <p>Gérez vos clients et leurs couleurs associées</p>
            </div>

            {/* Create Client Button */}
            <button
                className="create-workspace-btn"
                onClick={openCreateModal}
            >
                + Créer un client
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
                                ? "Modifier le client"
                                : "Créer un nouveau client"}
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
                                <label>Nom du client *</label>
                                <input
                                    type="text"
                                    placeholder="Ex: Entreprise X"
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
                                <label>Couleur (prompt) *</label>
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
                                        placeholder="#4F46E5"
                                        value={form.prompt}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                prompt: e.target.value,
                                            })
                                        }
                                        style={{ flex: 1 }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label>ID de l’espace de travail (optionnel)</label>
                                <input
                                    type="text"
                                    placeholder="workspace_id lié à ce client"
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
                                <p style={{ color: "red" }}>❌ {error}</p>
                            )}

                            <div className="create-workspace-actions">
                                <button
                                    className="create-workspace-submit"
                                    type="submit"
                                    disabled={creating}
                                >
                                    {editing
                                        ? "Mettre à jour"
                                        : creating
                                        ? "Création en cours..."
                                        : "Créer le client"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Loading */}
            {loading && (
                <p style={{ textAlign: "center" }}>Chargement...</p>
            )}

            {/* Error */}
            {error && !showModal && (
                <p style={{ color: "red", textAlign: "center" }}>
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
                                        Couleur: {client.prompt}
                                    </div>
                                    {client.selected_workspace_id && (
                                        <div className="workspace-members">
                                            Workspace lié :{" "}
                                            {client.selected_workspace_id}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <p className="workspace-description">
                                Client configuré avec une couleur associée.
                            </p>

                            <div className="workspace-stats">
                                <div className="stat">
                                    <span className="stat-number">
                                        {client.projects ?? 0}
                                    </span>
                                    <span className="stat-label">
                                        Projets
                                    </span>
                                </div>
                                <div className="stat">
                                    <span className="stat-number">
                                        {client.users ?? 0}
                                    </span>
                                    <span className="stat-label">Utilisateurs</span>
                                </div>
                                <div className="stat">
                                    <span className="stat-number">
                                        {client.agents ?? 0}
                                    </span>
                                    <span className="stat-label">Agents</span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}

                {!loading && clients.length === 0 && (
                    <p style={{ marginTop: "1.5rem",marginLeft: "33.5rem", color: "#666" }}>
                        Aucun client trouvé. Créez-en un pour commencer !
                    </p>
                )}
            </div>
        </div>
    );
};

export default ClientsInterface;
