import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useKeycloakUser } from "../auth/KeycloakProvider";
import { Client as ClientApiType, LLM, Workspace } from "../types";
import { getDefaultLLM, getLLMs, setDefaultLLM } from "../api/llms";
import toast from "react-hot-toast";
import {
  ClientConfig,
  createClient,
  deleteClient,
  getClients,
  updateClient,
} from "../api/clients";
import { listWorkspaces } from "../api/workspaces";
import { useNavigate } from "react-router-dom";

const PAGE_SIZE = 7;
const DEFAULT_CLIENT_COLOR = "#C43A92";
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

const normalizeClientColor = (value?: string | null) => {
  if (!value) return DEFAULT_CLIENT_COLOR;
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  return trimmed.match(/#(?:[0-9a-fA-F]{3}){1,2}/)?.[0] || DEFAULT_CLIENT_COLOR;
};

const ChatGPTLogo = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    fill="currentColor"
    className={className}
    viewBox="0 0 16 16"
    aria-hidden="true"
  >
    <path d="M14.949 6.547a3.94 3.94 0 0 0-.348-3.273 4.11 4.11 0 0 0-4.4-1.934A4.1 4.1 0 0 0 8.423.2 4.15 4.15 0 0 0 6.305.086a4.1 4.1 0 0 0-1.891.948 4.04 4.04 0 0 0-1.158 1.753 4.1 4.1 0 0 0-1.563.679A4 4 0 0 0 .554 4.72a3.99 3.99 0 0 0 .502 4.731 3.94 3.94 0 0 0 .346 3.274 4.11 4.11 0 0 0 4.402 1.933c.382.425.852.764 1.377.995.526.231 1.095.35 1.67.346 1.78.002 3.358-1.132 3.901-2.804a4.1 4.1 0 0 0 1.563-.68 4 4 0 0 0 1.14-1.253 3.99 3.99 0 0 0-.506-4.716m-6.097 8.406a3.05 3.05 0 0 1-1.945-.694l.096-.054 3.23-1.838a.53.53 0 0 0 .265-.455v-4.49l1.366.778q.02.011.025.035v3.722c-.003 1.653-1.361 2.992-3.037 2.996m-6.53-2.75a2.95 2.95 0 0 1-.36-2.01l.095.057L5.29 12.09a.53.53 0 0 0 .527 0l3.949-2.246v1.555a.05.05 0 0 1-.022.041L6.473 13.3c-1.454.826-3.311.335-4.15-1.098m-.85-6.94A3.02 3.02 0 0 1 3.07 3.949v3.785a.51.51 0 0 0 .262.451l3.93 2.237-1.366.779a.05.05 0 0 1-.048 0L2.585 9.342a2.98 2.98 0 0 1-1.113-4.094zm11.216 2.571L8.747 5.576l1.362-.776a.05.05 0 0 1 .048 0l3.265 1.86a3 3 0 0 1 1.173 1.207 2.96 2.96 0 0 1-.27 3.2 3.05 3.05 0 0 1-1.36.997V8.279a.52.52 0 0 0-.276-.445m1.36-2.015-.097-.057-3.226-1.855a.53.53 0 0 0-.53 0L6.249 6.153V4.598a.04.04 0 0 1 .019-.04L9.533 2.7a3.07 3.07 0 0 1 3.257.139c.474.325.843.778 1.066 1.303.223.526.289 1.103.191 1.664zM5.503 8.575 4.139 7.8a.05.05 0 0 1-.026-.037V4.049c0-.57.166-1.127.476-1.607s.752-.864 1.275-1.105a3.08 3.08 0 0 1 3.234.41l-.096.054-3.23 1.838a.53.53 0 0 0-.265.455zm.742-1.577 1.758-1 1.762 1v2l-1.755 1-1.762-1z" />
  </svg>
);

const OpenAILogo = ({ className = "h-4 w-4" }: { className?: string }) => (
  <ChatGPTLogo className={className} />
);

