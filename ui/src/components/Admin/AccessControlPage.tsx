import React, { useEffect, useMemo, useState } from "react";
import { Bot, Check, Search, ShieldCheck, Sparkles, UserCog } from "lucide-react";
import toast from "react-hot-toast";
import { getAgents } from "../../api/agents";
import {
  getUserPlatformAccess,
  listUsers,
  updateUserPlatformAccess,
  type PlatformAccess,
} from "../../api/users";
import { STATIC_AGENTS_BASE } from "../../constants/staticAgents";
import type { AgentConfig, User } from "../../types";
import { getLLMs } from "../../api/llms";
import type { LLM } from "../../types";

const CONTROLLED_FEATURES = [
  {
    key: "catalogue",
    title: "Catalogue agents",
    description: "Accès complet au catalogue ou accès limité à certains agents.",
  },
  {
    key: "agent_creation",
    title: "Création d'agents",
    description: "Autorise l'utilisateur à créer ses propres agents personnalisés.",
  },
  {
    key: "salle_des_marches",
    title: "Salle des marchés",
    description: "Cockpit marché, données et analyses opérationnelles.",
  },
  {
    key: "automations",
    title: "Automatisations",
    description: "Planifications, webhooks, règles et workflows.",
  },
  {
    key: "market_analysis",
    title: "Analyse de Marché",
    description: "Veille stratégique et analyses concurrentielles.",
  },
];

const DEFAULT_FEATURES = [
  "Tableau de Bord",
  "Conversations",
  "Teams d'agents",
  "Traducteur IA",
  "Calendrier",
];

