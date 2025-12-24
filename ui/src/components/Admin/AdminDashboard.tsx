import React, {useEffect, useState} from "react";
import "../styles.css";
import {deleteUser, getUser, listUsers, provisionUser, updateUser, updateUserStatus} from "../../api/users";
import type {User} from "../../types";
import {FaUserEdit, FaUserPlus} from "react-icons/fa";
import "./Admin.css";
import {Eye, Trash2} from "lucide-react";
import keycloak from "../../auth/keycloak";
import { KeycloakTokenParsed } from "keycloak-js";

const AdminDashboard: React.FC = () => {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [error, setError] = useState<string | null>(null);
     const [userProfile, setUserProfile] = useState<KeycloakTokenParsed | null>(null);
    // Add user form state
    const [showForm, setShowForm] = useState(false);
    const [creating, setCreating] = useState(false);
      const roles: string[] = userProfile?.realm_access?.roles || [];
  const isAdmin = roles.includes("admin");
  const isSuperAdmin = roles.includes("super_admin");
  const canSeeAdmin = isAdmin || isSuperAdmin;
  
      const getRole = () => {
    if (isSuperAdmin) return "Super Admin";
    if (isAdmin) return "Admin";
    return "Job title";
  };
    type CreateUserForm = Partial<User> & { password?: string, role?: string };
    const [form, setForm] = useState<CreateUserForm>({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        password: "",
        role: "user",
    });
    // Edit user form state
    const [showEditForm, setShowEditForm] = useState(false);
    const [editing, setEditing] = useState(false);
    const [selectedEditUserId, setSelectedEditUserId] = useState<string | null>(null);
      useEffect(() => {
    if (keycloak.tokenParsed) {
      setUserProfile(keycloak.tokenParsed);
    }
  }, []);
    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await listUsers();
            setUsers(data || []);
        } catch (err: any) {
            setError(err.message || "Erreur lors du chargement des utilisateurs.");
        } finally {
            setLoading(false);
        }
    };
    const handleDeleteUser = async (userId: string | undefined) => {
        if (!window.confirm("❗ Voulez-vous vraiment supprimer cet utilisateur ?")) {
            return;
        }

        try {
            await deleteUser(userId);
            await fetchUsers(); // refresh list
        } catch (err: any) {
            alert(err.message || "Erreur lors de la suppression de l'utilisateur.");
        }
    };
    const handleViewUser = async (userId: string | undefined) => {
        try {
            const detail = await getUser(userId);
            setSelectedUser(detail);
        } catch (err: any) {
            alert("Impossible de charger les détails de l'utilisateur");
        }
    };

    const handleEditUser = async (userId: string | undefined) => {
        if (!userId) return;
        try {
            const detail = await getUser(userId);
            console.log("User detail for edit:", detail);
            let role = detail.role ?? "user";
            setForm({
                first_name: detail.first_name || "",
                last_name: detail.last_name || "",
                email: detail.email || "",
                phone: detail.phone || "",
                password: "",
                role,
            });
            setSelectedEditUserId(userId);
            setShowEditForm(true);
        } catch (err: any) {
            alert("Erreur lors du chargement des détails de l'utilisateur");
        }
    };

    const handleToggleStatus = async (userId: string | undefined, status?: string) => {
        try {
            await updateUserStatus(userId, status === "active" ? "inactive" : "active");
            await fetchUsers();
        } catch {
            alert("Erreur lors de la mise à jour du statut");
        }
    };
    /*
     const handleCreateUser = async (e: React.FormEvent) => {
       e.preventDefault();
       setCreating(true);
       setError(null);
       try {
         if (!form.first_name || !form.last_name || !form.email || !form.phone) {
           setError("Tous les champs sont obligatoires.");
           setCreating(false);
           return;
         }
         const newUser = {
           ...form,
           status: "active",
         } as User;
         await createUser(newUser);
         setForm({ first_name: "", last_name: "", email: "", phone: "" });
         setShowForm(false);
         await fetchUsers();
       } catch (err: any) {
         setError(err.message || "Échec de la création de l'utilisateur.");
       } finally {
         setCreating(false);
       }
     };*/
    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreating(true);
        setError(null);

        try {
            if (!form.first_name || !form.last_name || !form.email || !form.phone || !form.password || !form.role) {
                setError("Tous les champs sont obligatoires, y compris le mot de passe et le rôle.");
                setCreating(false);
                return;
            }

            await provisionUser({
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                phone: form.phone,
                password: form.password,
                role: form.role,
            });

            setForm({
                first_name: "",
                last_name: "",
                email: "",
                phone: "",
                password: "",
                role: "user",
            });

            setShowForm(false);
            await fetchUsers();
        } catch (err: any) {
            setError(err.message || "Échec de la création de l'utilisateur.");
        } finally {
            setCreating(false);
        }
    };

    const handleUpdateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setEditing(true);
        setError(null);

        try {
            if (!selectedEditUserId) return;

            const payload = {
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                phone: form.phone,
                role: form.role,
            };

            if (form.password) {
                payload.password = form.password;
            }

            await updateUser(selectedEditUserId, payload);

            setShowEditForm(false);
            await fetchUsers();
        } catch (err: any) {
            setError(err.message || "Échec de la mise à jour de l'utilisateur.");
        } finally {
            setEditing(false);
        }
    };

    return (
        <div>

            {/* === Page Header === */}
          
            <div className="page-content">
                {/* === Stats === */}
                <div className="dashboard-grid">
                    <div className="dashboard-card">
                        <div className="card-header">
                            <span className="card-title">Utilisateurs actifs</span>
                            <div className="card-icon">👥</div>
                        </div>
                        <div className="card-value">
                            {users.filter((u) => u.status === "active").length}
                        </div>
                        <div className="card-change positive">
                            <span>+12% ce mois</span>
                        </div>
                    </div>

                    <div className="dashboard-card">
                        <div className="card-header">
                            <span className="card-title">Agents déployés</span>
                            <div className="card-icon">🤖</div>
                        </div>
                        <div className="card-value">24</div>
                        <div className="card-change positive">
                            <span>+3 cette semaine</span>
                        </div>
                    </div>

                    <div className="dashboard-card">
                        <div className="card-header">
                            <span className="card-title">Tâches automatisées</span>
                            <div className="card-icon">⚡</div>
                        </div>
                        <div className="card-value">8 542</div>
                        <div className="card-change positive">
                            <span>+28% ce mois</span>
                        </div>
                    </div>

                    <div className="dashboard-card">
                        <div className="card-header">
                            <span className="card-title">Temps économisé</span>
                            <div className="card-icon">⏱️</div>
                        </div>
                        <div className="card-value">342 h</div>
                        <div className="card-change positive">
                            <span>+18% ce mois</span>
                        </div>
                    </div>
                </div>

                {/* === Users Section === */}
                <div className="admin-section mt-10 bg-white rounded-2xl p-8 shadow-md border border-gray-100">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="section-title text-2xl font-bold">
                            Utilisateurs récents
                        </h2>
                        <button
                            onClick={() => setShowForm(true)}
                            className="flex items-center gap-2 bg-[color:var(--primary-purple)] text-white px-5 py-2.5 rounded-xl font-semibold shadow-md hover:scale-105 transition-all duration-300"
                        >
                            <FaUserPlus/>
                            Ajouter un utilisateur
                        </button>
                    </div>

                    {loading ? (
                        <p>Chargement des utilisateurs...</p>
                    ) : error ? (
                        <p className="text-red-500">{error}</p>
                    ) : (
                        <div className="user-list flex flex-col gap-4">
                            {users.map((user) => (
                                <div
                                    key={user.id}
                                    className="user-item flex items-center justify-between bg-[color:var(--bg-light)] px-4 py-3 rounded-xl hover:shadow-sm transition"
                                >
                                    <div className="flex items-center gap-3">
                                        <div
                                            className="user-avatar-small bg-[color:var(--primary-purple)] text-white font-bold rounded-full w-10 h-10 flex items-center justify-center">
                                            {`${user.first_name[0]}${user.last_name[0]}`.toUpperCase()}
                                        </div>
                                        <div className="user-info">
                                            <div className="user-name font-semibold">
                                                {user.first_name} {user.last_name}
                                            </div>
                                            <div className="user-role text-sm text-gray-500">
                                                {user.email}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4">
                  <span
                      className={`user-status text-sm font-semibold px-3 py-1 rounded-full ${
                          user.status === "active"
                              ? "bg-green-100 text-green-600"
                              : "bg-red-100 text-red-600"
                      }`}
                  >
                    {user.status === "active" ? "Actif" : "Inactif"}
                  </span>

                                        <button
                                            onClick={() => handleEditUser(user.id)}
                                            title="Modifier l'utilisateur"
                                            className="p-2 rounded-md hover:bg-gray-100 transition"
                                        >
                                            <FaUserEdit className="text-[color:var(--primary-purple)]"/>
                                        </button>

                                        <button
                                            onClick={() => handleViewUser(user.id)}
                                            title="Voir détails"
                                            className="p-2 rounded-md hover:bg-gray-100 transition"
                                        >
                                            <Eye className="text-[color:var(--primary-purple)]" size={18}/>
                                        </button>

                                        <button
                                            onClick={() =>
                                                handleToggleStatus(user.id, user.status || "inactive")
                                            }
                                            className={`text-sm px-3 py-1 rounded-md font-semibold ${
                                                user.status === "active"
                                                    ? "bg-red-500 text-white hover:bg-red-600"
                                                    : "bg-green-500 text-white hover:bg-green-600"
                                            }`}
                                        >
                                            {user.status === "active" ? "Désactiver" : "Activer"}
                                        </button>

                                        <button
                                            onClick={() => handleDeleteUser(user.id)}
                                            title="Supprimer l’utilisateur"
                                            className="
        p-2 rounded-lg transition-all duration-200
        text-red-500 hover:text-white 
        hover:bg-red-500 hover:shadow-md hover:scale-110
      "
                                        >
                                            <Trash2 size={18}/>
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* === Add User Modal === */}
                {showForm && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl p-8 w-full max-w-lg shadow-lg relative">
                            <h3 className="text-xl font-bold mb-4 text-[color:var(--primary-purple)]">
                                Ajouter un utilisateur
                            </h3>

                            <form className="create-workspace-form" onSubmit={handleCreateUser}>
                                <div>
                                    <label>Prénom *</label>
                                    <input
                                        type="text"
                                        placeholder="Ex: Sarah"
                                        value={form.first_name || ""}
                                        onChange={(e) =>
                                            setForm({...form, first_name: e.target.value})
                                        }
                                    />
                                </div>

                                <div>
                                    <label>Nom *</label>
                                    <input
                                        type="text"
                                        placeholder="Ex: Ahmed"
                                        value={form.last_name || ""}
                                        onChange={(e) =>
                                            setForm({...form, last_name: e.target.value})
                                        }
                                    />
                                </div>

                                <div>
                                    <label>Email *</label>
                                    <input
                                        type="email"
                                        placeholder="Ex: sarah@example.com"
                                        value={form.email || ""}
                                        onChange={(e) => setForm({...form, email: e.target.value})}
                                    />
                                </div>

                                <div>
                                    <label>Téléphone *</label>
                                    <input
                                        type="tel"
                                        placeholder="Ex: +216 55 123 456"
                                        value={form.phone || ""}
                                        onChange={(e) => setForm({...form, phone: e.target.value})}
                                    />
                                </div>
                                <div>
                                    <label>Mot de passe initial *</label>
                                    <input
                                        type="password"
                                        placeholder="Mot de passe temporaire"
                                        value={form.password || ""}
                                        onChange={(e) => setForm({...form, password: e.target.value})}
                                    />
                                </div>
                                <div>
                  <label>Rôle *</label>
                  <select
                    value={form.role || "user"}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                    {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                  </select>
                </div>

                                {error && <p style={{color: "red"}}>❌ {error}</p>}

                                <div className="create-workspace-actions flex justify-end gap-3 mt-4">
                                    <button
                                        type="button"
                                        onClick={() => setShowForm(false)}
                                        className="px-5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300"
                                    >
                                        Annuler
                                    </button>

                                    <button
                                        className="create-workspace-submit bg-[color:var(--primary-purple)] text-white px-5 py-2 rounded-xl font-semibold hover:scale-105 transition"
                                        type="submit"
                                        disabled={creating}
                                    >
                                        {creating ? "Création..." : "Créer l’utilisateur"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* === Edit User Modal === */}
                {showEditForm && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl p-8 w-full max-w-lg shadow-lg relative">
                            <h3 className="text-xl font-bold mb-4 text-[color:var(--primary-purple)]">
                                Modifier l'utilisateur
                            </h3>

                            <form className="create-workspace-form" onSubmit={handleUpdateUser}>
                                <div>
                                    <label>Prénom *</label>
                                    <input
                                        type="text"
                                        placeholder="Ex: Sarah"
                                        value={form.first_name || ""}
                                        onChange={(e) =>
                                            setForm({...form, first_name: e.target.value})
                                        }
                                    />
                                </div>

                                <div>
                                    <label>Nom *</label>
                                    <input
                                        type="text"
                                        placeholder="Ex: Ahmed"
                                        value={form.last_name || ""}
                                        onChange={(e) =>
                                            setForm({...form, last_name: e.target.value})
                                        }
                                    />
                                </div>

                                <div>
                                    <label>Email *</label>
                                    <input
                                        type="email"
                                        placeholder="Ex: sarah@example.com"
                                        value={form.email || ""}
                                        onChange={(e) => setForm({...form, email: e.target.value})}
                                    />
                                </div>

                                <div>
                                    <label>Téléphone *</label>
                                    <input
                                        type="tel"
                                        placeholder="Ex: +216 55 123 456"
                                        value={form.phone || ""}
                                        onChange={(e) => setForm({...form, phone: e.target.value})}
                                    />
                                </div>
                                <div>
                                    <label>Nouveau mot de passe (laisser vide pour ne pas changer)</label>
                                    <input
                                        type="password"
                                        placeholder="Nouveau mot de passe"
                                        value={form.password || ""}
                                        onChange={(e) => setForm({...form, password: e.target.value})}
                                    />
                                </div>
                                <div>
                  <label>Rôle *</label>
                  <select
                    value={form.role || "user"}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                    {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                  </select>
                </div>

                                {error && <p style={{color: "red"}}>❌ {error}</p>}

                                <div className="create-workspace-actions flex justify-end gap-3 mt-4">
                                    <button
                                        type="button"
                                        onClick={() => setShowEditForm(false)}
                                        className="px-5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300"
                                    >
                                        Annuler
                                    </button>

                                    <button
                                        className="create-workspace-submit bg-[color:var(--primary-purple)] text-white px-5 py-2 rounded-xl font-semibold hover:scale-105 transition"
                                        type="submit"
                                        disabled={editing}
                                    >
                                        {editing ? "Mise à jour..." : "Mettre à jour l’utilisateur"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* === View User Modal === */}
                {selectedUser && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-lg relative">
                            <h3 className="text-xl font-bold mb-4 text-[color:var(--primary-purple)]">
                                Détails de l’utilisateur
                            </h3>
                            <p>
                                <strong>Nom :</strong>{" "}
                                {selectedUser.first_name} {selectedUser.last_name}
                            </p>
                            <p>
                                <strong>Email :</strong> {selectedUser.email}
                            </p>
                            <p>
                                <strong>Téléphone :</strong> {selectedUser.phone}
                            </p>
                            <p>
                                <strong>Statut :</strong> {selectedUser.status}
                            </p>
                            <p>
                                <strong>Dernière connexion :</strong>{" "}
                                {selectedUser.last_connection || "—"}
                            </p>

                            <button
                                onClick={() => setSelectedUser(null)}
                                className="mt-6 px-5 py-2 rounded-xl bg-[color:var(--primary-purple)] text-white hover:scale-105 transition-all duration-200"
                            >
                                Fermer
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminDashboard;