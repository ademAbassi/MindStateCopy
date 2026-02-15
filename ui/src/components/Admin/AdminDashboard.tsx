import React, { useEffect, useState } from "react";
import "../styles.css";
import {
  AdminUpdateUserPayload,
  deleteUser,
  getUser,
  listUsers,
  provisionUser,
  updateUser,
  updateUserStatus
} from "../../api/users";
import type { User } from "../../types";
import { FaUserEdit, FaUserPlus } from "react-icons/fa";
import "./Admin.css";
import { Eye, Trash2 } from "lucide-react";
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

  // Edit user form state
  const [showEditForm, setShowEditForm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [selectedEditUserId, setSelectedEditUserId] = useState<string | null>(null);

  const roles: string[] = userProfile?.realm_access?.roles || [];
  const isAdmin = roles.includes("admin");
  const isSuperAdmin = roles.includes("super_admin");
  const canSeeAdmin = isAdmin || isSuperAdmin;

  // === AJOUT : Gestion de la langue ===
  const [currentLanguage, setCurrentLanguage] = useState(() => {
    return localStorage.getItem("selectedLanguage") || "Français";
  });

  const translations = {
    Français: {
      activeUsers: "Utilisateurs actifs",
      deployedAgents: "Agents déployés",
      automatedTasks: "Tâches automatisées",
      savedTime: "Temps économisé",
      recentUsers: "Utilisateurs récents",
      addUser: "Ajouter un utilisateur",
      loadingUsers: "Chargement des utilisateurs...",
      confirmDelete: "❗ Voulez-vous vraiment supprimer cet utilisateur ?",
      deleteError: "Erreur lors de la suppression de l'utilisateur.",
      viewDetails: "Voir détails",
      editUser: "Modifier l'utilisateur",
      deactivate: "Désactiver",
      activate: "Activer",
      statusActive: "Actif",
      statusInactive: "Inactif",
      lastConnection: "Dernière connexion",
      firstName: "Prénom *",
      lastName: "Nom *",
      email: "Email *",
      phone: "Téléphone *",
      password: "Mot de passe initial *",
      role: "Rôle *",
      userRole: "User",
      adminRole: "Admin",
      superAdminRole: "Super Admin",
      guestRole: "Invité",
      createUser: "Créer l’utilisateur",
      creating: "Création...",
      updateUser: "Mettre à jour l’utilisateur",
      updating: "Mise à jour...",
      cancel: "Annuler",
      name: "Nom",
      emailLabel: "Email",
      phoneLabel: "Téléphone",
      status: "Statut",
      userDetails: "Détails de l’utilisateur",
      close: "Fermer",
      newPassword: "Nouveau mot de passe (laisser vide pour ne pas changer)",
    },
    English: {
      activeUsers: "Active Users",
      deployedAgents: "Deployed Agents",
      automatedTasks: "Automated Tasks",
      savedTime: "Time Saved",
      recentUsers: "Recent Users",
      addUser: "Add User",
      loadingUsers: "Loading users...",
      confirmDelete: "❗ Are you sure you want to delete this user?",
      deleteError: "Error deleting user.",
      viewDetails: "View Details",
      editUser: "Edit User",
      deactivate: "Deactivate",
      activate: "Activate",
      statusActive: "Active",
      statusInactive: "Inactive",
      lastConnection: "Last Connection",
      firstName: "First Name *",
      lastName: "Last Name *",
      email: "Email *",
      phone: "Phone *",
      password: "Initial Password *",
      role: "Role *",
      userRole: "User",
      adminRole: "Admin",
      superAdminRole: "Super Admin",
      guestRole: "Guest",
      createUser: "Create User",
      creating: "Creating...",
      updateUser: "Update User",
      updating: "Updating...",
      cancel: "Cancel",
      name: "Name",
      emailLabel: "Email",
      phoneLabel: "Phone",
      status: "Status",
      userDetails: "User Details",
      close: "Close",
      newPassword: "New Password (leave blank to keep unchanged)",
    },
    Espagnol: {
      activeUsers: "Usuarios activos",
      deployedAgents: "Agentes desplegados",
      automatedTasks: "Tareas automatizadas",
      savedTime: "Tiempo ahorrado",
      recentUsers: "Usuarios recientes",
      addUser: "Agregar usuario",
      loadingUsers: "Cargando usuarios...",
      confirmDelete: "❗ ¿Realmente quieres eliminar este usuario?",
      deleteError: "Error al eliminar usuario.",
      viewDetails: "Ver detalles",
      editUser: "Editar usuario",
      deactivate: "Desactivar",
      activate: "Activar",
      statusActive: "Activo",
      statusInactive: "Inactivo",
      lastConnection: "Última conexión",
      firstName: "Nombre *",
      lastName: "Apellido *",
      email: "Correo *",
      phone: "Teléfono *",
      password: "Contraseña inicial *",
      role: "Rol *",
      userRole: "Usuario",
      adminRole: "Admin",
      superAdminRole: "Super Admin",
      guestRole: "Invitado",
      createUser: "Crear usuario",
      creating: "Creando...",
      updateUser: "Actualizar usuario",
      updating: "Actualizando...",
      cancel: "Cancelar",
      name: "Nombre",
      emailLabel: "Correo",
      phoneLabel: "Teléfono",
      status: "Estado",
      userDetails: "Detalles del usuario",
      close: "Cerrar",
      newPassword: "Nueva contraseña (dejar en blanco para no cambiar)",
    },
    Deutsch: {
      activeUsers: "Aktive Benutzer",
      deployedAgents: "Eingesetzte Agenten",
      automatedTasks: "Automatisierte Aufgaben",
      savedTime: "Gesparte Zeit",
      recentUsers: "Neueste Benutzer",
      addUser: "Benutzer hinzufügen",
      loadingUsers: "Benutzer laden...",
      confirmDelete: "❗ Möchten Sie diesen Benutzer wirklich löschen?",
      deleteError: "Fehler beim Löschen des Benutzers.",
      viewDetails: "Details anzeigen",
      editUser: "Benutzer bearbeiten",
      deactivate: "Deaktivieren",
      activate: "Aktivieren",
      statusActive: "Aktiv",
      statusInactive: "Inaktiv",
      lastConnection: "Letzte Verbindung",
      firstName: "Vorname *",
      lastName: "Nachname *",
      email: "E-Mail *",
      phone: "Telefon *",
      password: "Initiales Passwort *",
      role: "Rolle *",
      userRole: "Benutzer",
      adminRole: "Admin",
      superAdminRole: "Super Admin",
      guestRole: "Gast",
      createUser: "Benutzer erstellen",
      creating: "Erstelle...",
      updateUser: "Benutzer aktualisieren",
      updating: "Aktualisiere...",
      cancel: "Abbrechen",
      name: "Name",
      emailLabel: "E-Mail",
      phoneLabel: "Telefon",
      status: "Status",
      userDetails: "Benutzerdetails",
      close: "Schließen",
      newPassword: "Neues Passwort (leer lassen um unverändert zu lassen)",
    },
  };

  const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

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
    if (!window.confirm(t.confirmDelete)) {
      return;
    }

    try {
      await deleteUser(userId);
      await fetchUsers(); // refresh list
    } catch (err: any) {
      alert(t.deleteError);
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

      // Validation - similar to add user
      if (!form.first_name || !form.last_name || !form.email) {
        setError("Les champs Prénom, Nom et Email sont obligatoires.");
        setEditing(false);
        return;
      }

      const payload: AdminUpdateUserPayload = {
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

      // Reset form after successful update - similar to add user
      setForm({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        password: "",
        role: "user",
      });

      setShowEditForm(false);
      await fetchUsers();
    } catch (err: any) {
      setError(err.message || "Échec de la mise à jour de l'utilisateur.");
    } finally {
      setEditing(false);
    }
  };

  type CreateUserForm = Partial<User> & { password?: string; role?: string };
  const [form, setForm] = useState<CreateUserForm>({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    password: "",
    role: "user",
  });

  return (
    <div>
      {/* === Page Header === */}
      <div className="page-content">
        {/* === Stats === */}
        <div className="dashboard-grid">
          <div className="dashboard-card">
            <div className="card-header">
              <span className="card-title">{t.activeUsers}</span>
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
              <span className="card-title">{t.deployedAgents}</span>
              <div className="card-icon">🤖</div>
            </div>
            <div className="card-value">24</div>
            <div className="card-change positive">
              <span>+3 cette semaine</span>
            </div>
          </div>

          <div className="dashboard-card">
            <div className="card-header">
              <span className="card-title">{t.automatedTasks}</span>
              <div className="card-icon">⚡</div>
            </div>
            <div className="card-value">8 542</div>
            <div className="card-change positive">
              <span>+28% ce mois</span>
            </div>
          </div>

          <div className="dashboard-card">
            <div className="card-header">
              <span className="card-title">{t.savedTime}</span>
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
              {t.recentUsers}
            </h2>
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center gap-2 bg-[color:var(--primary-purple)] text-white px-5 py-2.5 rounded-xl font-semibold shadow-md hover:scale-105 transition-all duration-300"
            >
              <FaUserPlus />
              {t.addUser}
            </button>
          </div>

          {loading ? (
            <p>{t.loadingUsers}</p>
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
                      className="user-avatar-small bg-[color:var(--primary-purple)] text-white font-bold rounded-full w-10 h-10 flex items-center justify-center"
                    >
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
                      {user.status === "active" ? t.statusActive : t.statusInactive}
                    </span>

                    <button
                      onClick={() => handleEditUser(user.id)}
                      title={t.editUser}
                      className="p-2 rounded-md hover:bg-gray-100 transition"
                    >
                      <FaUserEdit className="text-[color:var(--primary-purple)]" />
                    </button>

                    <button
                      onClick={() => handleViewUser(user.id)}
                      title={t.viewDetails}
                      className="p-2 rounded-md hover:bg-gray-100 transition"
                    >
                      <Eye className="text-[color:var(--primary-purple)]" size={18} />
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
                      {user.status === "active" ? t.deactivate : t.activate}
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
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* === Add User Modal === */}
        {showForm && (
          <div className="m-5 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl p-8 w-full max-w-lg shadow-lg relative">
              <h3 className="text-xl font-bold mb-4 text-[color:var(--primary-purple)]">
                {t.addUser}
              </h3>

              <form className="create-workspace-form" onSubmit={handleCreateUser}>
                <div>
                  <label>{t.firstName}</label>
                  <input
                    type="text"
                    placeholder="Ex: Sarah"
                    value={form.first_name || ""}
                    onChange={(e) =>
                      setForm({ ...form, first_name: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label>{t.lastName}</label>
                  <input
                    type="text"
                    placeholder="Ex: Ahmed"
                    value={form.last_name || ""}
                    onChange={(e) =>
                      setForm({ ...form, last_name: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label>{t.email}</label>
                  <input
                    type="email"
                    placeholder="Ex: sarah@example.com"
                    value={form.email || ""}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                <div>
                  <label>{t.phone}</label>
                  <input
                    type="tel"
                    placeholder="Ex: +216 55 123 456"
                    value={form.phone || ""}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label>{t.password}</label>
                  <input
                    type="password"
                    placeholder="Mot de passe temporaire"
                    value={form.password || ""}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
                <div>
                  <label>{t.role}</label>
                  <select
                    value={form.role || "user"}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="guest">{t.guestRole}</option>
                    <option value="user">{t.userRole}</option>
                    <option value="admin">{t.adminRole}</option>
                    {isSuperAdmin && <option value="super_admin">{t.superAdminRole}</option>}
                  </select>
                </div>

                {error && <p style={{ color: "red" }}>❌ {error}</p>}

                <div className="create-workspace-actions flex justify-end gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300"
                  >
                    {t.cancel}
                  </button>

                  <button
                    className="create-workspace-submit bg-[color:var(--primary-purple)] text-white px-5 py-2 rounded-xl font-semibold hover:scale-105 transition"
                    type="submit"
                    disabled={creating}
                  >
                    {creating ? t.creating : t.createUser}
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
                {t.editUser}
              </h3>

              <form className="create-workspace-form" onSubmit={handleUpdateUser}>
                <div>
                  <label>{t.firstName}</label>
                  <input
                    type="text"
                    placeholder="Ex: Sarah"
                    value={form.first_name || ""}
                    onChange={(e) =>
                      setForm({ ...form, first_name: e.target.value })
                    }
                    required
                  />
                </div>

                <div>
                  <label>{t.lastName}</label>
                  <input
                    type="text"
                    placeholder="Ex: Ahmed"
                    value={form.last_name || ""}
                    onChange={(e) =>
                      setForm({ ...form, last_name: e.target.value })
                    }
                    required
                  />
                </div>

                <div>
                  <label>{t.email}</label>
                  <input
                    type="email"
                    placeholder="Ex: sarah@example.com"
                    value={form.email || ""}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label>{t.phone}</label>
                  <input
                    type="tel"
                    placeholder="Ex: +216 55 123 456"
                    value={form.phone || ""}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label>{t.newPassword}</label>
                  <input
                    type="password"
                    placeholder="Nouveau mot de passe"
                    value={form.password || ""}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {t.newPassword}
                  </p>
                </div>
                <div>
                  <label>{t.role}</label>
                  <select
                    value={form.role || "user"}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    required
                  >
                    <option value="guest">{t.guestRole}</option>
                    <option value="user">{t.userRole}</option>
                    <option value="admin">{t.adminRole}</option>
                    {isSuperAdmin && <option value="super_admin">{t.superAdminRole}</option>}
                  </select>
                </div>

                {error && <p className="text-red-500 text-sm mt-2">❌ {error}</p>}

                <div className="create-workspace-actions flex justify-end gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowEditForm(false);
                      // Reset form when canceling - similar to add user
                      setForm({
                        first_name: "",
                        last_name: "",
                        email: "",
                        phone: "",
                        password: "",
                        role: "user",
                      });
                    }}
                    className="px-5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 transition-colors"
                  >
                    {t.cancel}
                  </button>

                  <button
                    className="create-workspace-submit bg-[color:var(--primary-purple)] text-white px-5 py-2 rounded-xl font-semibold hover:scale-105 transition disabled:opacity-70 disabled:cursor-not-allowed"
                    type="submit"
                    disabled={editing}
                  >
                    {editing ? t.updating : t.updateUser}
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
                {t.userDetails}
              </h3>
              <p>
                <strong>{t.name} :</strong>{" "}
                {selectedUser.first_name} {selectedUser.last_name}
              </p>
              <p>
                <strong>{t.emailLabel} :</strong> {selectedUser.email}
              </p>
              <p>
                <strong>{t.phoneLabel} :</strong> {selectedUser.phone}
              </p>
              <p>
                <strong>{t.status} :</strong> {selectedUser.status}
              </p>
              <p>
                <strong>{t.lastConnection} :</strong>{" "}
                {selectedUser.last_connection || "—"}
              </p>

              <button
                onClick={() => setSelectedUser(null)}
                className="mt-6 px-5 py-2 rounded-xl bg-[color:var(--primary-purple)] text-white hover:scale-105 transition-all duration-200"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;