const ClaudeLogo = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    fill="currentColor"
    className={className}
    viewBox="0 0 16 16"
    aria-hidden="true"
  >
    <path d="m3.127 10.604 3.135-1.76.053-.153-.053-.085H6.11l-.525-.032-1.791-.048-1.554-.065-1.505-.08-.38-.081L0 7.832l.036-.234.32-.214.455.04 1.009.069 1.513.105 1.097.064 1.626.17h.259l.036-.105-.089-.065-.068-.064-1.566-1.062-1.695-1.121-.887-.646-.48-.327-.243-.306-.104-.67.435-.48.585.04.15.04.593.456 1.267.981 1.654 1.218.242.202.097-.068.012-.049-.109-.181-.9-1.626-.96-1.655-.428-.686-.113-.411a2 2 0 0 1-.068-.484l.496-.674L4.446 0l.662.089.279.242.411.94.666 1.48 1.033 2.014.302.597.162.553.06.17h.105v-.097l.085-1.134.157-1.392.154-1.792.052-.504.25-.605.497-.327.387.186.319.456-.045.294-.19 1.23-.37 1.93-.243 1.29h.142l.161-.16.654-.868 1.097-1.372.484-.545.565-.601.363-.287h.686l.505.751-.226.775-.707.895-.585.759-.839 1.13-.524.904.048.072.125-.012 1.897-.403 1.024-.186 1.223-.21.553.258.06.263-.218.536-1.307.323-1.533.307-2.284.54-.028.02.032.04 1.029.098.44.024h1.077l2.005.15.525.346.315.424-.053.323-.807.411-3.631-.863-.872-.218h-.12v.073l.726.71 1.331 1.202 1.667 1.55.084.383-.214.302-.226-.032-1.464-1.101-.565-.497-1.28-1.077h-.084v.113l.295.432 1.557 2.34.08.718-.112.234-.404.141-.444-.08-.911-1.28-.94-1.44-.759-1.291-.093.053-.448 4.821-.21.246-.484.186-.403-.307-.214-.496.214-.98.258-1.28.21-1.016.19-1.263.112-.42-.008-.028-.092.012-.953 1.307-1.448 1.957-1.146 1.227-.274.109-.477-.247.045-.44.266-.39 1.586-2.018.956-1.25.617-.723-.004-.105h-.036l-4.212 2.736-.75.096-.324-.302.04-.496.154-.162 1.267-.871z" />
  </svg>
);

