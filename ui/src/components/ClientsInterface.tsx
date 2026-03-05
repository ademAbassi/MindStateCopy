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

const PAGE_SIZE = 7;

const ClientsInterface: React.FC = () => {
  const { isAuthenticated, userId } = useKeycloakUser();

  const [availableLLMs, setAvailableLLMs] = useState<LLM[]>([]);
  const [defaultModel, setDefaultModel] = useState<string>("");
  const [showLLMList, setShowLLMList] = useState<boolean>(false);
  const [openProvider, setOpenProvider] = useState<string | null>(null);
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
    prompt: "#7C3AED",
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
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        llmDropdownRef.current &&
        !llmDropdownRef.current.contains(target)
      ) {
        setShowLLMList(false);
        setOpenProvider(null);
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

        setAvailableLLMs(llmsData.llms);
        setDefaultModel(defaultLLMData.id);
      } catch {
        // noop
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
    } catch (err: any) {
      const msg = err?.message || "Erreur lors de la mise à jour du modèle.";
      setError(msg);
      toast.error(msg);
    }
  };

  const openCreateModal = () => {
    setForm({
      name: "",
      prompt: "#7C3AED",
      selected_workspace_id: "",
    });
    setEditing(false);
    setEditingId(null);
    setShowModal(true);
  };

  const openEditModal = (client: ClientApiType) => {
    setForm({
      name: client.name,
      prompt: client.prompt || "#7C3AED",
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

    setCreating(true);
    setError(null);

    try {
      const payload: ClientConfig = {
        name: form.name,
        prompt: form.prompt,
        selected_workspace_id: form.selected_workspace_id || undefined,
      };

      const newClient = await createClient(payload);
      setClients((prev) => [newClient, ...prev]);
      setForm({
        name: "",
        prompt: "#7C3AED",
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
        selected_workspace_id: form.selected_workspace_id || undefined,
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
    if (!window.confirm(t.confirmDelete)) return;

    try {
      await deleteClient(id);
      setClients((prev) => prev.filter((c) => c.id !== id));
      setOpenActionMenu(null);
    } catch {
      alert(t.deleteError);
    }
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
    <div className="min-h-screen bg-[#EEF2F6] px-6 py-7 font-['Inter'] text-slate-900">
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
                setShowLLMList((s) => !s);
                if (showLLMList) {
                  setOpenProvider(null);
                }
              }}
              className="flex h-12 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-medium text-slate-700 shadow-[0_8px_20px_rgba(15,23,42,0.06)] ring-1 ring-black/5 transition hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)]"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-slate-500" />
              <span className="max-w-[180px] truncate">{selectedModelLabel}</span>
              <ChevronDown
                className={`h-4 w-4 transition ${showLLMList ? "rotate-180" : ""}`}
              />
            </button>

            {showLLMList && (
              <div className="absolute right-0 z-30 mt-3 w-[340px] overflow-hidden rounded-2xl bg-white p-2 shadow-[0_20px_50px_rgba(15,23,42,0.16)] ring-1 ring-black/5">
                <div className="mb-2 px-3 pt-2 text-xs font-medium text-slate-400">
                  {t.selectModel}
                </div>

                <div className="space-y-1">
                  {groupedLLMs.map(([provider, models]) => {
                    const isOpen = openProvider === provider;
                    const hasSelectedModel = models.some(
                      (m) => m.id === defaultModel
                    );

                    return (
                      <div key={provider} className="rounded-xl bg-[#F8FAFC]">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenProvider((prev) =>
                              prev === provider ? null : provider
                            )
                          }
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${
                            hasSelectedModel
                              ? "text-slate-900"
                              : "text-slate-700"
                          } hover:bg-slate-50`}
                        >
                          <span>{provider}</span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-500 transition ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="space-y-1 px-2 pb-2">
                            {models.map((m) => {
                              const active = m.id === defaultModel;

                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => handleModelClick(m.id, m.name)}
                                  className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm transition ${
                                    active
                                      ? "bg-slate-200 font-semibold text-slate-900"
                                      : "text-slate-600 hover:bg-white"
                                  }`}
                                >
                                  {m.name || m.id}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!groupedLLMs.length && (
                    <div className="px-3 py-2 text-sm text-slate-400">
                      {defaultModel || t.noModel}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-[44px] font-semibold tracking-[-0.03em] text-[#14213D]">
            {t.title}({filteredClients.length})
          </h1>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-14 items-center gap-3 rounded-2xl bg-[#7C3AED] px-7 text-base font-semibold text-white shadow-[0_12px_30px_rgba(124,58,237,0.35)] transition hover:translate-y-[-1px] hover:bg-[#6D28D9]"
          >
            <Plus className="h-[18px] w-[18px]" />
            {t.createButton}
          </button>
        </div>

        {loading && (
          <p className="py-10 text-center text-sm text-slate-500">{t.loading}</p>
        )}

        {error && !showModal && (
          <p className="mb-4 text-center text-sm text-red-500">❌ {error}</p>
        )}

        <div className="space-y-4" ref={actionsRef}>
          {paginatedClients.map((client, index) => {
            const initials = getInitials(client.name);
            const avatarColor =
              client.prompt ||
              ["#2563EB", "#0F172A", "#60A5FA", "#3F3F46", "#C4B5FD", "#D35D3F", "#1D4ED8"][index % 7];

            return (
              <div
                key={client.id}
                className="group flex min-h-[64px] items-center rounded-[16px] bg-white px-4 py-4 shadow-[0_6px_18px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.03]"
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

                  <div className="hidden min-w-[110px] md:block">
                    <div className="text-xs font-medium text-slate-400">
                      {t.projects}
                    </div>
                    <div className="mt-1 text-[22px] font-medium text-[#18243D]">
                      {client.projects ?? 0}
                    </div>
                  </div>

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
                      {t.agents}
                    </div>
                    <div className="mt-1 text-[22px] font-medium text-[#18243D]">
                      {client.agents ?? 0}
                    </div>
                  </div>
                </div>

                <div className="relative ml-4 shrink-0">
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
                  Nom <span className="text-[#F05A4F]">*</span>
                </label>
                <input
                  type="text"
                  placeholder={t.namePlaceholder}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-[44px] w-full rounded-[16px] border border-[#D7D7DB] bg-transparent px-4 text-[15px] font-medium text-[#262626] outline-none transition placeholder:font-normal placeholder:text-[#A1A1A7] focus:border-[#7B61FF]"
                />
              </div>

              <div>
                <label className="mb-2 block text-[15px] font-medium text-[#5A5A5D]">
                  Couleur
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
                    className="h-[44px] flex-1 rounded-[16px] border border-[#D7D7DB] bg-transparent px-4 text-[15px] font-medium text-[#262626] outline-none transition placeholder:font-normal placeholder:text-[#A1A1A7] focus:border-[#7B61FF]"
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
                    className="h-[54px] w-full appearance-none rounded-[16px] border-[2px] border-[#7B61FF] bg-white px-4 pr-12 text-[15px] font-normal text-[#636369] outline-none transition focus:border-[#6D4CFF] disabled:cursor-not-allowed disabled:opacity-70"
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
                  <ChevronDown className="pointer-events-none absolute right-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#7B61FF]" />
                </div>
              </div>

              {error && <p className="text-sm text-red-500">❌ {error}</p>}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex h-[42px] min-w-[180px] items-center justify-center rounded-[16px] border border-[#D8D8DC] bg-transparent px-6 text-[15px] font-semibold text-[#4D4D52] transition hover:bg-[#F0F0F2]"
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  disabled={creating}
                  className="flex h-[42px] flex-1 items-center justify-center rounded-[16px] bg-[#6E27DB] px-6 text-[15px] font-semibold text-white shadow-[0_12px_28px_rgba(110,39,219,0.28)] transition hover:bg-[#6120CA] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {editing
                    ? "Enregistrer les informations"
                    : creating
                    ? t.creating
                    : "Enregistrer les informations"}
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