const formatUserName = (user: User) =>
  `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.email || "Utilisateur";

const formatClientName = (user: User) => user.client_name || user.client_id || "Sans client";

const normalizeAgents = (payload: any): AgentConfig[] => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.agents)) return payload.agents;
  return [];
};

const AccessControlPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [access, setAccess] = useState<PlatformAccess>({
    features: [],
    catalogueAgentIds: [],
    allowedModelIds: [],
  });
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [llms, setLlms] = useState<LLM[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedClientName, setExpandedClientName] = useState<string | null>(null);
  const [bulkSavingClientName, setBulkSavingClientName] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const [userRows, agentPayload, llmPayload] = await Promise.all([listUsers(), getAgents(), getLLMs()]);
        if (!mounted) return;
        setUsers(userRows);
        setAgents(normalizeAgents(agentPayload));
        setLlms(llmPayload.llms || []);
        if (userRows[0]?.id) setSelectedUserId(userRows[0].id);
      } catch (err: any) {
        toast.error(err?.message || "Impossible de charger les accès.");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedUserId) return;
    let mounted = true;
    const loadAccess = async () => {
      try {
        const data = await getUserPlatformAccess(selectedUserId);
        if (mounted) {
          setAccess({
            features: data.features || [],
            catalogueAgentIds: data.catalogueAgentIds || [],
            allowedModelIds: data.allowedModelIds || [],
            defaults: data.defaults,
          });
        }
      } catch (err: any) {
        toast.error(err?.message || "Impossible de charger cet utilisateur.");
      }
    };
    loadAccess();
    return () => {
      mounted = false;
    };
  }, [selectedUserId]);

  const selectedUser = users.find((user) => user.id === selectedUserId) || null;
  const groupedUsers = useMemo(() => {
    const groups = new Map<string, User[]>();
    users.forEach((user) => {
      const key = formatClientName(user);
      groups.set(key, [...(groups.get(key) || []), user]);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [users]);
  const featureSet = useMemo(() => new Set(access.features || []), [access.features]);
  const agentSet = useMemo(() => new Set((access.catalogueAgentIds || []).map(String)), [access.catalogueAgentIds]);
  const modelSet = useMemo(() => new Set((access.allowedModelIds || []).map(String)), [access.allowedModelIds]);
  const fullCatalogue = featureSet.has("catalogue") && agentSet.size === 0;
  const expandedClientUsers = useMemo(() => {
    if (!expandedClientName) return [];
    return users.filter((user) => formatClientName(user) === expandedClientName && user.id);
  }, [expandedClientName, users]);

  const catalogueAgents = useMemo(() => {
    const staticAgents = STATIC_AGENTS_BASE.map((agent) => ({
      ...agent,
      id: agent.agentKey || agent.id,
      name: agent.agentKey || "Agent",
      description: "Agent catalogue intégré",
    })) as AgentConfig[];

    const dynamicAgents = agents.map((agent) => ({
      ...agent,
      id: String(agent.id),
    }));

    const seen = new Set<string>();
    return [...staticAgents, ...dynamicAgents].filter((agent) => {
      const id = String(agent.agentKey || agent.id || "");
      if (!id || seen.has(id)) return false;
      seen.add(id);
      const text = `${agent.name || ""} ${agent.description || ""} ${agent.agentKey || ""}`.toLowerCase();
      return text.includes(query.toLowerCase());
    });
  }, [agents, query]);

  const toggleFeature = (key: string) => {
    setAccess((prev) => {
      if (key === "catalogue") {
        const currentFeatures = new Set(prev.features || []);
        const hasCatalogueAccess = currentFeatures.has("catalogue") || (prev.catalogueAgentIds || []).length > 0;
        if (hasCatalogueAccess) {
          currentFeatures.delete("catalogue");
          return { ...prev, features: Array.from(currentFeatures), catalogueAgentIds: [] };
        }
        currentFeatures.add("catalogue");
        return { ...prev, features: Array.from(currentFeatures), catalogueAgentIds: [] };
      }

      const next = new Set(prev.features || []);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return { ...prev, features: Array.from(next) };
    });
  };

  const grantFullCatalogue = () => {
    setAccess((prev) => {
      const nextFeatures = new Set(prev.features || []);
      nextFeatures.add("catalogue");
      return { ...prev, features: Array.from(nextFeatures), catalogueAgentIds: [] };
    });
  };

  const toggleCatalogueAgent = (agentId: string) => {
    setAccess((prev) => {
      const nextAgents = new Set((prev.catalogueAgentIds || []).map(String));
      if (nextAgents.has(agentId)) nextAgents.delete(agentId);
      else nextAgents.add(agentId);

      const nextFeatures = new Set(prev.features || []);
      nextFeatures.delete("catalogue");
      return {
        ...prev,
        features: Array.from(nextFeatures),
        catalogueAgentIds: Array.from(nextAgents),
      };
    });
  };

  const toggleModel = (modelId: string) => {
    setAccess((prev) => {
      const nextModels = new Set((prev.allowedModelIds || []).map(String));
      if (nextModels.has(modelId)) nextModels.delete(modelId);
      else nextModels.add(modelId);
      return { ...prev, allowedModelIds: Array.from(nextModels) };
    });
  };

  const grantAllModels = () => {
    setAccess((prev) => ({ ...prev, allowedModelIds: llms.map((model) => model.id) }));
  };

  const clearModelRestrictions = () => {
    setAccess((prev) => ({ ...prev, allowedModelIds: [] }));
  };

  const save = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      const payload = {
        features: (access.features || []).filter((feature) =>
          feature !== "catalogue_agent" && ((access.catalogueAgentIds || []).length === 0 || feature !== "catalogue")
        ),
        catalogueAgentIds: access.catalogueAgentIds || [],
        allowedModelIds: access.allowedModelIds || [],
      };
      const data = await updateUserPlatformAccess(selectedUserId, payload);
      setAccess(data);
      toast.success("Accès enregistrés avec succès.");
    } catch (err: any) {
      toast.error(err?.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const applyCatalogueToClient = async (clientName: string, enabled: boolean) => {
    const clientUsers = users.filter((user) => formatClientName(user) === clientName && user.id);
    if (clientUsers.length === 0) return;

    setBulkSavingClientName(clientName);
    try {
      await Promise.all(
        clientUsers.map(async (user) => {
          const current = await getUserPlatformAccess(user.id || "");
          const features = new Set((current.features || []).filter((feature) => feature !== "catalogue_agent"));
          if (enabled) features.add("catalogue");
          else features.delete("catalogue");

          await updateUserPlatformAccess(user.id || "", {
            features: Array.from(features),
            catalogueAgentIds: [],
            allowedModelIds: current.allowedModelIds || [],
          });
        })
      );

      if (selectedUser && formatClientName(selectedUser) === clientName) {
        const data = await getUserPlatformAccess(selectedUser.id || "");
        setAccess({
          features: data.features || [],
          catalogueAgentIds: data.catalogueAgentIds || [],
          allowedModelIds: data.allowedModelIds || [],
          defaults: data.defaults,
        });
      }

      toast.success(enabled ? "Catalogue activé pour ce client." : "Catalogue retiré pour ce client.");
    } catch (err: any) {
      toast.error(err?.message || "Impossible de modifier l'accès catalogue du client.");
    } finally {
      setBulkSavingClientName(null);
    }
  };

  return (
    <div className="min-h-screen px-6 py-8" style={{ background: "var(--app-bg)", color: "var(--app-text)" }}>
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--app-border)] bg-white/70 px-3 py-1 text-sm font-semibold text-[var(--brand-primary)]">
              <ShieldCheck size={16} />
              Superadmin / Admin
            </div>
            <h1 className="text-3xl font-bold">Contrôle des accès plateforme</h1>
            <p className="mt-2 max-w-3xl text-sm text-[var(--app-text-secondary)]">
              Les modules essentiels restent disponibles pour tout le monde. Vous accordez ici les modules sensibles et, si besoin, une sélection précise d'agents du catalogue.
            </p>
          </div>
          <button
            onClick={save}
            disabled={!selectedUserId || saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold text-white shadow-sm transition disabled:opacity-60"
            style={{ background: "var(--brand-primary)" }}
          >
            <Check size={18} />
            {saving ? "Enregistrement..." : "Enregistrer les accès"}
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <aside className="rounded-2xl border border-[var(--app-border)] bg-white/80 p-4 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-sm font-bold">
              <UserCog size={18} />
              Utilisateurs
            </div>
            <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
              {loading && <p className="text-sm text-[var(--app-text-secondary)]">Chargement...</p>}
              {groupedUsers.map(([clientName, clientUsers]) => (
                <div key={clientName}>
                  <button
                    type="button"
                    onClick={() => setExpandedClientName((current) => current === clientName ? null : clientName)}
                    className="mb-2 w-full px-2 text-left text-xs font-bold uppercase tracking-wide text-[var(--app-text-secondary)]"
                  >
                    {clientName}
                  </button>
                  {expandedClientName === clientName && (
                    <div className="mb-3 grid grid-cols-2 gap-2 px-1">
                      <button
                        type="button"
                        disabled={bulkSavingClientName === clientName}
                        onClick={() => applyCatalogueToClient(clientName, true)}
                        className="rounded-lg border border-[var(--brand-primary)] bg-[var(--brand-primary)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        Activer catalogue
                      </button>
                      <button
                        type="button"
                        disabled={bulkSavingClientName === clientName}
                        onClick={() => applyCatalogueToClient(clientName, false)}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-60"
                      >
                        Retirer catalogue
                      </button>
                    </div>
                  )}
                  <div className="space-y-2">
                    {clientUsers.map((user) => (
                      <button
                        key={user.id}
                        onClick={() => setSelectedUserId(user.id || "")}
                        className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                          selectedUserId === user.id
                            ? "border-[var(--brand-primary)] bg-[var(--brand-surface)]"
                            : "border-transparent hover:border-[var(--app-border)] hover:bg-[var(--app-hover)]"
                        }`}
                      >
                        <div className="font-semibold">{formatUserName(user)}</div>
                        <div className="truncate text-xs text-[var(--app-text-secondary)]">{user.email}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          <main className="space-y-6">
            <section className="rounded-2xl border border-[var(--app-border)] bg-white/80 p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-xl font-bold">{selectedUser ? formatUserName(selectedUser) : "Sélectionnez un utilisateur"}</h2>
                <p className="text-sm text-[var(--app-text-secondary)]">
                  {selectedUser ? `${formatClientName(selectedUser)} - ` : ""}Accès par défaut : {DEFAULT_FEATURES.join(", ")}.
                </p>
                {expandedClientUsers.length > 0 && (
                  <p className="mt-2 text-xs font-semibold text-[var(--brand-primary)]">
                    Actions client ouvertes pour {expandedClientName} : {expandedClientUsers.length} utilisateur{expandedClientUsers.length > 1 ? "s" : ""}.
                  </p>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {CONTROLLED_FEATURES.map((feature) => {
                  const enabled = feature.key === "catalogue"
                    ? featureSet.has("catalogue") || agentSet.size > 0
                    : featureSet.has(feature.key);
                  return (
                    <button
                      key={feature.key}
                      type="button"
                      onClick={() => toggleFeature(feature.key)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        enabled ? "border-[var(--brand-primary)] bg-[var(--brand-surface)]" : "border-[var(--app-border)] bg-white hover:bg-[var(--app-hover)]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold">{feature.title}</div>
                          <div className="mt-1 text-sm text-[var(--app-text-secondary)]">{feature.description}</div>
                        </div>
                        <span
                          className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border ${
                            enabled ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white" : "border-[var(--app-border)] text-transparent"
                          }`}
                        >
                          <Check size={14} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--app-border)] bg-white/80 p-5 shadow-sm">
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-bold">
                    <Bot size={20} />
                    Modèles IA autorisés
                  </h2>
                  <p className="text-sm text-[var(--app-text-secondary)]">
                    Choisissez les modèles visibles dans ChatInterface, la home et le profil de cet utilisateur. Sans sélection, le comportement du plan reste appliqué.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={grantAllModels}
                    className="rounded-xl border border-[var(--brand-primary)] px-3 py-2 text-xs font-semibold text-[var(--brand-primary)] transition hover:bg-[var(--brand-surface)]"
                  >
                    Tout autoriser
                  </button>
                  <button
                    type="button"
                    onClick={clearModelRestrictions}
                    className="rounded-xl border border-[var(--app-border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--app-text-secondary)] transition hover:bg-[var(--app-hover)]"
                  >
                    Par défaut du plan
                  </button>
                </div>
              </div>

              <div className="mb-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-hover)] px-4 py-3 text-sm text-[var(--app-text-secondary)]">
                {modelSet.size > 0
                  ? `${modelSet.size} modèle${modelSet.size > 1 ? "s" : ""} explicitement autorisé${modelSet.size > 1 ? "s" : ""}.`
                  : "Aucune restriction explicite : l'utilisateur voit les modèles autorisés par son plan."}
              </div>

              <div className="grid max-h-[360px] gap-3 overflow-y-auto pr-1 md:grid-cols-2 xl:grid-cols-3">
                {llms.map((model) => {
                  const checked = modelSet.has(model.id);
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => toggleModel(model.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        checked ? "border-[var(--brand-primary)] bg-[var(--brand-surface)]" : "border-[var(--app-border)] bg-white hover:bg-[var(--app-hover)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{model.name || model.id}</div>
                          <div className="truncate text-xs text-[var(--app-text-secondary)]">{model.id}</div>
                        </div>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            checked ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white" : "border-[var(--app-border)]"
                          }`}
                        >
                          {checked && <Check size={14} />}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--app-border)] bg-white/80 p-5 shadow-sm">
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-bold">
                    <Sparkles size={20} />
                    Sélection d'agents catalogue
                  </h2>
                  <p className="text-sm text-[var(--app-text-secondary)]">
                    Si le catalogue complet est activé, tous les agents sont disponibles. Sinon, choisissez les agents visibles pour cet utilisateur.
                  </p>
                </div>
                <div className="relative w-full md:w-80">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--app-text-secondary)]" size={18} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Rechercher un agent..."
                    className="w-full rounded-xl border border-[var(--app-border)] bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
              </div>

              <div className="mb-4 flex items-center justify-between rounded-xl border border-[var(--app-border)] bg-[var(--app-hover)] px-4 py-3">
                <div>
                  <div className="font-semibold">Catalogue complet</div>
                  <div className="text-xs text-[var(--app-text-secondary)]">Donne accès à tous les agents actuels et futurs.</div>
                </div>
                <button
                  type="button"
                  onClick={grantFullCatalogue}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    fullCatalogue ? "text-white" : "border border-[var(--app-border)] bg-white text-[var(--app-text)]"
                  }`}
                  style={fullCatalogue ? { background: "var(--brand-primary)" } : undefined}
                >
                  {fullCatalogue ? "Activé" : "Activer"}
                </button>
              </div>

              {!fullCatalogue && (
                <div className="grid max-h-[420px] gap-3 overflow-y-auto pr-1 md:grid-cols-2 xl:grid-cols-3">
                  {catalogueAgents.map((agent) => {
                    const agentId = String(agent.agentKey || agent.id);
                    const checked = agentSet.has(agentId);
                    return (
                      <button
                        key={agentId}
                        type="button"
                        onClick={() => toggleCatalogueAgent(agentId)}
                        className={`rounded-xl border p-3 text-left transition ${
                          checked ? "border-[var(--brand-primary)] bg-[var(--brand-surface)]" : "border-[var(--app-border)] bg-white hover:bg-[var(--app-hover)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold">{agent.name || agent.agentKey || agentId}</div>
                            <div className="line-clamp-2 text-xs text-[var(--app-text-secondary)]">{agent.description || agentId}</div>
                          </div>
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                              checked ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white" : "border-[var(--app-border)]"
                            }`}
                          >
                            {checked && <Check size={14} />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
};

export default AccessControlPage;
