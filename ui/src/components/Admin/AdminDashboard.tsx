import React, { useEffect, useMemo, useRef, useState } from "react";
import "../styles.css";
import {
    AdminUpdateUserPayload,
    deleteUser,
    getUser,
    listUsers,
    provisionUser,
    updateUser,
    updateUserStatus,
} from "../../api/users";
import type { User } from "../../types";
import { FaUserEdit } from "react-icons/fa";
import "./Admin.css";
import {
    Eye,
    Trash2,
    Users,
    UserCheck,
    Monitor,
    Search,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    X,
    Plus,
    Pause,
    Play,
} from "lucide-react";
import keycloak from "../../auth/keycloak";
import { KeycloakTokenParsed } from "keycloak-js";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

const PURPLE = "var(--brand-primary, #C43A92)";
const ROWS_PER_PAGE = 10;

/* ────────────────────────────────────────────────────────
   Custom Dropdown Component
   ──────────────────────────────────────────────────────── */
interface DropdownOption {
    value: string;
    label: string;
}

interface CustomDropdownProps {
    value: string;
    options: DropdownOption[];
    onChange: (value: string) => void;
    className?: string;
    placeholder?: string;
    /** render inline like "Sort by: Newest" instead of a bordered input */
    inline?: boolean;
}

const CustomDropdown: React.FC<CustomDropdownProps> = ({
                                                           value,
                                                           options,
                                                           onChange,
                                                           className = "",
                                                           placeholder,
                                                           inline = false,
                                                       }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    // close on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const selectedLabel =
        options.find((o) => o.value === value)?.label ?? placeholder ?? "";

    if (inline) {
        return (
            <div ref={ref} className={`relative ${className}`}>
                <button
                    type="button"
                    onClick={() => setOpen(!open)}
                    className="flex items-center gap-1 text-sm text-gray-500 cursor-pointer hover:text-gray-700 transition"
                >
                    <span>Sort by :</span>
                    <span className="font-medium text-gray-800">{selectedLabel}</span>
                    <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
                </button>

                {open && (
                    <div className="custom-dropdown-menu absolute right-0 top-full mt-1 min-w-[140px] bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-50 animate-dropdown-in">
                        {options.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    value === opt.value
                                        ? "text-white font-semibold"
                                        : "text-gray-700 hover:text-white"
                                }`}
                                style={
                                    value === opt.value
                                        ? { backgroundColor: PURPLE }
                                        : undefined
                                }
                                onMouseEnter={(e) => {
                                    if (value !== opt.value) {
                                        (e.target as HTMLElement).style.backgroundColor = PURPLE;
                                    }
                                }}
                                onMouseLeave={(e) => {
                                    if (value !== opt.value) {
                                        (e.target as HTMLElement).style.backgroundColor = "";
                                        (e.target as HTMLElement).style.color = "";
                                    }
                                }}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    // Bordered dropdown (for modals)
    return (
        <div ref={ref} className={`relative ${className}`}>
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="admin-input flex items-center justify-between w-full text-left"
            >
        <span className={value ? "text-gray-800" : "text-gray-400"}>
          {selectedLabel || placeholder}
        </span>
                <ChevronDown size={16} className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>

            {open && (
                <div className="custom-dropdown-menu absolute left-0 right-0 bottom-full mb-1 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-50 max-h-48 overflow-y-auto animate-dropdown-in">
                    {options.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                                onChange(opt.value);
                                setOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                                value === opt.value
                                    ? "text-white font-semibold"
                                    : "text-gray-700 hover:text-white"
                            }`}
                            style={
                                value === opt.value
                                    ? { backgroundColor: PURPLE }
                                    : undefined
                            }
                            onMouseEnter={(e) => {
                                if (value !== opt.value) {
                                    (e.target as HTMLElement).style.backgroundColor = PURPLE;
                                    (e.target as HTMLElement).style.color = "#fff";
                                }
                            }}
                            onMouseLeave={(e) => {
                                if (value !== opt.value) {
                                    (e.target as HTMLElement).style.backgroundColor = "";
                                    (e.target as HTMLElement).style.color = "";
                                }
                            }}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

/* ────────────────────────────────────────────────────────
   AdminDashboard
   ──────────────────────────────────────────────────────── */
const AdminDashboard: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [userProfile, setUserProfile] = useState<KeycloakTokenParsed | null>(
        null
    );

    // Add user form state
    const [showForm, setShowForm] = useState(false);
    const [creating, setCreating] = useState(false);

    // Edit user form state
    const [showEditForm, setShowEditForm] = useState(false);
    const [editing, setEditing] = useState(false);
    const [selectedEditUserId, setSelectedEditUserId] = useState<string | null>(
        null
    );

    // Search, sort & pagination
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name">("newest");
    const [currentPage, setCurrentPage] = useState(1);

    const roles: string[] = userProfile?.realm_access?.roles || [];
    const isAdmin = roles.includes("admin");
    const isSuperAdmin = roles.includes("super_admin");
    const canSeeAdmin = isAdmin || isSuperAdmin;

    // === Language handling ===
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const translations = {
        Français: {
            hello: "Hello Admin",
            totalUsers: "Total Users",
            roleUsers: "Tâches automatisées",
            activeUsers: "Utilisateurs actifs",
            allUsers: "All Users",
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
            password: "Mot de passe *",
            role: "Rôle *",
            userRole: "User",
            adminRole: "Admin",
            superAdminRole: "Super Admin",
            guestRole: "Invité",
            createUser: "Enregistrer",
            creating: "Création...",
            updateUser: "Enregistrer",
            updating: "Mise à jour...",
            cancel: "Annuler",
            name: "Nom",
            emailLabel: "Email",
            phoneLabel: "Téléphone",
            status: "Statut",
            userDetails: "Détails de l'utilisateur",
            close: "Fermer",
            newPassword: "Nouveau mot de passe",
            searchPlaceholder: "Search",
            sortNewest: "Newest",
            sortOldest: "Oldest",
            sortName: "Name",
            thisMonth: "ce mois",
            colName: "Nom",
            colEmail: "Email",
            colPhone: "Téléphone",
            colLastConnection: "Dernière connexion",
            colRole: "Role",
            colStatus: "Status",
            colActions: "Actions",
            noUsers: "Aucun utilisateur trouvé.",
            userNameLabel: "Nom de l'utilisateur *",
            costsLimit: "Limite mensuelle (USD)",
        },
        English: {
            hello: "Hello Admin",
            totalUsers: "Total Users",
            roleUsers: "Automated Tasks",
            activeUsers: "Active Users",
            allUsers: "All Users",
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
            password: "Password *",
            role: "Role *",
            userRole: "User",
            adminRole: "Admin",
            superAdminRole: "Super Admin",
            guestRole: "Guest",
            createUser: "Save",
            creating: "Creating...",
            updateUser: "Save",
            updating: "Updating...",
            cancel: "Cancel",
            name: "Name",
            emailLabel: "Email",
            phoneLabel: "Phone",
            status: "Status",
            userDetails: "User Details",
            close: "Close",
            newPassword: "New Password",
            searchPlaceholder: "Search",
            sortNewest: "Newest",
            sortOldest: "Oldest",
            sortName: "Name",
            thisMonth: "this month",
            colName: "Name",
            colEmail: "Email",
            colPhone: "Phone",
            colLastConnection: "Last Connection",
            colRole: "Role",
            colStatus: "Status",
            colActions: "Actions",
            noUsers: "No users found.",
            userNameLabel: "User Name *",
            costsLimit: "Monthly Limit (USD)",
        },
        Espagnol: {
            hello: "Hola Admin",
            totalUsers: "Total de Usuarios",
            roleUsers: "Tareas automatizadas",
            activeUsers: "Usuarios activos",
            allUsers: "Todos los Usuarios",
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
            password: "Contraseña *",
            role: "Rol *",
            userRole: "Usuario",
            adminRole: "Admin",
            superAdminRole: "Super Admin",
            guestRole: "Invitado",
            createUser: "Guardar",
            creating: "Creando...",
            updateUser: "Guardar",
            updating: "Actualizando...",
            cancel: "Cancelar",
            name: "Nombre",
            emailLabel: "Correo",
            phoneLabel: "Teléfono",
            status: "Estado",
            userDetails: "Detalles del usuario",
            close: "Cerrar",
            newPassword: "Nueva contraseña",
            searchPlaceholder: "Buscar",
            sortNewest: "Más reciente",
            sortOldest: "Más antiguo",
            sortName: "Nombre",
            thisMonth: "este mes",
            colName: "Nombre",
            colEmail: "Correo",
            colPhone: "Teléfono",
            colLastConnection: "Última conexión",
            colRole: "Rol",
            colStatus: "Estado",
            colActions: "Acciones",
            noUsers: "No se encontraron usuarios.",
            userNameLabel: "Nombre del usuario *",
            costsLimit: "Límite mensual (USD)",
        },
        Deutsch: {
            hello: "Hallo Admin",
            totalUsers: "Gesamtbenutzer",
            roleUsers: "Automatisierte Aufgaben",
            activeUsers: "Aktive Benutzer",
            allUsers: "Alle Benutzer",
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
            password: "Passwort *",
            role: "Rolle *",
            userRole: "Benutzer",
            adminRole: "Admin",
            superAdminRole: "Super Admin",
            guestRole: "Gast",
            createUser: "Speichern",
            creating: "Erstelle...",
            updateUser: "Speichern",
            updating: "Aktualisiere...",
            cancel: "Abbrechen",
            name: "Name",
            emailLabel: "E-Mail",
            phoneLabel: "Telefon",
            status: "Status",
            userDetails: "Benutzerdetails",
            close: "Schließen",
            newPassword: "Neues Passwort",
            searchPlaceholder: "Suchen",
            sortNewest: "Neueste",
            sortOldest: "Älteste",
            sortName: "Name",
            thisMonth: "diesen Monat",
            colName: "Name",
            colEmail: "E-Mail",
            colPhone: "Telefon",
            colLastConnection: "Letzte Verbindung",
            colRole: "Rolle",
            colStatus: "Status",
            colActions: "Aktionen",
            noUsers: "Keine Benutzer gefunden.",
            userNameLabel: "Benutzername *",
            costsLimit: "Monatliches Limit (USD)",
        },
    };

    const t =
        translations[currentLanguage as keyof typeof translations] ||
        translations.Français;

    const selectedClientId = useMemo(() => {
        const params = new URLSearchParams(location.search);
        return (params.get("client_id") || "").trim();
    }, [location.search]);

    const selectedClientName = useMemo(() => {
        const params = new URLSearchParams(location.search);
        return (params.get("client_name") || "").trim();
    }, [location.search]);

    // === Derived stats ===
    const totalUsers = users.length;
    const roleUserCount = users.filter(
        (u) => (u.role || "user") === "user"
    ).length;
    const activeCount = users.filter((u) => u.status === "active").length;

    // === Dynamic monthly growth % ===
    const monthlyGrowthPct = useMemo(() => {
        const now = new Date();
        const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        const createdThisMonth = users.filter((u) => {
            if (!u.created_at) return false;
            const d = new Date(u.created_at);
            return d >= thisMonthStart;
        }).length;

        const createdLastMonth = users.filter((u) => {
            if (!u.created_at) return false;
            const d = new Date(u.created_at);
            return d >= lastMonthStart && d < thisMonthStart;
        }).length;

        if (createdLastMonth === 0) {
            return createdThisMonth > 0 ? 100 : 0;
        }

        return Math.round(
            ((createdThisMonth - createdLastMonth) / createdLastMonth) * 100
        );
    }, [users]);

    // === Filtered, sorted, paginated users ===
    const filteredUsers = useMemo(() => {
        let list = [...users];

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            list = list.filter(
                (u) =>
                    `${u.first_name} ${u.last_name}`.toLowerCase().includes(q) ||
                    u.email.toLowerCase().includes(q) ||
                    (u.phone || "").toLowerCase().includes(q) ||
                    (u.role || "").toLowerCase().includes(q)
            );
        }

        if (sortBy === "newest") {
            list.sort(
                (a, b) =>
                    new Date(b.last_connection || 0).getTime() -
                    new Date(a.last_connection || 0).getTime()
            );
        } else if (sortBy === "oldest") {
            list.sort(
                (a, b) =>
                    new Date(a.last_connection || 0).getTime() -
                    new Date(b.last_connection || 0).getTime()
            );
        } else if (sortBy === "name") {
            list.sort((a, b) =>
                `${a.first_name} ${a.last_name}`.localeCompare(
                    `${b.first_name} ${b.last_name}`
                )
            );
        }

        return list;
    }, [users, searchQuery, sortBy]);

    const totalPages = Math.max(
        1,
        Math.ceil(filteredUsers.length / ROWS_PER_PAGE)
    );
    const paginatedUsers = filteredUsers.slice(
        (currentPage - 1) * ROWS_PER_PAGE,
        currentPage * ROWS_PER_PAGE
    );

    // Reset to page 1 when search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);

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
        fetchUsers(selectedClientId || undefined);
    }, [selectedClientId]);

    const fetchUsers = async (clientId?: string) => {
        setLoading(true);
        setError(null);
        try {
            const data = await listUsers(clientId);
            console.log("Fetched users:", data);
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
            await fetchUsers(selectedClientId || undefined);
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
            const role = detail.role ?? "user";
            setForm({
                first_name: detail.first_name || "",
                last_name: detail.last_name || "",
                email: detail.email || "",
                phone: detail.phone || "",
                password: "",
                role,
                costs_limit: detail.costs_limit ?? 5,
            });
            setSelectedEditUserId(userId);
            setShowEditForm(true);
        } catch (err: any) {
            alert("Erreur lors du chargement des détails de l'utilisateur");
        }
    };

    const handleToggleStatus = async (
        userId: string | undefined,
        status?: string
    ) => {
        try {
            await updateUserStatus(
                userId,
                status === "active" ? "inactive" : "active"
            );
            await fetchUsers(selectedClientId || undefined);
        } catch {
            alert("Erreur lors de la mise à jour du statut");
        }
    };

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreating(true);
        setError(null);

        try {
            if (
                !form.first_name ||
                !form.last_name ||
                !form.email ||
                !form.phone ||
                !form.password ||
                !form.role
            ) {
                setError(
                    "Tous les champs sont obligatoires, y compris le mot de passe et le rôle."
                );
                setCreating(false);
                return;
            }
            console.log("Creating user with data:", form, "and client_id:", selectedClientId);
            await provisionUser({
                first_name: form.first_name,
                last_name: form.last_name,
                email: form.email,
                phone: form.phone,
                password: form.password,
                role: form.role,
                client_id: selectedClientId || undefined,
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
            await fetchUsers(selectedClientId || undefined);
            toast.success("Utilisateur créé avec succès.");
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
                costs_limit: form.costs_limit,
            };

            if (form.password) {
                payload.password = form.password;
            }

            await updateUser(selectedEditUserId, payload);

            setForm({
                first_name: "",
                last_name: "",
                email: "",
                phone: "",
                password: "",
                role: "user",
            });

            setShowEditForm(false);
            await fetchUsers(selectedClientId || undefined);
            toast.success("Utilisateur enregistré avec succès.");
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

    // Helper to format last_connection
    const formatLastConnection = (val?: string) => {
        if (!val) return "—";
        try {
            const d = new Date(val);
            const now = new Date();
            const diffH = Math.round(
                (now.getTime() - d.getTime()) / (1000 * 60 * 60)
            );
            if (diffH < 1) return "< 1 h";
            if (diffH < 24) return `hier ${diffH} h`;
            return d.toLocaleDateString();
        } catch {
            return val;
        }
    };

    // Pagination range helper
    const getPaginationRange = () => {
        const range: (number | "...")[] = [];
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) range.push(i);
        } else {
            range.push(1);
            if (currentPage > 3) range.push("...");
            const start = Math.max(2, currentPage - 1);
            const end = Math.min(totalPages - 1, currentPage + 1);
            for (let i = start; i <= end; i++) range.push(i);
            if (currentPage < totalPages - 2) range.push("...");
            range.push(totalPages);
        }
        return range;
    };

    // Role dropdown options
    const roleOptions: DropdownOption[] = [
        { value: "guest", label: t.guestRole },
        { value: "user", label: t.userRole },
        { value: "admin", label: t.adminRole },
        ...(isSuperAdmin
            ? [{ value: "super_admin", label: t.superAdminRole }]
            : []),
    ];

    const sortOptions: DropdownOption[] = [
        { value: "newest", label: t.sortNewest },
        { value: "oldest", label: t.sortOldest },
        { value: "name", label: t.sortName },
    ];

    // Avatar helper – shows profile image or initials fallback
    const UserAvatar: React.FC<{
        user: User;
        size?: "sm" | "md" | "lg";
        className?: string;
    }> = ({ user, size = "md", className = "" }) => {
        const sizeClasses = {
            sm: "w-6 h-6 text-[10px]",
            md: "w-10 h-10 text-sm",
            lg: "w-16 h-16 text-xl",
        };

        if (user.profile_image_url) {
            return (
                <img
                    src={user.profile_image_url}
                    alt={`${user.first_name} ${user.last_name}`}
                    className={`rounded-full object-cover ring-2 ring-white ${sizeClasses[size]} ${className}`}
                />
            );
        }

        return (
            <div
                className={`rounded-full flex items-center justify-center text-white font-bold ring-2 ring-white ${sizeClasses[size]} ${className}`}
                style={{ backgroundColor: PURPLE }}
            >
                {user.first_name?.[0]}
                {user.last_name?.[0]}
            </div>
        );
    };

    // ──────────────────────────── RENDER ────────────────────────────
    return (
        <div className="admin-dashboard-root min-h-screen bg-[#f4f2ff]/40 px-3 sm:px-6 py-6 sm:py-8 lg:px-10">
            {/* ── Header ── */}
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                        {t.hello}{" "}
                        <span role="img" aria-label="wave">
              👋
            </span>
                        ,
                    </h1>
                    {selectedClientId && (
                        <p className="mt-1 text-sm font-medium text-gray-600">
                            Client: <span className="text-gray-900">{selectedClientName || selectedClientId}</span>
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => navigate("/admin/access")}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all duration-200"
                        title="Contrôle des accès plateforme"
                    >
                        Accès plateforme
                    </button>
                    <button
                        onClick={() => navigate("/admin/audit")}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all duration-200"
                        title="Audit trail des actions agents"
                    >
                        Audit
                    </button>
                    <button
                        onClick={() => navigate("/admin/feedback")}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all duration-200"
                        title="Retours utilisateurs sur les réponses du chatbot"
                    >
                        Retours
                    </button>
                    <button
                        onClick={() => navigate("/admin/branding")}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all duration-200"
                        title="Branding & white-label"
                    >
                        Branding
                    </button>
                    <button
                        onClick={() => {
                            setError(null);
                            setForm({
                                first_name: "",
                                last_name: "",
                                email: "",
                                phone: "",
                                password: "",
                                role: "user",
                            });
                            setShowForm(true);
                        }}
                        className="flex items-center gap-2 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-xl hover:scale-[1.03] transition-all duration-200"
                        style={{ backgroundColor: PURPLE }}
                    >
                        <Plus size={18} />
                        {t.addUser}
                    </button>
                </div>
            </div>

            {/* ── Stat Cards ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-10">
                {/* Card 1 – Total Users */}
                <div className="stat-card bg-white rounded-2xl px-5 sm:px-7 py-5 sm:py-6 shadow-sm border border-gray-100 flex items-center gap-4 sm:gap-5 hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                    <div className="admin-card-icon flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-green-100">
                        <Users className="text-green-600 admin-card-icon-svg" />
                    </div>
                    <div>
                        <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">
                            {t.totalUsers}
                        </p>
                        <p className="text-3xl font-extrabold text-gray-900">
                            +{totalUsers}
                        </p>
                        <p
                            className={`text-xs font-medium mt-0.5 ${
                                monthlyGrowthPct >= 0 ? "text-green-500" : "text-red-500"
                            }`}
                        >
                            {monthlyGrowthPct >= 0 ? "↑" : "↓"} {Math.abs(monthlyGrowthPct)}%{" "}
                            {t.thisMonth}
                        </p>
                    </div>
                </div>

                {/* Card 2 – Users with role "user" */}
                <div className="stat-card bg-white rounded-2xl px-5 sm:px-7 py-5 sm:py-6 shadow-sm border border-gray-100 flex items-center gap-4 sm:gap-5 hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                    <div className="admin-card-icon flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-green-100">
                        <UserCheck className="text-green-600 admin-card-icon-svg" />
                    </div>
                    <div>
                        <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">
                            {t.roleUsers}
                        </p>
                        <p className="text-3xl font-extrabold text-gray-900">
                            +{roleUserCount}
                        </p>
                    </div>
                </div>

                {/* Card 3 – Active Users */}
                <div className="stat-card bg-white rounded-2xl px-5 sm:px-7 py-5 sm:py-6 shadow-sm border border-gray-100 flex items-center gap-4 sm:gap-5 hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                    <div className="admin-card-icon flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-green-100">
                        <Monitor className="text-green-600 admin-card-icon-svg" />
                    </div>
                    <div>
                        <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">
                            {t.activeUsers}
                        </p>
                        <p className="text-3xl font-extrabold text-gray-900">
                            {activeCount}
                        </p>
                        {(() => {
                            const activeUsers = users.filter((u) => u.status === "active");
                            const shown = activeUsers.slice(0, 8);
                            const remaining = activeUsers.length - 8;
                            return (
                                <div className="flex -space-x-2 mt-1">
                                    {shown.map((u, i) => (
                                        <UserAvatar key={i} user={u} size="sm" />
                                    ))}
                                    {remaining > 0 && (
                                        <div
                                            className="w-6 h-6 rounded-full text-[9px] flex items-center justify-center text-white font-bold ring-2 ring-white"
                                            style={{ backgroundColor: "#6b7280" }}
                                        >
                                            +{remaining}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                </div>
            </div>

            {/* ── Users Table Section ── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-6 lg:p-8">
                {/* Top bar */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <h2 className="text-xl font-bold text-gray-900">{t.allUsers}</h2>

                    <div className="flex items-center gap-3 flex-wrap mr-4 lg:mr-10">
                        {/* Search */}
                        <div className="relative">
                            <Search
                                size={16}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                type="text"
                                placeholder={t.searchPlaceholder}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 pr-4 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/30 focus:border-[var(--brand-primary)] transition w-44 sm:w-52"
                            />
                        </div>

                        {/* Sort */}
                        <CustomDropdown
                            value={sortBy}
                            options={sortOptions}
                            onChange={(v) => setSortBy(v as "newest" | "oldest" | "name")}
                            inline
                        />
                    </div>
                </div>

                {/* Table */}
                {loading ? (
                    <p className="text-gray-500 py-10 text-center">{t.loadingUsers}</p>
                ) : error && !showForm && !showEditForm ? (
                    <p className="text-red-500 py-10 text-center">{error}</p>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="admin-table w-full text-sm">
                                <thead>
                                <tr className="text-left text-gray-400 text-xs uppercase tracking-wider border-b border-gray-100">
                                    <th className="pb-3 pl-2 font-semibold">{t.colName}</th>
                                    <th className="pb-3 font-semibold">{t.colEmail}</th>
                                    <th className="pb-3 font-semibold">{t.colPhone}</th>
                                    <th className="pb-3 font-semibold">{t.colLastConnection}</th>
                                    <th className="pb-3 font-semibold">{t.colRole}</th>
                                    <th className="pb-3 font-semibold">{t.colStatus}</th>
                                    <th className="pb-3 font-semibold text-center">{t.colActions}</th>
                                </tr>
                                </thead>
                                <tbody>
                                {paginatedUsers.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="text-center py-10 text-gray-400">
                                            {t.noUsers}
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedUsers.map((user) => (
                                        <tr
                                            key={user.id}
                                            className="border-b border-gray-50 hover:bg-gray-50/60 transition"
                                        >
                                            <td className="py-4 pl-2 font-medium text-gray-800 whitespace-nowrap">
                                                {user.first_name} {user.last_name}
                                            </td>
                                            <td className="py-4 text-gray-600 whitespace-nowrap">
                                                {user.email}
                                            </td>
                                            <td className="py-4 text-gray-600 whitespace-nowrap">
                                                {user.phone || "—"}
                                            </td>
                                            <td className="py-4 text-gray-500 whitespace-nowrap">
                                                {formatLastConnection(user.last_connection)}
                                            </td>
                                            <td className="py-4 text-gray-600 whitespace-nowrap capitalize">
                                                {user.role || "user"}
                                            </td>
                                            <td className="py-4 whitespace-nowrap">
                          <span
                              className="inline-block text-xs font-semibold px-3 py-1 rounded"
                              style={
                                  user.status === "active"
                                      ? { backgroundColor: "#16C09861", color: "#008767" }
                                      : { backgroundColor: "#FFC5C5", color: "#DF0404" }
                              }
                          >
                            {user.status === "active" ? t.statusActive : t.statusInactive}
                          </span>
                                            </td>
                                            <td className="py-4">
                                                <div className="admin-actions flex items-center justify-center gap-1">
                                                    <button
                                                        onClick={() => handleViewUser(user.id)}
                                                        title={t.viewDetails}
                                                        className="admin-action-btn p-1.5 rounded-lg hover:bg-[#FFF7F0] transition"
                                                    >
                                                        <Eye className="admin-action-icon" style={{ color: PURPLE }} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleEditUser(user.id)}
                                                        title={t.editUser}
                                                        className="admin-action-btn p-1.5 rounded-lg hover:bg-[#FFF7F0] transition"
                                                    >
                                                        <FaUserEdit className="admin-action-icon" style={{ color: PURPLE }} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleToggleStatus(user.id, user.status || "inactive")}
                                                        title={user.status === "active" ? t.deactivate : t.activate}
                                                        className={`admin-action-btn p-1.5 rounded-lg transition ${
                                                            user.status === "active"
                                                                ? "hover:bg-red-50 text-red-500"
                                                                : "hover:bg-green-50 text-green-600"
                                                        }`}
                                                    >
                                                        {user.status === "active" ? (
                                                            <Pause className="admin-action-icon" />
                                                        ) : (
                                                            <Play className="admin-action-icon" />
                                                        )}
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteUser(user.id)}
                                                        title="Delete"
                                                        className="admin-action-btn p-1.5 rounded-lg hover:bg-red-50 text-red-400 hover:text-red-600 transition"
                                                    >
                                                        <Trash2 className="admin-action-icon" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {totalPages > 1 && (
                            <div className="flex items-center justify-center gap-1.5 mt-6">
                                <button
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    disabled={currentPage === 1}
                                    className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition"
                                >
                                    <ChevronLeft size={16} />
                                </button>

                                {getPaginationRange().map((item, idx) =>
                                        item === "..." ? (
                                            <span key={`dots-${idx}`} className="px-2 text-gray-400 text-sm">
                      …
                    </span>
                                        ) : (
                                            <button
                                                key={item}
                                                onClick={() => setCurrentPage(item as number)}
                                                className={`w-8 h-8 rounded-lg text-sm font-medium transition ${
                                                    currentPage === item
                                                        ? "text-white shadow"
                                                        : "text-gray-600 hover:bg-gray-100"
                                                }`}
                                                style={currentPage === item ? { backgroundColor: PURPLE } : undefined}
                                            >
                                                {item}
                                            </button>
                                        )
                                )}

                                <button
                                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    disabled={currentPage === totalPages}
                                    className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* ═══════════════════ ADD USER MODAL ═══════════════════ */}
            {showForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-md mx-4 shadow-2xl relative animate-modal-in">
                        <button
                            onClick={() => setShowForm(false)}
                            className="absolute top-4 right-4 p-1 rounded-full hover:bg-gray-100 transition"
                        >
                            <X size={20} className="text-gray-400" />
                        </button>

                        <div className="p-6">
                            <h3 className="text-base font-bold text-gray-900 mb-4">
                                {t.addUser}
                            </h3>

                            <form onSubmit={handleCreateUser} className="flex flex-col gap-3">
                                {/* Nom + Prénom */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.userNameLabel || t.lastName}
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Ex: Ahmed"
                                            value={form.last_name || ""}
                                            onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                                            className="admin-input"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.firstName}
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Ex: Sarah"
                                            value={form.first_name || ""}
                                            onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                                            className="admin-input"
                                        />
                                    </div>
                                </div>

                                {/* Email */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 mb-1">
                                        {t.email}
                                    </label>
                                    <input
                                        type="email"
                                        placeholder="Ex: sarah@example.com"
                                        value={form.email || ""}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                        className="admin-input"
                                    />
                                </div>

                                {/* Password + Phone */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.password}
                                        </label>
                                        <input
                                            type="password"
                                            placeholder="••••••••"
                                            value={form.password || ""}
                                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                                            className="admin-input"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.phone}
                                        </label>
                                        <input
                                            type="tel"
                                            placeholder="+216 55 123 456"
                                            value={form.phone || ""}
                                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                            className="admin-input"
                                        />
                                    </div>
                                </div>

                                {/* Role */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 mb-1">
                                        {t.role}
                                    </label>
                                    <CustomDropdown
                                        value={form.role || "user"}
                                        options={roleOptions}
                                        onChange={(v) => setForm({ ...form, role: v })}
                                    />
                                </div>

                                {error && <p className="text-red-500 text-xs">❌ {error}</p>}

                                <div className="flex items-center gap-3 mt-1 w-full">
                                    <button
                                        type="button"
                                        onClick={() => setShowForm(false)}
                                        className="flex-1 py-2 rounded-full border border-gray-300 text-gray-600 font-medium hover:bg-gray-50 transition text-center text-sm"
                                    >
                                        {t.cancel}
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={creating}
                                        className="flex-1 py-2 rounded-full text-white font-semibold shadow-md hover:shadow-lg hover:scale-[1.02] transition-all duration-200 disabled:opacity-60 text-center text-sm"
                                        style={{ backgroundColor: PURPLE }}
                                    >
                                        {creating ? t.creating : t.createUser}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* ═══════════════════ EDIT USER MODAL ═══════════════════ */}
            {showEditForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-md mx-4 shadow-2xl relative animate-modal-in">
                        <button
                            onClick={() => {
                                setShowEditForm(false);
                                setForm({ first_name: "", last_name: "", email: "", phone: "", password: "", role: "user" });
                            }}
                            className="absolute top-4 right-4 p-1 rounded-full hover:bg-gray-100 transition"
                        >
                            <X size={20} className="text-gray-400" />
                        </button>

                        <div className="p-6">
                            <h3 className="text-base font-bold text-gray-900 mb-4">
                                {t.editUser}
                            </h3>

                            <form onSubmit={handleUpdateUser} className="flex flex-col gap-3">

                                {/* Nom + Prénom */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.lastName}
                                        </label>
                                        <input
                                            type="text"
                                            value={form.last_name || ""}
                                            onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                                            required
                                            className="admin-input"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.firstName}
                                        </label>
                                        <input
                                            type="text"
                                            value={form.first_name || ""}
                                            onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                                            required
                                            className="admin-input"
                                        />
                                    </div>
                                </div>

                                {/* Email */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 mb-1">
                                        {t.email}
                                    </label>
                                    <input
                                        type="email"
                                        value={form.email || ""}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                        required
                                        className="admin-input"
                                    />
                                </div>

                                {/* Password + Téléphone */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.newPassword}
                                        </label>
                                        <input
                                            type="password"
                                            placeholder="••••••••"
                                            value={form.password || ""}
                                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                                            className="admin-input"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.phone}
                                        </label>
                                        <input
                                            type="tel"
                                            value={form.phone || ""}
                                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                            className="admin-input"
                                        />
                                    </div>
                                </div>

                                {/* Rôle + Limite mensuelle */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.role}
                                        </label>
                                        <CustomDropdown
                                            value={form.role || "user"}
                                            options={roleOptions}
                                            onChange={(v) => setForm({ ...form, role: v })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">
                                            {t.costsLimit}
                                        </label>
                                        <input
                                            type="number"
                                            step="0.5"
                                            min="0"
                                            value={form.costs_limit ?? 5}
                                            onChange={(e) =>
                                                setForm({ ...form, costs_limit: parseFloat(e.target.value) || 0 })
                                            }
                                            className="admin-input"
                                        />
                                    </div>
                                </div>

                                {error && <p className="text-red-500 text-xs">❌ {error}</p>}

                                <div className="flex items-center gap-3 mt-1 w-full">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowEditForm(false);
                                            setForm({ first_name: "", last_name: "", email: "", phone: "", password: "", role: "user" });
                                        }}
                                        className="flex-1 py-2 rounded-full border border-gray-300 text-gray-600 font-medium hover:bg-gray-50 transition text-center text-sm"
                                    >
                                        {t.cancel}
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={editing}
                                        className="flex-1 py-2 rounded-full text-white font-semibold shadow-md hover:shadow-lg hover:scale-[1.02] transition-all duration-200 disabled:opacity-60 text-center text-sm"
                                        style={{ backgroundColor: PURPLE }}
                                    >
                                        {editing ? t.updating : t.updateUser}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* ═══════════════════ VIEW USER MODAL ═══════════════════ */}
            {selectedUser && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-md mx-4 shadow-2xl relative animate-modal-in">
                        <button
                            onClick={() => setSelectedUser(null)}
                            className="absolute top-4 right-4 p-1 rounded-full hover:bg-gray-100 transition"
                        >
                            <X size={20} className="text-gray-400" />
                        </button>

                        <div className="p-8">
                            {/* Avatar */}
                            <div className="flex flex-col items-center mb-6">
                                <div className="mb-3">
                                    <UserAvatar user={selectedUser} size="lg" />
                                </div>
                                <h3 className="text-lg font-bold text-gray-900">
                                    {selectedUser.first_name} {selectedUser.last_name}
                                </h3>
                                <span
                                    className={`mt-1 text-xs font-semibold px-3 py-1 rounded-full ${
                                        selectedUser.status === "active"
                                            ? "bg-green-50 text-green-600 ring-1 ring-green-200"
                                            : "bg-red-50 text-red-500 ring-1 ring-red-200"
                                    }`}
                                >
                  {selectedUser.status === "active" ? t.statusActive : t.statusInactive}
                </span>
                            </div>

                            {/* Details */}
                            <div className="space-y-4 text-sm">
                                <div className="flex justify-between border-b border-gray-100 pb-2">
                                    <span className="text-gray-400 font-medium">{t.emailLabel}</span>
                                    <span className="text-gray-800">{selectedUser.email}</span>
                                </div>
                                <div className="flex justify-between border-b border-gray-100 pb-2">
                                    <span className="text-gray-400 font-medium">{t.phoneLabel}</span>
                                    <span className="text-gray-800">{selectedUser.phone || "—"}</span>
                                </div>
                                <div className="flex justify-between border-b border-gray-100 pb-2">
                                    <span className="text-gray-400 font-medium">{t.role}</span>
                                    <span className="text-gray-800 capitalize">{selectedUser.role || "user"}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-400 font-medium">{t.colLastConnection}</span>
                                    <span className="text-gray-800">
                    {formatLastConnection(selectedUser.last_connection)}
                  </span>
                                </div>
                            </div>

                            <button
                                onClick={() => setSelectedUser(null)}
                                className="mt-8 w-full py-2.5 rounded-full text-white font-semibold shadow-md hover:shadow-lg hover:scale-[1.01] transition-all duration-200"
                                style={{ backgroundColor: PURPLE }}
                            >
                                {t.close}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDashboard;