const GrokLogo = ({
  className = "h-4 w-4",
}: {
  className?: string;
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    fill="currentColor"
    className={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="m19.25 5.08-9.52 9.67 6.64-4.96c.33-.24.79-.15.95.23.82 1.99.45 4.39-1.17 6.03-1.63 1.64-3.89 2.01-5.96 1.18l-2.26 1.06c3.24 2.24 7.18 1.69 9.64-.8 1.95-1.97 2.56-4.66 1.99-7.09-.82-3.56.2-4.98 2.29-7.89L22 2.3zM9.72 14.75h.01zM8.35 15.96c-2.33-2.25-1.92-5.72.06-7.73 1.47-1.48 3.87-2.09 5.97-1.2l2.25-1.05c-.41-.3-.93-.62-1.52-.84a7.45 7.45 0 0 0-8.13 1.65c-2.11 2.14-2.78 5.42-1.63 8.22.85 2.09-.54 3.57-1.95 5.07-.5.53-1 1.06-1.4 1.62z" />
  </svg>
);

const getProviderLogo = (provider: string) => {
  const key = provider.toLowerCase();

  if (key === "openai") return <OpenAILogo className="h-4 w-4" />;
  if (key === "claude") return <ClaudeLogo className="h-4 w-4" />;
  if (key === "grok") return <GrokLogo className="h-4 w-4" />;

  return <ChatGPTLogo className="h-4 w-4" />;
};

const ClientsInterface: React.FC = () => {
  const { isAuthenticated, userId } = useKeycloakUser();
  const navigate = useNavigate();

  const [availableLLMs, setAvailableLLMs] = useState<LLM[]>([]);
  const [defaultModel, setDefaultModel] = useState<string>("");
  const [showLLMList, setShowLLMList] = useState<boolean>(false);
  const [openProvider, setOpenProvider] = useState<string | null>(null);
  const [hoveredProvider, setHoveredProvider] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);

  const [clients, setClients] = useState<ClientApiType[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const llmDropdownRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);

  const [form, setForm] = useState({
    name: "",
    prompt: DEFAULT_CLIENT_COLOR,
    selected_workspace_id: "",
  });

  const [currentLanguage, setCurrentLanguage] = useState(() => {
    return localStorage.getItem("selectedLanguage") || "Français";
  });

  const translations = {
    Français: {
      title: "Clients",
      description: "Gérez vos clients et leurs couleurs associées",
      createButton: "Ajouter un client",
      modalCreateTitle: "Créer un nouveau client",
      modalEditTitle: "Modifier le client",
      nameLabel: "Nom du client *",
      namePlaceholder: "Ex: Entreprise X",
      colorLabel: "Couleur (prompt) *",
      colorPlaceholder: "#4F46E5",
      workspaceLabel: "Espace de travail",
      workspaceDefaultOption: "Espace de travail par defaut",
      workspaceUnknown: "Espace introuvable",
      workspaceLoading: "Chargement des espaces...",
      createSubmit: "Créer le client",
      updateSubmit: "Mettre à jour",
      creating: "Création en cours...",
      loading: "Chargement...",
      errorLoad: "Impossible de charger les clients.",
      confirmDelete: "Voulez-vous vraiment supprimer ce client ?",
      deleteError: "Erreur lors de la suppression.",
      projects: "Projet",
      users: "Utilisateurs",
      agents: "Agents",
      selectModel: "Choisir le modèle global",
      edit: "Modifier",
      delete: "Supprimer",
      noModel: "Aucun modèle sélectionné",
      search: "Search",
      cancel: "Annuler",
      save: "Enregistrer les informations",
    },
    English: {
      title: "Clients",
      description: "Manage your clients and their associated colors",
      createButton: "Add client",
      modalCreateTitle: "Create a new client",
      modalEditTitle: "Edit client",
      nameLabel: "Client name *",
      namePlaceholder: "Ex: Company X",
      colorLabel: "Color (prompt) *",
      colorPlaceholder: "#4F46E5",
      workspaceLabel: "Workspace",
      workspaceDefaultOption: "Default workspace",
      workspaceUnknown: "Workspace not found",
      workspaceLoading: "Loading workspaces...",
      createSubmit: "Create client",
      updateSubmit: "Update",
      creating: "Creating...",
      loading: "Loading...",
      errorLoad: "Unable to load clients.",
      confirmDelete: "Are you sure you want to delete this client?",
      deleteError: "Error deleting client.",
      projects: "Project",
      users: "Users",
      agents: "Agents",
      selectModel: "Choose the global model",
      edit: "Edit",
      delete: "Delete",
      noModel: "No model selected",
      search: "Search",
      cancel: "Cancel",
      save: "Save information",
    },
    Espagnol: {
      title: "Clientes",
      description: "Gestiona tus clientes y sus colores asociados",
      createButton: "Añadir cliente",
      modalCreateTitle: "Crear un nuevo cliente",
      modalEditTitle: "Editar cliente",
      nameLabel: "Nombre del cliente *",
      namePlaceholder: "Ej: Empresa X",
      colorLabel: "Color (prompt) *",
      colorPlaceholder: "#4F46E5",
      workspaceLabel: "Espacio de trabajo",
      workspaceDefaultOption: "Espacio de trabajo predeterminado",
      workspaceUnknown: "Espacio no encontrado",
      workspaceLoading: "Cargando espacios...",
      createSubmit: "Crear cliente",
      updateSubmit: "Actualizar",
      creating: "Creando...",
      loading: "Cargando...",
      errorLoad: "No se pudieron cargar los clientes.",
      confirmDelete: "¿Realmente quieres eliminar este cliente?",
      deleteError: "Error al eliminar cliente.",
      projects: "Proyecto",
      users: "Usuarios",
      agents: "Agentes",
      selectModel: "Elija el modelo global",
      edit: "Editar",
      delete: "Eliminar",
      noModel: "Ningún modelo seleccionado",
      search: "Buscar",
      cancel: "Cancelar",
      save: "Guardar información",
    },
    Deutsch: {
      title: "Kunden",
      description: "Verwalten Sie Ihre Kunden und deren zugehörigen Farben",
      createButton: "Kunde hinzufügen",
      modalCreateTitle: "Neuen Kunden erstellen",
      modalEditTitle: "Kunden bearbeiten",
      nameLabel: "Kundenname *",
      namePlaceholder: "Beispiel: Unternehmen X",
      colorLabel: "Farbe (Prompt) *",
      colorPlaceholder: "#4F46E5",
      workspaceLabel: "Arbeitsbereich",
      workspaceDefaultOption: "Standard-Arbeitsbereich",
      workspaceUnknown: "Arbeitsbereich nicht gefunden",
      workspaceLoading: "Arbeitsbereiche werden geladen...",
      createSubmit: "Kunden erstellen",
      updateSubmit: "Aktualisieren",
      creating: "Erstelle...",
      loading: "Lade...",
      errorLoad: "Kunden konnten nicht geladen werden.",
      confirmDelete: "Möchten Sie diesen Kunden wirklich löschen?",
      deleteError: "Fehler beim Löschen des Kunden.",
      projects: "Projekt",
      users: "Benutzer",
      agents: "Agenten",
      selectModel: "Globales Modell wählen",
      edit: "Bearbeiten",
      delete: "Löschen",
      noModel: "Kein Modell ausgewählt",
      search: "Suchen",
      cancel: "Abbrechen",
      save: "Informationen speichern",
    },
  };

  const t =
    translations[currentLanguage as keyof typeof translations] ||
    translations.Français;

  useEffect(() => {
    const handleStorageChange = () => {
      const lang = localStorage.getItem("selectedLanguage") || "Français";
      setCurrentLanguage(lang);
    };

    window.addEventListener("storage", handleStorageChange);

    const interval = setInterval(() => {
      const lang = localStorage.getItem("selectedLanguage") || "Français";
      setCurrentLanguage((prev) => (lang !== prev ? lang : prev));
    }, 500);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        llmDropdownRef.current &&
        !llmDropdownRef.current.contains(target)
      ) {
        setShowLLMList(false);
        setOpenProvider(null);
        setHoveredProvider(null);
      }

      if (actionsRef.current && !actionsRef.current.contains(target)) {
        setOpenActionMenu(null);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const loadLLMs = async () => {
      try {
        if (!userId) return;

        const [llmsData, defaultLLMData] = await Promise.all([
          getLLMs(),
          getDefaultLLM("global", "global"),
        ]);

        setAvailableLLMs(llmsData?.llms || []);
        setDefaultModel(defaultLLMData?.id || "");
      } catch {
        setAvailableLLMs([]);
      }
    };

    loadLLMs();
  }, [userId]);

  useEffect(() => {
    const fetchWorkspaces = async () => {
      if (!isAuthenticated || !userId) return;

      setLoadingWorkspaces(true);
      try {
        const data = await listWorkspaces(userId);
        const wsList = Array.isArray(data) ? data : data?.workspaces || [];
        setWorkspaces(wsList);
      } catch {
        setWorkspaces([]);
      } finally {
        setLoadingWorkspaces(false);
      }
    };

    fetchWorkspaces();
  }, [isAuthenticated, userId]);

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
    } catch {
      setError(t.errorLoad);
    } finally {
      setLoading(false);
    }
  };

  const handleModelClick = async (modelId: string, modelName?: string) => {
    setDefaultModel(modelId);
    setError(null);

    try {
      await setDefaultLLM({
        scope: "global",
        scope_id: "global",
        model: modelId,
      });

      toast.success(`Default model set to ${modelName || modelId}`);
      setShowLLMList(false);
      setOpenProvider(null);
      setHoveredProvider(null);
    } catch (err: any) {
      const msg = err?.message || "Erreur lors de la mise à jour du modèle.";
      setError(msg);
      toast.error(msg);
    }
  };

  const openCreateModal = () => {
    setForm({
      name: "",
      prompt: DEFAULT_CLIENT_COLOR,
      selected_workspace_id: "",
    });
    setEditing(false);
    setEditingId(null);
    setShowModal(true);
  };

  const openEditModal = (client: ClientApiType) => {
    setForm({
      name: client.name,
      prompt: normalizeClientColor(client.prompt),
      selected_workspace_id: client.selected_workspace_id || "",
    });
    setEditingId(client.id);
    setEditing(true);
    setShowModal(true);
    setOpenActionMenu(null);
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.name.trim()) {
      alert("Veuillez entrer un nom de client.");
      return;
    }
    const color = normalizeClientColor(form.prompt);
    if (!HEX_COLOR_RE.test(color)) {
      setError("Veuillez saisir une couleur HEX valide, par exemple #C43A92.");
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const payload: ClientConfig = {
        name: form.name,
        prompt: color,
        selected_workspace_id: form.selected_workspace_id || undefined,
      };

      const newClient = await createClient(payload);
      setClients((prev) => [newClient, ...prev]);
      setForm({
        name: "",
        prompt: DEFAULT_CLIENT_COLOR,
        selected_workspace_id: "",
      });
      setShowModal(false);
      toast.success(`Client "${newClient.name}" créé avec succès.`);
    } catch (err: any) {
      setError(err?.message || "Erreur lors de la création du client.");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!editingId) return;

    try {
      const color = normalizeClientColor(form.prompt);
      if (!HEX_COLOR_RE.test(color)) {
        setError("Veuillez saisir une couleur HEX valide, par exemple #C43A92.");
        return;
      }

      const payload: ClientConfig = {
        name: form.name,
        prompt: color,
        selected_workspace_id: form.selected_workspace_id || undefined,
      };

      const updated = await updateClient(editingId, payload);

      setClients((prev) =>
        prev.map((c) => (c.id === editingId ? updated : c))
      );

      setShowModal(false);
      setEditing(false);
      setEditingId(null);
      toast.success(`Client "${updated.name}" enregistré avec succès.`);
    } catch (err: any) {
      alert(err?.message || "Erreur lors de la mise à jour.");
    }
  };

  const handleDeleteClient = async (id: string) => {
    if (!window.confirm(t.confirmDelete)) return;

    try {
      await deleteClient(id);
      setClients((prev) => prev.filter((c) => c.id !== id));
      setOpenActionMenu(null);
    } catch {
      alert(t.deleteError);
    }
  };

  const openClientAdminDashboard = (client: ClientApiType) => {
    const params = new URLSearchParams({
      client_id: client.id,
      client_name: client.name,
    });
    navigate(`/admin?${params.toString()}`);
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase()).join("") || "CL";
  };

  const groupedLLMs = useMemo<[string, LLM[]][]>(() => {
    const groups = {
      OpenAI: availableLLMs.filter((m) => {
        const id = (m.id || "").toLowerCase();
        const name = (m.name || "").toLowerCase();
        return (
          id.includes("gpt") ||
          name.includes("gpt") ||
          id.includes("openai") ||
          name.includes("openai")
        );
      }),
      Claude: availableLLMs.filter((m) => {
        const id = (m.id || "").toLowerCase();
        const name = (m.name || "").toLowerCase();
        return id.includes("claude") || name.includes("claude");
      }),
      Grok: availableLLMs.filter((m) => {
        const id = (m.id || "").toLowerCase();
        const name = (m.name || "").toLowerCase();
        return id.includes("grok") || name.includes("grok");
      }),
    };

    return Object.entries(groups).filter(([, models]) => models.length > 0);
  }, [availableLLMs]);

  const activeProvider =
    hoveredProvider || openProvider || groupedLLMs[0]?.[0] || null;

  const activeProviderModels = useMemo(() => {
    return (
      groupedLLMs.find(([provider]) => provider === activeProvider)?.[1] || []
    );
  }, [groupedLLMs, activeProvider]);

  const selectedModelLabel = useMemo(() => {
    return (
      availableLLMs.find((m) => m.id === defaultModel)?.name ||
      defaultModel ||
      t.noModel
    );
  }, [availableLLMs, defaultModel, t.noModel]);

  const workspaceNameById = useMemo(() => {
    return new Map(workspaces.map((ws) => [ws.id, ws.name]));
  }, [workspaces]);

  const selectedWorkspaceMissing = useMemo(() => {
    if (!form.selected_workspace_id) return false;
    return !workspaces.some((ws) => ws.id === form.selected_workspace_id);
  }, [form.selected_workspace_id, workspaces]);

  const filteredClients = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();

    return !term
      ? clients
      : clients.filter((client) => {
          return (
            client.name?.toLowerCase().includes(term) ||
            client.selected_workspace_id?.toLowerCase().includes(term) ||
            client.prompt?.toLowerCase().includes(term)
          );
        });
  }, [clients, searchTerm]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredClients.length / PAGE_SIZE)
  );

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedClients = filteredClients.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <div className="superadmin-root min-h-screen bg- px-6 py-7 font-['Inter'] text-slate-900">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-8 flex items-start justify-between gap-6">
          <div className="w-full max-w-[330px] rounded-2xl bg-white/70 shadow-sm ring-1 ring-black/5 backdrop-blur-sm">
            <div className="flex items-center gap-3 px-4 py-3">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder={t.search}
                className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="relative" ref={llmDropdownRef}>
            <button
              type="button"
              onClick={() => {
                setShowLLMList((s) => {
                  const next = !s;
                  if (next) {
                    setHoveredProvider(
                      (prev) => prev || groupedLLMs[0]?.[0] || null
                    );
                  } else {
                    setOpenProvider(null);
                    setHoveredProvider(null);
                  }
                  return next;
                });
              }}
              className="flex h-12 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-medium text-slate-700 shadow-[0_8px_20px_rgba(15,23,42,0.06)] ring-1 ring-black/5 transition hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)]"
            >
              <span className="flex h-5 w-5 items-center justify-center text-slate-600">
                <ChatGPTLogo className="h-4 w-4" />
              </span>
              <span className="max-w-[180px] truncate">{selectedModelLabel}</span>
              <ChevronDown
                className={`h-4 w-4 transition ${
                  showLLMList ? "rotate-180" : ""
                }`}
              />
            </button>

            {showLLMList && (
              <div className="absolute right-0 z-30 mt-3 flex w-[560px] overflow-hidden rounded-2xl bg-white shadow-[0_20px_50px_rgba(15,23,42,0.16)] ring-1 ring-black/5">
                <div className="w-[220px] border-r border-slate-200 bg-slate-50/70 p-2">
                  <div className="mb-2 px-3 pt-2 text-xs font-medium text-slate-400">
                    {t.selectModel}
                  </div>

                  <div className="space-y-1">
                    {groupedLLMs.map(([provider, models]) => {
                      const isActive = provider === activeProvider;
                      const hasSelectedModel = models.some(
                        (m) => m.id === defaultModel
                      );

                      return (
                        <button
                          key={provider}
                          type="button"
                          onMouseEnter={() => setHoveredProvider(provider)}
                          onFocus={() => setHoveredProvider(provider)}
                          onClick={() => {
                            setOpenProvider(provider);
                            setHoveredProvider(provider);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${
                            isActive
                              ? "bg-white text-slate-900 shadow-sm"
                              : hasSelectedModel
                              ? "text-slate-900"
                              : "text-slate-700 hover:bg-white/80"
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <span className="text-slate-600">
                              {getProviderLogo(provider)}
                            </span>
                            <span>{provider}</span>
                          </span>

                          <ChevronRight
                            className={`h-4 w-4 transition ${
                              isActive ? "text-slate-700" : "text-slate-400"
                            }`}
                          />
                        </button>
                      );
                    })}

                    {!groupedLLMs.length && (
                      <div className="px-3 py-2 text-sm text-slate-400">
                        {defaultModel || t.noModel}
                      </div>
                    )}
                  </div>
                </div>

                <div className="min-h-[280px] flex-1 p-2">
                  <div className="mb-2 px-3 pt-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                    {activeProvider || "Models"}
                  </div>

                  <div className="space-y-1">
                    {activeProviderModels.map((m) => {
                      const active = m.id === defaultModel;

                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleModelClick(m.id, m.name)}
                          className={`flex w-full items-center rounded-xl px-3 py-2.5 text-left text-sm transition ${
                            active
                              ? "bg-slate-900 font-semibold text-white"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="truncate">{m.name || m.id}</span>
                        </button>
                      );
                    })}

                    {!activeProviderModels.length && (
                      <div className="px-3 py-2 text-sm text-slate-400">
                        {t.noModel}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-[44px] font-semibold tracking-[-0.03em] text-[#14213D]">
            {t.title} ({filteredClients.length})
          </h1>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-14 items-center gap-3 rounded-2xl bg-[var(--brand-primary)] px-7 text-base font-semibold text-white shadow-[0_12px_30px_rgba(124,58,237,0.35)] transition hover:translate-y-[-1px] hover:bg-[var(--brand-primary)]"
          >
            <Plus className="h-[18px] w-[18px]" />
            {t.createButton}
          </button>
        </div>

        {loading && (
          <p className="py-10 text-center text-sm text-slate-500">
            {t.loading}
          </p>
        )}

        {error && !showModal && (
          <p className="mb-4 text-center text-sm text-red-500">❌ {error}</p>
        )}

        <div className="space-y-4" ref={actionsRef}>
          {paginatedClients.map((client, index) => {
            const initials = getInitials(client.name);
            const avatarColor =
              client.prompt ||
              [
                "#2563EB",
                "#0F172A",
                "#60A5FA",
                "#3F3F46",
                "#C4B5FD",
                "#D35D3F",
                "#1D4ED8",
              ][index % 7];

            return (
              <div
                key={client.id}
                className="group flex min-h-[64px] cursor-pointer items-center rounded-[16px] bg-white px-4 py-4 shadow-[0_6px_18px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.03] transition hover:bg-slate-50"
                onClick={() => openClientAdminDashboard(client)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openClientAdminDashboard(client);
                  }
                }}
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <div
                    className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full text-[15px] font-semibold text-white shadow-[0_4px_12px_rgba(15,23,42,0.14)]"
                    style={{ backgroundColor: avatarColor }}
                  >
                    {initials}
                  </div>

                  <div className="min-w-[170px] flex-1">
                    <div className="truncate text-[15px] font-semibold text-[#18243D]">
                      {client.name}
                    </div>
                    <div className="mt-1 truncate text-sm text-slate-400">
                      {client.selected_workspace_id
                        ? workspaceNameById.get(client.selected_workspace_id) ||
                          client.selected_workspace_id
                        : t.workspaceDefaultOption}
                    </div>
                  </div>

                  {/* <div className="hidden min-w-[110px] md:block">
                    <div className="text-xs font-medium text-slate-400">
                      {t.projects}
                    </div>
                    <div className="mt-1 text-[22px] font-medium text-[#18243D]">
                      {client.projects ?? 0}
                    </div>
                  </div> */}

                  <div className="hidden min-w-[140px] md:block">
                    <div className="text-xs font-medium text-slate-400">
                      {t.users}
                    </div>
                    <div className="mt-1 text-[22px] font-medium text-[#18243D]">
                      {client.users ?? 0}
                    </div>
                  </div>
                  
                  <div className="hidden min-w-[110px] md:block">
                    <div className="text-xs font-medium text-slate-400">
                      Admins
                    </div>
                    <div className="mt-1 text-[22px] font-medium text-[#18243D]">
                      {client.admins ?? 0}
                    </div>
                  </div>

                  <div className="hidden min-w-[110px] md:block">
                    <div className="text-xs font-medium text-slate-400">
                      {t.agents}
                    </div>
                    <div className="mt-1 text-[22px] font-medium text-[#18243D]">
                      {client.agents ?? 0}
                    </div>
                  </div>
                </div>

                <div
                  className="relative ml-4 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenActionMenu((prev) =>
                        prev === client.id ? null : client.id
                      )
                    }
                    className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8FAFC] text-slate-500 transition hover:bg-slate-100"
                  >
                    <MoreVertical className="h-5 w-5" />
                  </button>

                  {openActionMenu === client.id && (
                    <div className="absolute right-0 top-[58px] z-20 min-w-[150px] overflow-hidden rounded-2xl bg-white py-2 shadow-[0_20px_40px_rgba(15,23,42,0.14)] ring-1 ring-black/5">
                      <button
                        type="button"
                        onClick={() => openEditModal(client)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <Pencil className="h-4 w-4" />
                        {t.edit}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteClient(client.id)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <Trash2 className="h-4 w-4" />
                        {t.delete}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {!loading && filteredClients.length > 0 && (
          <div className="mt-9 flex justify-end">
            <div className="flex items-center gap-5 rounded-2xl bg-white px-4 py-3 text-sm text-slate-500 shadow-[0_8px_18px_rgba(15,23,42,0.05)] ring-1 ring-black/5">
              <span>
                {(page - 1) * PAGE_SIZE + 1}-
                {Math.min(page * PAGE_SIZE, filteredClients.length)} of{" "}
                {filteredClients.length}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-full p-1 text-slate-400 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="rounded-full p-1 text-[#3B82F6] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/18 p-4 backdrop-blur-[10px]">
          <div className="w-full max-w-[560px] rounded-[28px] border border-[#D2D2D6] bg-[#F8F8F9] px-6 pb-5 pt-4 shadow-[0_20px_80px_rgba(15,23,42,0.15)]">
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-[24px] font-bold leading-none tracking-[-0.03em] text-[#202020]">
                {editing ? t.modalEditTitle : t.modalCreateTitle}
              </h2>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#B7B7BB] transition hover:bg-black/5 hover:text-[#8A8A8F]"
              >
                <span className="text-[30px] leading-none">×</span>
              </button>
            </div>

            <form
              onSubmit={editing ? handleUpdateClient : handleCreateClient}
              className="space-y-4"
            >
              <div>
                <label className="mb-2 block text-[15px] font-medium text-[#5A5A5D]">
                  {t.nameLabel}
                </label>
                <input
                  type="text"
                  placeholder={t.namePlaceholder}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-[44px] w-full rounded-[16px] border border-[#D7D7DB] bg-transparent px-4 text-[15px] font-medium text-[#262626] outline-none transition placeholder:font-normal placeholder:text-[#A1A1A7] focus:border-[var(--brand-gradient-from)]"
                />
              </div>

              <div>
                <label className="mb-2 block text-[15px] font-medium text-[#5A5A5D]">
                  {t.colorLabel}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={form.prompt}
                    onChange={(e) =>
                      setForm({ ...form, prompt: e.target.value })
                    }
                    className="h-[44px] w-[52px] cursor-pointer rounded-[14px] border border-[#D7D7DB] bg-white p-1"
                  />
                  <input
                    type="text"
                    placeholder={t.colorPlaceholder}
                    value={form.prompt}
                    onChange={(e) =>
                      setForm({ ...form, prompt: e.target.value })
                    }
                    className="h-[44px] flex-1 rounded-[16px] border border-[#D7D7DB] bg-transparent px-4 text-[15px] font-medium text-[#262626] outline-none transition placeholder:font-normal placeholder:text-[#A1A1A7] focus:border-[var(--brand-gradient-from)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-[15px] font-medium text-[#5A5A5D]">
                  {t.workspaceLabel}
                </label>

                <div className="relative">
                  <select
                    value={form.selected_workspace_id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        selected_workspace_id: e.target.value,
                      })
                    }
                    disabled={loadingWorkspaces}
                    className="h-[54px] w-full appearance-none rounded-[16px] border-[2px] border-[var(--brand-gradient-from)] bg-white px-4 pr-12 text-[15px] font-normal text-[#636369] outline-none transition focus:border-[var(--brand-accent)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <option value="">
                      {loadingWorkspaces
                        ? t.workspaceLoading
                        : t.workspaceDefaultOption}
                    </option>
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name}
                      </option>
                    ))}
                    {selectedWorkspaceMissing && (
                      <option value={form.selected_workspace_id}>
                        {t.workspaceUnknown}: {form.selected_workspace_id}
                      </option>
                    )}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--brand-gradient-from)]" />
                </div>
              </div>

              {error && <p className="text-sm text-red-500">❌ {error}</p>}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex h-[42px] min-w-[180px] items-center justify-center rounded-[16px] border border-[#D8D8DC] bg-transparent px-6 text-[15px] font-semibold text-[#4D4D52] transition hover:bg-[#F0F0F2]"
                >
                  {t.cancel}
                </button>

                <button
                  type="submit"
                  disabled={creating}
                  className="flex h-[42px] flex-1 items-center justify-center rounded-[16px] bg-[#6E27DB] px-6 text-[15px] font-semibold text-white shadow-[0_12px_28px_rgba(110,39,219,0.28)] transition hover:bg-[#6120CA] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {editing ? t.save : creating ? t.creating : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientsInterface;
