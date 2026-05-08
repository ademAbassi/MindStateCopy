import React, { useEffect, useMemo, useState } from "react";
import {
    Calendar as CalendarIcon,
    Webhook,
    GitBranch,
    Workflow,
    Plus,
    Play,
    Trash2,
    Edit,
    AlertCircle,
    CheckCircle2,
    Clock,
    Loader2,
    Copy,
    RefreshCw,
    Key,
    Bot,
    Send,
    Power,
    PowerOff,
    Activity,
    CalendarClock,
    Mail,
    MessageSquare,
    Globe2,
    ShieldCheck,
    ListChecks,
    Info,
    History,
} from "lucide-react";
import toast from "react-hot-toast";

import {
    listSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    runScheduleNow,
    listWebhooks,
    createWebhook,
    updateWebhook,
    deleteWebhook,
    rotateWebhookToken,
    listRecipes,
    createRecipe,
    updateRecipe,
    deleteRecipe,
    type ScheduledAgentJob,
    type AgentWebhook,
    type AutomationRecipe,
    type RecipeOperator,
    type ActionType,
} from "../../api/automations";
import { getAgentsByUser } from "../../api/agents";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import type { AgentConfig } from "../../types";
import CustomSelect from "./CustomSelect";
import {
    listWorkflows,
    deleteWorkflow,
    createWorkflow,
    runWorkflow,
    listWorkflowRuns,
    type AutomationWorkflow,
    type WorkflowRun,
    type WorkflowDefinition,
} from "../../api/workflows";
import { WorkflowEditor } from "../Workflows/WorkflowEditor";
import "./AutomationsPage.css";

type Tab = "schedules" | "webhooks" | "recipes" | "workflows";

const CRON_PRESETS: { label: string; value: string }[] = [
    { label: "Tous les jours 09:00", value: "0 9 * * *" },
    { label: "Tous les lundis 09:00", value: "0 9 * * 1" },
    { label: "Tous les vendredis 18:00", value: "0 18 * * 5" },
    { label: "Toutes les heures", value: "0 * * * *" },
    { label: "Toutes les 15 min", value: "*/15 * * * *" },
    { label: "1er du mois 08:00", value: "0 8 1 * *" },
];

const ACTION_LABELS: Record<ActionType, string> = {
    conversation: "Ajouter à une conversation",
    email: "Envoyer par email",
    slack: "Poster sur Slack",
    teams: "Poster sur Teams",
    webhook: "Appel webhook sortant",
    noop: "Aucune (log seulement)",
};

const ACTION_ICONS: Record<ActionType, React.ComponentType<any>> = {
    conversation: MessageSquare,
    email: Mail,
    slack: Send,
    teams: Send,
    webhook: Globe2,
    noop: Info,
};

const formatDateTime = (value?: string | null) => {
    if (!value) return "Non planifiée";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Date invalide";
    return new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short",
        timeStyle: "short",
    }).format(date);
};

const statusLabel = (status?: "success" | "error" | null) => {
    if (status === "success") return "Dernière exécution réussie";
    if (status === "error") return "Dernière exécution échouée";
    return "Jamais exécuté";
};

const statusClass = (status?: "success" | "error" | null) => {
    if (status === "success") return "automation-badge automation-badge-ok";
    if (status === "error") return "automation-badge automation-badge-ko";
    return "automation-badge automation-badge-neutral";
};

const activeCount = <T extends { enabled: boolean }>(items: T[]) => items.filter((item) => item.enabled).length;
const errorCount = <T extends { last_status?: "success" | "error" | null }>(items: T[]) => items.filter((item) => item.last_status === "error").length;

const AutomationsPage: React.FC = () => {
    const [tab, setTab] = useState<Tab>("schedules");

    return (
        <div className="automations-page">
            <div className="automations-hero">
                <div>
                    <div className="automations-kicker">
                        <Activity size={15} />
                        Centre d'orchestration
                    </div>
                    <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
                    Automatisations
                    </h1>
                    <p style={{ margin: "6px 0 0", color: "#64748B", fontSize: 14 }}>
                        Planifiez vos agents, déclenchez-les via webhook, automatisez vos workflows métier.
                    </p>
                </div>
                <div className="automations-hero-note">
                    <ShieldCheck size={17} />
                    Les statuts, erreurs et prochaines exécutions sont suivis en temps réel.
                </div>
            </div>

            {/* Tabs */}
            <div className="automations-tabs">
                <TabBtn active={tab === "schedules"} onClick={() => setTab("schedules")} icon={CalendarIcon} label="Planifications" />
                <TabBtn active={tab === "webhooks"} onClick={() => setTab("webhooks")} icon={Webhook} label="Webhooks" />
                <TabBtn active={tab === "recipes"} onClick={() => setTab("recipes")} icon={GitBranch} label="Règles d'automatisation" />
                <TabBtn active={tab === "workflows"} onClick={() => setTab("workflows")} icon={Workflow} label="Workflows" />
            </div>

            {tab === "schedules" && <SchedulesTab />}
            {tab === "webhooks" && <WebhooksTab />}
            {tab === "recipes" && <RecipesTab />}
            {tab === "workflows" && <WorkflowsTab />}
        </div>
    );
};

const TabBtn: React.FC<{ active: boolean; onClick: () => void; icon: React.ComponentType<any>; label: string; badge?: string }> = ({
    active,
    onClick,
    icon: Icon,
    label,
    badge,
}) => (
    <button
        onClick={onClick}
        style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 14px",
            border: "none",
            background: "transparent",
            color: active ? "var(--brand-primary, #C43A92)" : "#64748B",
            fontWeight: 600,
            fontSize: 13,
            cursor: "pointer",
            borderBottom: active ? "2px solid var(--brand-primary, #C43A92)" : "2px solid transparent",
            marginBottom: -1,
        }}
    >
        <Icon size={16} />
        {label}
        {badge && (
            <span
                style={{
                    fontSize: 10,
                    padding: "2px 6px",
                    borderRadius: 10,
                    background: "#F1F5F9",
                    color: "#64748B",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.4,
                }}
            >
                {badge}
            </span>
        )}
    </button>
);

const ComingSoonTab: React.FC<{ title: string; description: string }> = ({ title, description }) => (
    <div
        style={{
            background: "white",
            border: "1px dashed #CBD5E1",
            borderRadius: 12,
            padding: 40,
            textAlign: "center",
            color: "#64748B",
        }}
    >
        <div style={{ fontSize: 18, fontWeight: 700, color: "#0F172A", marginBottom: 6 }}>{title}</div>
        <p style={{ margin: 0, fontSize: 13, maxWidth: 600, marginInline: "auto" }}>{description}</p>
        <div style={{ marginTop: 16 }}>
            <span
                style={{
                    fontSize: 11,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "#FEF3C7",
                    color: "#92400E",
                    fontWeight: 600,
                }}
            >
                Bientôt disponible
            </span>
        </div>
    </div>
);

/* ─── Schedules tab ──────────────────────────────────────────── */
const StatCard: React.FC<{
    icon: React.ComponentType<any>;
    label: string;
    value: string;
    tone?: "neutral" | "danger";
    compact?: boolean;
}> = ({ icon: Icon, label, value, tone = "neutral", compact }) => (
    <div className={`automation-stat ${tone === "danger" ? "automation-stat-danger" : ""}`}>
        <div className="automation-stat-icon">
            <Icon size={16} />
        </div>
        <div>
            <div className="automation-stat-label">{label}</div>
            <div className={compact ? "automation-stat-value automation-stat-value-compact" : "automation-stat-value"}>{value}</div>
        </div>
    </div>
);

const MetaChip: React.FC<{
    icon: React.ComponentType<any>;
    label: string;
    value: string;
    strong?: boolean;
    code?: boolean;
}> = ({ icon: Icon, label, value, strong, code }) => (
    <div className="automation-meta-chip">
        <Icon size={14} />
        <span className="automation-meta-label">{label}</span>
        {code ? <code style={cronCode}>{value}</code> : <span className={strong ? "automation-meta-strong" : ""}>{value}</span>}
    </div>
);

const ErrorPanel: React.FC<{ message: string }> = ({ message }) => (
    <div className="automation-error-panel">
        <AlertCircle size={15} />
        <div>
            <strong>Pourquoi c'est en erreur ?</strong>
            <p>{message}</p>
        </div>
    </div>
);

const SchedulesTab: React.FC = () => {
    const { userId } = useKeycloakUser();
    const [items, setItems] = useState<ScheduledAgentJob[]>([]);
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<ScheduledAgentJob | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const refresh = async () => {
        setLoading(true);
        try {
            const data = await listSchedules();
            setItems(data);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de charger les planifications");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refresh();
        if (userId) {
            getAgentsByUser(userId)
                .then((raw: any) => {
                    const list = Array.isArray(raw?.agents) ? raw.agents : Array.isArray(raw) ? raw : [];
                    setAgents(list.filter((a: AgentConfig) => !a.agentKey));
                })
                .catch(() => {});
        }
    }, [userId]);

    const handleToggle = async (job: ScheduledAgentJob) => {
        setBusyId(job.id);
        try {
            const updated = await updateSchedule(job.id, { enabled: !job.enabled });
            setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            toast.success(updated.enabled ? "Planification activée" : "Planification désactivée");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de mettre à jour la planification");
        } finally {
            setBusyId(null);
        }
    };

    const handleRun = async (job: ScheduledAgentJob) => {
        setBusyId(job.id);
        try {
            await runScheduleNow(job.id);
            toast.success("Exécution lancée");
            await refresh();
            window.setTimeout(refresh, 2500);
            window.setTimeout(refresh, 7000);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de lancer la planification");
        } finally {
            setBusyId(null);
        }
    };

    const handleDelete = async (job: ScheduledAgentJob) => {
        if (!confirm(`Supprimer la planification "${job.name}" ?`)) return;
        setBusyId(job.id);
        try {
            await deleteSchedule(job.id);
            setItems((prev) => prev.filter((x) => x.id !== job.id));
            toast.success("Planification supprimée");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de supprimer la planification");
        } finally {
            setBusyId(null);
        }
    };

    const nextRun = useMemo(() => {
        return items
            .filter((item) => item.enabled && item.next_run_at)
            .sort((a, b) => new Date(a.next_run_at || "").getTime() - new Date(b.next_run_at || "").getTime())[0]?.next_run_at;
    }, [items]);

    return (
        <div>
            <div className="automation-toolbar">
                <div>
                    <h2>Planifications</h2>
                    <p>Un agent peut travailler tout seul à une fréquence donnée, avec un suivi clair des réussites et erreurs.</p>
                </div>
                <button
                    onClick={() => {
                        setEditing(null);
                        setShowModal(true);
                    }}
                    style={primaryBtn}
                >
                    <Plus size={14} /> Nouvelle planification
                </button>
            </div>

            <div className="automation-stats">
                <StatCard icon={CalendarClock} label="Planifications" value={String(items.length)} />
                <StatCard icon={Power} label="Actives" value={String(activeCount(items))} />
                <StatCard icon={AlertCircle} label="En erreur" value={String(errorCount(items))} tone={errorCount(items) ? "danger" : "neutral"} />
                <StatCard icon={Clock} label="Prochaine exécution" value={formatDateTime(nextRun)} compact />
            </div>

            {loading ? (
                <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
                    <Loader2 size={22} className="spin" style={{ color: "var(--brand-primary, #C43A92)" }} />
                </div>
            ) : items.length === 0 ? (
                <div
                    style={{
                        background: "white",
                        border: "1px dashed #CBD5E1",
                        borderRadius: 12,
                        padding: 40,
                        textAlign: "center",
                        color: "#64748B",
                    }}
                >
                    <CalendarIcon size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
                    <p style={{ margin: 0, fontSize: 13 }}>Aucune planification.</p>
                    <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                        Créez-en une pour faire tourner un agent automatiquement.
                    </p>
                </div>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {items.map((job) => (
                        <ScheduleRow
                            key={job.id}
                            job={job}
                            onToggle={() => handleToggle(job)}
                            onRun={() => handleRun(job)}
                            onEdit={() => {
                                setEditing(job);
                                setShowModal(true);
                            }}
                            onDelete={() => handleDelete(job)}
                            busy={busyId === job.id}
                        />
                    ))}
                </div>
            )}

            {showModal && (
                <ScheduleModal
                    onClose={() => setShowModal(false)}
                    initial={editing}
                    agents={agents}
                    onSaved={(saved) => {
                        if (editing) {
                            setItems((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
                        } else {
                            setItems((prev) => [saved, ...prev]);
                        }
                        setShowModal(false);
                    }}
                />
            )}

            <style>{`
                .spin { animation: ms-spin 0.9s linear infinite; }
                @keyframes ms-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            `}</style>
        </div>
    );
};

const ScheduleRow: React.FC<{
    job: ScheduledAgentJob;
    onToggle: () => void;
    onRun: () => void;
    onEdit: () => void;
    onDelete: () => void;
    busy?: boolean;
}> = ({ job, onToggle, onRun, onEdit, onDelete, busy }) => {
    const ActionIcon = ACTION_ICONS[job.action_type] || Send;
    return (
        <div className={`automation-card ${job.last_status === "error" ? "automation-card-error" : ""}`}>
            <div>
                <div className="automation-card-title-row">
                    <span className="automation-card-title">{job.name}</span>
                    <span className={statusClass(job.last_status)}>
                        {job.last_status === "success" ? <CheckCircle2 size={12} /> : job.last_status === "error" ? <AlertCircle size={12} /> : <History size={12} />}
                        {statusLabel(job.last_status)}
                    </span>
                    {!job.enabled && <span className="automation-badge automation-badge-off">Désactivée</span>}
                </div>
                <div className="automation-meta-grid">
                    <MetaChip icon={Bot} label="Agent" value={job.agent_name || `Agent ${job.agent_id}`} strong />
                    <MetaChip icon={Clock} label="Fréquence" value={job.cron_expression} code />
                    <MetaChip icon={ActionIcon} label="Action" value={ACTION_LABELS[job.action_type] || job.action_type} />
                    <MetaChip icon={CalendarClock} label="Prochaine" value={formatDateTime(job.next_run_at)} />
                    <MetaChip icon={Activity} label="Exécutions" value={String(job.run_count || 0)} />
                    <MetaChip icon={History} label="Dernière" value={formatDateTime(job.last_run_at)} />
                </div>
                {job.last_status === "error" && job.last_error && <ErrorPanel message={job.last_error} />}
            </div>
            <div className="automation-actions">
                <button onClick={onRun} title="Lancer maintenant" style={iconBtn} disabled={busy}>
                    {busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                </button>
                <button onClick={onToggle} title={job.enabled ? "Désactiver" : "Activer"} style={iconBtn} disabled={busy}>
                    {job.enabled ? <PowerOff size={14} /> : <Power size={14} />}
                </button>
                <button onClick={onEdit} title="Éditer" style={iconBtn} disabled={busy}>
                    <Edit size={14} />
                </button>
                <button onClick={onDelete} title="Supprimer" style={{ ...iconBtn, color: "#DC2626", borderColor: "#FCA5A5" }} disabled={busy}>
                    <Trash2 size={14} />
                </button>
            </div>
        </div>
    );
};

/* ─── Webhooks tab ───────────────────────────────────────────── */
const WebhooksTab: React.FC = () => {
    const { userId } = useKeycloakUser();
    const [items, setItems] = useState<AgentWebhook[]>([]);
    const [agents, setAgents] = useState<AgentConfig[]>([]);
    const [loading, setLoading] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<AgentWebhook | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const refresh = async () => {
        setLoading(true);
        try {
            const data = await listWebhooks();
            setItems(data);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de charger les webhooks");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refresh();
        if (userId) {
            getAgentsByUser(userId)
                .then((raw: any) => {
                    const list = Array.isArray(raw?.agents) ? raw.agents : Array.isArray(raw) ? raw : [];
                    setAgents(list.filter((a: AgentConfig) => !a.agentKey));
                })
                .catch(() => {});
        }
    }, [userId]);

    const copy = async (text: string, label: string = "URL") => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(`${label} copiée`);
        } catch {
            toast.error("Copie impossible");
        }
    };

    const handleToggle = async (wh: AgentWebhook) => {
        setBusyId(wh.id);
        try {
            const updated = await updateWebhook(wh.id, { enabled: !wh.enabled });
            setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            toast.success(updated.enabled ? "Webhook activé" : "Webhook désactivé");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de mettre à jour le webhook");
        } finally {
            setBusyId(null);
        }
    };

    const handleDelete = async (wh: AgentWebhook) => {
        if (!confirm(`Supprimer le webhook "${wh.name}" ?\nL'URL ne fonctionnera plus.`)) return;
        setBusyId(wh.id);
        try {
            await deleteWebhook(wh.id);
            setItems((prev) => prev.filter((x) => x.id !== wh.id));
            toast.success("Webhook supprimé");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de supprimer le webhook");
        } finally {
            setBusyId(null);
        }
    };

    const handleRotate = async (wh: AgentWebhook) => {
        if (!confirm("Régénérer le token ?\nL'ancienne URL ne fonctionnera plus.")) return;
        setBusyId(wh.id);
        try {
            const updated = await rotateWebhookToken(wh.id);
            setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            toast.success("Nouveau token généré");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de régénérer le token");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div>
            <div className="automation-toolbar">
                <div>
                    <h2>Webhooks</h2>
                    <p>
                        Déclenchez un agent depuis un système externe. Variables disponibles :
                        {" "}<code style={cronCode}>{"{{payload.foo}}"}</code>{" "}
                        <code style={cronCode}>{"{{header.X-Bar}}"}</code>
                    </p>
                </div>
                <button
                    onClick={() => {
                        setEditing(null);
                        setShowModal(true);
                    }}
                    style={primaryBtn}
                >
                    <Plus size={14} /> Nouveau webhook
                </button>
            </div>

            <div className="automation-stats">
                <StatCard icon={Webhook} label="Webhooks" value={String(items.length)} />
                <StatCard icon={Power} label="Actifs" value={String(activeCount(items))} />
                <StatCard icon={ShieldCheck} label="Sécurisés HMAC" value={String(items.filter((item) => item.has_secret).length)} />
                <StatCard icon={AlertCircle} label="En erreur" value={String(errorCount(items))} tone={errorCount(items) ? "danger" : "neutral"} />
            </div>

            {loading ? (
                <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
                    <Loader2 size={22} className="spin" style={{ color: "var(--brand-primary, #C43A92)" }} />
                </div>
            ) : items.length === 0 ? (
                <div
                    style={{
                        background: "white",
                        border: "1px dashed #CBD5E1",
                        borderRadius: 12,
                        padding: 40,
                        textAlign: "center",
                        color: "#64748B",
                    }}
                >
                    <Webhook size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
                    <p style={{ margin: 0, fontSize: 13 }}>Aucun webhook.</p>
                    <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                        Créez-en un pour déclencher un agent depuis un système externe.
                    </p>
                </div>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {items.map((wh) => (
                        <WebhookRow
                            key={wh.id}
                            wh={wh}
                            onCopy={(t) => copy(t, "URL")}
                            onToggle={() => handleToggle(wh)}
                            onEdit={() => {
                                setEditing(wh);
                                setShowModal(true);
                            }}
                            onRotate={() => handleRotate(wh)}
                            onDelete={() => handleDelete(wh)}
                            busy={busyId === wh.id}
                        />
                    ))}
                </div>
            )}

            {showModal && (
                <WebhookModal
                    onClose={() => setShowModal(false)}
                    initial={editing}
                    agents={agents}
                    onSaved={(saved) => {
                        if (editing) {
                            setItems((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
                        } else {
                            setItems((prev) => [saved, ...prev]);
                        }
                        setShowModal(false);
                    }}
                />
            )}
        </div>
    );
};

const WebhookRow: React.FC<{
    wh: AgentWebhook;
    onCopy: (text: string) => void;
    onToggle: () => void;
    onEdit: () => void;
    onRotate: () => void;
    onDelete: () => void;
    busy?: boolean;
}> = ({ wh, onCopy, onToggle, onEdit, onRotate, onDelete, busy }) => {
    const ActionIcon = ACTION_ICONS[wh.action_type] || Send;
    return (
    <div className={`automation-card ${wh.last_status === "error" ? "automation-card-error" : ""}`}>
        <div className="automation-card-head">
            <div>
                <div className="automation-card-title-row">
                    <span className="automation-card-title">{wh.name}</span>
                    <span className={statusClass(wh.last_status)}>
                        {wh.last_status === "success" ? <CheckCircle2 size={12} /> : wh.last_status === "error" ? <AlertCircle size={12} /> : <History size={12} />}
                        {statusLabel(wh.last_status)}
                    </span>
                    {!wh.enabled && <span className="automation-badge automation-badge-off">Désactivé</span>}
                    {wh.has_secret && (
                        <span className="automation-badge automation-badge-secure">
                            <Key size={11} />
                            HMAC
                        </span>
                    )}
                </div>
            </div>
            <div className="automation-actions">
                <button onClick={onToggle} title={wh.enabled ? "Désactiver" : "Activer"} style={iconBtn} disabled={busy}>
                    {wh.enabled ? <PowerOff size={14} /> : <Power size={14} />}
                </button>
                <button onClick={onEdit} title="Éditer" style={iconBtn} disabled={busy}>
                    <Edit size={14} />
                </button>
                <button onClick={onRotate} title="Régénérer le token" style={iconBtn} disabled={busy}>
                    {busy ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                </button>
                <button onClick={onDelete} title="Supprimer" style={{ ...iconBtn, color: "#DC2626", borderColor: "#FCA5A5" }} disabled={busy}>
                    <Trash2 size={14} />
                </button>
            </div>
        </div>

        {/* URL row */}
        <div
            style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                padding: "8px 10px",
                marginBottom: 8,
            }}
        >
            <code
                style={{
                    flex: 1,
                    fontFamily: "monospace",
                    fontSize: 12,
                    color: "#0F172A",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                }}
            >
                POST {wh.trigger_url}
            </code>
            <button onClick={() => onCopy(wh.trigger_url)} title="Copier l'URL" style={{ ...iconBtn, width: 28, height: 28 }}>
                <Copy size={12} />
            </button>
        </div>

        <div className="automation-meta-grid">
            <MetaChip icon={Bot} label="Agent" value={wh.agent_name || `Agent ${wh.agent_id}`} strong />
            <MetaChip icon={ActionIcon} label="Action" value={ACTION_LABELS[wh.action_type] || wh.action_type} />
            <MetaChip icon={Clock} label="Dernier appel" value={formatDateTime(wh.last_called_at)} />
            <MetaChip icon={Activity} label="Appels" value={String(wh.call_count || 0)} />
        </div>
        {wh.last_status === "error" && wh.last_error && <ErrorPanel message={wh.last_error} />}
    </div>
    );
};

const WebhookModal: React.FC<{
    onClose: () => void;
    initial: AgentWebhook | null;
    agents: AgentConfig[];
    onSaved: (w: AgentWebhook) => void;
}> = ({ onClose, initial, agents, onSaved }) => {
    const [name, setName] = useState(initial?.name || "");
    const [agentId, setAgentId] = useState<number | null>(initial?.agent_id ?? (agents[0] ? Number((agents[0] as any).id) : null));
    const [prompt, setPrompt] = useState(initial?.prompt_template || "");
    const [actionType, setActionType] = useState<ActionType>(initial?.action_type || "noop");
    const [actionTarget, setActionTarget] = useState<Record<string, any>>(initial?.action_target || {});
    const [secret, setSecret] = useState("");
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        if (!name.trim() || !agentId || !prompt.trim()) {
            toast.error("Champs requis manquants");
            return;
        }
        setSaving(true);
        try {
            const payload = {
                name: name.trim(),
                agent_id: agentId,
                prompt_template: prompt.trim(),
                action_type: actionType,
                action_target: actionTarget,
                secret: secret.trim() || null,
            };
            const saved = initial
                ? await updateWebhook(initial.id, payload)
                : await createWebhook(payload);
            toast.success(initial ? "Webhook mis à jour" : "Webhook créé");
            onSaved(saved);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible d'enregistrer le webhook");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div onClick={onClose} style={overlay}>
            <div onClick={(e) => e.stopPropagation()} style={modal}>
                <h3 style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                    {initial ? "Éditer le webhook" : "Nouveau webhook"}
                </h3>

                <Field label="Nom">
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Notification ticket Zendesk" style={inputStyle} />
                </Field>

                <Field label="Agent à exécuter">
                    <CustomSelect
                        value={agentId ? String(agentId) : ""}
                        options={agents.map((a: any) => ({ value: String(a.id), label: a.name }))}
                        onChange={(v) => setAgentId(v ? Number(v) : null)}
                        placeholder="— sélectionnez —"
                    />
                    {agents.length === 0 && (
                        <small style={{ color: "#DC2626", fontSize: 11 }}>
                            Aucun agent custom. Créez-en un d'abord dans "Agents".
                        </small>
                    )}
                </Field>

                <Field label="Prompt envoyé à l'agent">
                    <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        rows={5}
                        placeholder={"Ex : Un nouveau ticket vient d'arriver de {{payload.customer.email}} :\n\nSujet : {{payload.subject}}\nMessage : {{payload.body}}\n\nClassifie la priorité et propose une réponse."}
                        style={{ ...inputStyle, fontFamily: "inherit" }}
                    />
                    <small style={{ color: "#64748B", fontSize: 11 }}>
                        Utilise <code style={cronCode}>{"{{payload.x.y}}"}</code> pour les champs du JSON, <code style={cronCode}>{"{{header.X-Foo}}"}</code> pour les headers.
                    </small>
                </Field>

                <Field label="Action sur le résultat">
                    <div style={{ marginBottom: 6 }}>
                        <CustomSelect
                            value={actionType}
                            options={(Object.keys(ACTION_LABELS) as ActionType[]).map((k) => ({ value: k, label: ACTION_LABELS[k] }))}
                            onChange={(v) => setActionType(v as ActionType)}
                        />
                    </div>
                    {actionType === "conversation" && (
                        <input
                            value={actionTarget.conversation_id || ""}
                            onChange={(e) => setActionTarget({ ...actionTarget, conversation_id: e.target.value })}
                            placeholder="ID de la conversation (UUID)"
                            style={{ ...inputStyle, fontFamily: "monospace", fontSize: 12 }}
                        />
                    )}
                    {actionType === "email" && (
                        <>
                            <input
                                value={actionTarget.to || ""}
                                onChange={(e) => setActionTarget({ ...actionTarget, to: e.target.value })}
                                placeholder="email@exemple.com"
                                style={{ ...inputStyle, marginBottom: 6 }}
                            />
                            <input
                                value={actionTarget.subject || ""}
                                onChange={(e) => setActionTarget({ ...actionTarget, subject: e.target.value })}
                                placeholder="Sujet de l'email (optionnel)"
                                style={inputStyle}
                            />
                        </>
                    )}
                    {actionType === "slack" && (
                        <input
                            value={actionTarget.channel || ""}
                            onChange={(e) => setActionTarget({ ...actionTarget, channel: e.target.value })}
                            placeholder="#nom-du-canal"
                            style={inputStyle}
                        />
                    )}
                    {actionType === "noop" && (
                        <small style={{ color: "#64748B", fontSize: 11 }}>
                            La sortie sera juste loggée — utile pour tester le payload entrant.
                        </small>
                    )}
                </Field>

                <Field label="Secret HMAC (optionnel — vérification X-Signature)">
                    <input
                        value={secret}
                        onChange={(e) => setSecret(e.target.value)}
                        placeholder={initial?.has_secret ? "(laisser vide pour conserver l'actuel)" : "Laisser vide si pas de signature requise"}
                        style={{ ...inputStyle, fontFamily: "monospace" }}
                    />
                    <small style={{ color: "#64748B", fontSize: 11 }}>
                        Si défini, le système externe doit envoyer un header <code style={cronCode}>X-Signature: sha256=&lt;hmac-hex&gt;</code> calculé sur le body brut avec ce secret.
                    </small>
                </Field>

                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
                    <button onClick={onClose} style={secondaryBtn} disabled={saving}>
                        Annuler
                    </button>
                    <button onClick={handleSave} style={primaryBtn} disabled={saving}>
                        {saving ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                        {initial ? "Enregistrer" : "Créer"}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ─── Recipes tab ──────────────────────────────────────────── */
const OPERATOR_LABELS: Record<RecipeOperator, string> = {
    eq: "égal à (=)",
    neq: "différent de (≠)",
    gt: "supérieur à (>)",
    gte: "supérieur ou égal (≥)",
    lt: "inférieur à (<)",
    lte: "inférieur ou égal (≤)",
    contains: "contient (texte)",
    regex: "regex match",
};

const RecipesTab: React.FC = () => {
    const [items, setItems] = useState<AutomationRecipe[]>([]);
    const [loading, setLoading] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<AutomationRecipe | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const refresh = async () => {
        setLoading(true);
        try {
            setItems(await listRecipes());
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de charger les règles");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refresh();
    }, []);

    const handleToggle = async (r: AutomationRecipe) => {
        setBusyId(r.id);
        try {
            const updated = await updateRecipe(r.id, { enabled: !r.enabled });
            setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            toast.success(updated.enabled ? "Règle activée" : "Règle désactivée");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de mettre à jour la règle");
        } finally {
            setBusyId(null);
        }
    };

    const handleDelete = async (r: AutomationRecipe) => {
        if (!confirm(`Supprimer la règle "${r.name}" ?`)) return;
        setBusyId(r.id);
        try {
            await deleteRecipe(r.id);
            setItems((prev) => prev.filter((x) => x.id !== r.id));
            toast.success("Règle supprimée");
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de supprimer la règle");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div>
            <div className="automation-toolbar">
                <div>
                    <h2>Règles d'automatisation</h2>
                    <p>
                        Exécutez une action après un appel d'outil. Variables :
                        {" "}<code style={cronCode}>{"{{tool.path}}"}</code>{" "}
                        <code style={cronCode}>{"{{value}}"}</code>
                    </p>
                </div>
                <button onClick={() => { setEditing(null); setShowModal(true); }} style={primaryBtn}>
                    <Plus size={14} /> Nouvelle règle
                </button>
            </div>

            <div className="automation-stats">
                <StatCard icon={GitBranch} label="Règles" value={String(items.length)} />
                <StatCard icon={Power} label="Actives" value={String(activeCount(items))} />
                <StatCard icon={ListChecks} label="Déclenchements" value={String(items.reduce((sum, item) => sum + (item.fire_count || 0), 0))} />
                <StatCard icon={AlertCircle} label="En erreur" value={String(errorCount(items))} tone={errorCount(items) ? "danger" : "neutral"} />
            </div>

            {loading ? (
                <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
                    <Loader2 size={22} className="spin" style={{ color: "var(--brand-primary, #C43A92)" }} />
                </div>
            ) : items.length === 0 ? (
                <div
                    style={{
                        background: "white",
                        border: "1px dashed #CBD5E1",
                        borderRadius: 12,
                        padding: 40,
                        textAlign: "center",
                        color: "#64748B",
                    }}
                >
                    <GitBranch size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
                    <p style={{ margin: 0, fontSize: 13 }}>Aucune règle.</p>
                    <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                        « Si l'agent appelle <code style={cronCode}>generate_image</code> alors me notifier sur Slack »…
                    </p>
                </div>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {items.map((r) => (
                        <RecipeRow
                            key={r.id}
                            recipe={r}
                            onToggle={() => handleToggle(r)}
                            onEdit={() => { setEditing(r); setShowModal(true); }}
                            onDelete={() => handleDelete(r)}
                            busy={busyId === r.id}
                        />
                    ))}
                </div>
            )}

            {showModal && (
                <RecipeModal
                    onClose={() => setShowModal(false)}
                    initial={editing}
                    onSaved={(saved) => {
                        if (editing) {
                            setItems((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
                        } else {
                            setItems((prev) => [saved, ...prev]);
                        }
                        setShowModal(false);
                    }}
                />
            )}
        </div>
    );
};

const RecipeRow: React.FC<{
    recipe: AutomationRecipe;
    onToggle: () => void;
    onEdit: () => void;
    onDelete: () => void;
    busy?: boolean;
}> = ({ recipe, onToggle, onEdit, onDelete, busy }) => {
    const conditionText = recipe.condition_path === "$text" || !recipe.condition_path
        ? `sortie ${OPERATOR_LABELS[recipe.condition_operator]} "${recipe.condition_value || ""}"`
        : `${recipe.condition_path} ${OPERATOR_LABELS[recipe.condition_operator]} "${recipe.condition_value || ""}"`;
    const ActionIcon = ACTION_ICONS[recipe.action_type] || Send;

    return (
        <div className={`automation-card ${recipe.last_status === "error" ? "automation-card-error" : ""}`}>
            <div>
                <div className="automation-card-title-row">
                    <span className="automation-card-title">{recipe.name}</span>
                    <span className={statusClass(recipe.last_status)}>
                        {recipe.last_status === "success" ? <CheckCircle2 size={12} /> : recipe.last_status === "error" ? <AlertCircle size={12} /> : <History size={12} />}
                        {statusLabel(recipe.last_status)}
                    </span>
                    {!recipe.enabled && <span className="automation-badge automation-badge-off">Désactivée</span>}
                </div>
                <div style={{ fontSize: 12, color: "#475569", lineHeight: 1.6 }}>
                    <strong>SI</strong> tool <code style={cronCode}>{recipe.trigger_tool}</code>{" "}
                    et <span style={{ color: "#0F172A" }}>{conditionText}</span>{" "}
                    <strong>ALORS</strong> {ACTION_LABELS[recipe.action_type] || recipe.action_type}
                </div>
                <div className="automation-meta-grid" style={{ marginTop: 10 }}>
                    <MetaChip icon={ActionIcon} label="Action" value={ACTION_LABELS[recipe.action_type] || recipe.action_type} />
                    <MetaChip icon={Clock} label="Dernier déclenchement" value={formatDateTime(recipe.last_fired_at)} />
                    <MetaChip icon={Activity} label="Déclenchements" value={String(recipe.fire_count || 0)} />
                </div>
                {recipe.last_status === "error" && recipe.last_error && <ErrorPanel message={recipe.last_error} />}
            </div>
            <div className="automation-actions">
                <button onClick={onToggle} title={recipe.enabled ? "Désactiver" : "Activer"} style={iconBtn} disabled={busy}>
                    {recipe.enabled ? <PowerOff size={14} /> : <Power size={14} />}
                </button>
                <button onClick={onEdit} title="Éditer" style={iconBtn} disabled={busy}>
                    <Edit size={14} />
                </button>
                <button onClick={onDelete} title="Supprimer" style={{ ...iconBtn, color: "#DC2626", borderColor: "#FCA5A5" }} disabled={busy}>
                    <Trash2 size={14} />
                </button>
            </div>
        </div>
    );
};

const COMMON_TOOLS = [
    "generate_document",
    "generate_image",
    "send_email",
    "web_search",
    "tavily_search_results_json",
    "slack_tool",
    "teams_tool",
];

const RecipeModal: React.FC<{
    onClose: () => void;
    initial: AutomationRecipe | null;
    onSaved: (r: AutomationRecipe) => void;
}> = ({ onClose, initial, onSaved }) => {
    const [name, setName] = useState(initial?.name || "");
    const [tool, setTool] = useState(initial?.trigger_tool || COMMON_TOOLS[0]);
    const [path, setPath] = useState(initial?.condition_path || "$text");
    const [operator, setOperator] = useState<RecipeOperator>(initial?.condition_operator || "contains");
    const [value, setValue] = useState(initial?.condition_value || "");
    const [actionType, setActionType] = useState<ActionType>(initial?.action_type || "noop");
    const [actionTarget, setActionTarget] = useState<Record<string, any>>(initial?.action_target || {});
    const [actionTemplate, setActionTemplate] = useState(initial?.action_template || "");
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        if (!name.trim() || !tool.trim()) {
            toast.error("Champs requis manquants");
            return;
        }
        setSaving(true);
        try {
            const payload = {
                name: name.trim(),
                trigger_tool: tool.trim(),
                condition_path: path.trim() || null,
                condition_operator: operator,
                condition_value: value || null,
                action_type: actionType,
                action_target: actionTarget,
                action_template: actionTemplate.trim() || null,
            };
            const saved = initial ? await updateRecipe(initial.id, payload) : await createRecipe(payload);
            toast.success(initial ? "Règle mise à jour" : "Règle créée");
            onSaved(saved);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible d'enregistrer la règle");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div onClick={onClose} style={overlay}>
            <div onClick={(e) => e.stopPropagation()} style={modal}>
                <h3 style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                    {initial ? "Éditer la règle" : "Nouvelle règle"}
                </h3>

                <Field label="Nom">
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Alerter si risque > 70" style={inputStyle} />
                </Field>

                <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: 12, marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                        SI
                    </div>
                    <Field label="Outil déclencheur">
                        <input
                            value={tool}
                            onChange={(e) => setTool(e.target.value)}
                            list="recipe-tools"
                            placeholder="generate_document"
                            style={{ ...inputStyle, fontFamily: "monospace", fontSize: 12 }}
                        />
                        <datalist id="recipe-tools">
                            {COMMON_TOOLS.map((t) => <option key={t} value={t} />)}
                        </datalist>
                    </Field>

                    <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1.5fr", gap: 8 }}>
                        <Field label="Chemin (JSON ou $text)">
                            <input
                                value={path}
                                onChange={(e) => setPath(e.target.value)}
                                placeholder="$text ou data.score"
                                style={{ ...inputStyle, fontFamily: "monospace", fontSize: 12 }}
                            />
                        </Field>
                        <Field label="Opérateur">
                            <CustomSelect
                                value={operator}
                                options={(Object.keys(OPERATOR_LABELS) as RecipeOperator[]).map((op) => ({ value: op, label: OPERATOR_LABELS[op] }))}
                                onChange={(v) => setOperator(v as RecipeOperator)}
                            />
                        </Field>
                        <Field label="Valeur">
                            <input
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                placeholder={operator === "regex" ? "regex pattern" : operator === "contains" ? "texte à chercher" : "70"}
                                style={inputStyle}
                            />
                        </Field>
                    </div>
                </div>

                <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: 12, marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                        ALORS
                    </div>
                    <Field label="Action">
                        <div style={{ marginBottom: 6 }}>
                            <CustomSelect
                                value={actionType}
                                options={(Object.keys(ACTION_LABELS) as ActionType[]).map((k) => ({ value: k, label: ACTION_LABELS[k] }))}
                                onChange={(v) => setActionType(v as ActionType)}
                            />
                        </div>

                        {actionType === "conversation" && (
                            <input
                                value={actionTarget.conversation_id || ""}
                                onChange={(e) => setActionTarget({ ...actionTarget, conversation_id: e.target.value })}
                                placeholder="ID de la conversation (UUID)"
                                style={{ ...inputStyle, fontFamily: "monospace", fontSize: 12 }}
                            />
                        )}
                        {actionType === "email" && (
                            <>
                                <input
                                    value={actionTarget.to || ""}
                                    onChange={(e) => setActionTarget({ ...actionTarget, to: e.target.value })}
                                    placeholder="email@exemple.com"
                                    style={{ ...inputStyle, marginBottom: 6 }}
                                />
                                <input
                                    value={actionTarget.subject || ""}
                                    onChange={(e) => setActionTarget({ ...actionTarget, subject: e.target.value })}
                                    placeholder="Sujet (optionnel)"
                                    style={inputStyle}
                                />
                            </>
                        )}
                        {actionType === "slack" && (
                            <input
                                value={actionTarget.channel || ""}
                                onChange={(e) => setActionTarget({ ...actionTarget, channel: e.target.value })}
                                placeholder="#nom-du-canal"
                                style={inputStyle}
                            />
                        )}
                    </Field>

                    <Field label="Message (optionnel — défaut : la sortie brute)">
                        <textarea
                            value={actionTemplate}
                            onChange={(e) => setActionTemplate(e.target.value)}
                            rows={3}
                            placeholder={"Ex : Alerte ! Risque détecté : {{value}}\n\nDétail :\n{{tool.$text}}"}
                            style={{ ...inputStyle, fontFamily: "inherit" }}
                        />
                        <small style={{ color: "#64748B", fontSize: 11 }}>
                            <code style={cronCode}>{"{{value}}"}</code> = valeur testée · <code style={cronCode}>{"{{tool.$text}}"}</code> = sortie brute · <code style={cronCode}>{"{{tool.path}}"}</code> = champ JSON
                        </small>
                    </Field>
                </div>

                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
                    <button onClick={onClose} style={secondaryBtn} disabled={saving}>
                        Annuler
                    </button>
                    <button onClick={handleSave} style={primaryBtn} disabled={saving}>
                        {saving ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                        {initial ? "Enregistrer" : "Créer"}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ─── Create / edit modal ────────────────────────────────────── */
const ScheduleModal: React.FC<{
    onClose: () => void;
    initial: ScheduledAgentJob | null;
    agents: AgentConfig[];
    onSaved: (s: ScheduledAgentJob) => void;
}> = ({ onClose, initial, agents, onSaved }) => {
    const [name, setName] = useState(initial?.name || "");
    const [agentId, setAgentId] = useState<number | null>(initial?.agent_id ?? (agents[0] ? Number((agents[0] as any).id) : null));
    const [cron, setCron] = useState(initial?.cron_expression || CRON_PRESETS[0].value);
    const [prompt, setPrompt] = useState(initial?.prompt_template || "");
    const [actionType, setActionType] = useState<ActionType>(initial?.action_type || "conversation");
    const [actionTarget, setActionTarget] = useState<Record<string, any>>(initial?.action_target || {});
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        if (!name.trim() || !agentId || !cron.trim() || !prompt.trim()) {
            toast.error("Champs requis manquants");
            return;
        }
        setSaving(true);
        try {
            const payload = {
                name: name.trim(),
                agent_id: agentId,
                cron_expression: cron.trim(),
                prompt_template: prompt.trim(),
                action_type: actionType,
                action_target: actionTarget,
            };
            const saved = initial
                ? await updateSchedule(initial.id, payload)
                : await createSchedule(payload);
            toast.success(initial ? "Planification mise à jour" : "Planification créée");
            onSaved(saved);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible d'enregistrer la planification");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div onClick={onClose} style={overlay}>
            <div onClick={(e) => e.stopPropagation()} style={modal}>
                <h3 style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                    {initial ? "Éditer la planification" : "Nouvelle planification"}
                </h3>

                <Field label="Nom">
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Rapport finance hebdo" style={inputStyle} />
                </Field>

                <Field label="Agent à exécuter">
                    <CustomSelect
                        value={agentId ? String(agentId) : ""}
                        options={agents.map((a: any) => ({ value: String(a.id), label: a.name }))}
                        onChange={(v) => setAgentId(v ? Number(v) : null)}
                        placeholder="— sélectionnez —"
                    />
                    {agents.length === 0 && (
                        <small style={{ color: "#DC2626", fontSize: 11 }}>
                            Aucun agent custom. Créez-en un d'abord dans "Agents".
                        </small>
                    )}
                </Field>

                <Field label="Fréquence">
                    <div style={{ marginBottom: 6 }}>
                        <CustomSelect
                            value={CRON_PRESETS.find((p) => p.value === cron)?.value || ""}
                            options={CRON_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
                            onChange={(v) => setCron(v || cron)}
                            placeholder="— Custom (cron ci-dessous) —"
                        />
                    </div>
                    <input
                        value={cron}
                        onChange={(e) => setCron(e.target.value)}
                        placeholder="0 9 * * 1"
                        style={{ ...inputStyle, fontFamily: "monospace" }}
                    />
                    <small style={{ color: "#64748B", fontSize: 11 }}>
                        Format cron 5 champs (UTC). Ex: <code>0 9 * * 1</code> = chaque lundi 09:00
                    </small>
                </Field>

                <Field label="Prompt envoyé à l'agent">
                    <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        rows={4}
                        placeholder="Ex : Génère un résumé quotidien des emails reçus, classe par priorité, et liste les actions à mener."
                        style={{ ...inputStyle, fontFamily: "inherit" }}
                    />
                </Field>

                <Field label="Action sur le résultat">
                    <div style={{ marginBottom: 6 }}>
                        <CustomSelect
                            value={actionType}
                            options={(Object.keys(ACTION_LABELS) as ActionType[]).map((k) => ({ value: k, label: ACTION_LABELS[k] }))}
                            onChange={(v) => setActionType(v as ActionType)}
                        />
                    </div>

                    {actionType === "conversation" && (
                        <input
                            value={actionTarget.conversation_id || ""}
                            onChange={(e) => setActionTarget({ ...actionTarget, conversation_id: e.target.value })}
                            placeholder="ID de la conversation (UUID)"
                            style={{ ...inputStyle, fontFamily: "monospace", fontSize: 12 }}
                        />
                    )}
                    {actionType === "email" && (
                        <>
                            <input
                                value={actionTarget.to || ""}
                                onChange={(e) => setActionTarget({ ...actionTarget, to: e.target.value })}
                                placeholder="email@exemple.com"
                                style={{ ...inputStyle, marginBottom: 6 }}
                            />
                            <input
                                value={actionTarget.subject || ""}
                                onChange={(e) => setActionTarget({ ...actionTarget, subject: e.target.value })}
                                placeholder="Sujet de l'email (optionnel)"
                                style={inputStyle}
                            />
                        </>
                    )}
                    {actionType === "slack" && (
                        <input
                            value={actionTarget.channel || ""}
                            onChange={(e) => setActionTarget({ ...actionTarget, channel: e.target.value })}
                            placeholder="#nom-du-canal"
                            style={inputStyle}
                        />
                    )}
                    {actionType === "noop" && (
                        <small style={{ color: "#64748B", fontSize: 11 }}>
                            La sortie sera juste loggée — utile pour tester avant de brancher une action.
                        </small>
                    )}
                </Field>

                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
                    <button onClick={onClose} style={secondaryBtn} disabled={saving}>
                        Annuler
                    </button>
                    <button onClick={handleSave} style={primaryBtn} disabled={saving}>
                        {saving ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                        {initial ? "Enregistrer" : "Créer"}
                    </button>
                </div>
            </div>
        </div>
    );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div style={{ marginBottom: 12 }}>
        <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>{label}</label>
        {children}
    </div>
);

const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "9px 12px",
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    fontSize: 13,
    background: "white",
    outline: "none",
    boxSizing: "border-box",
};

const primaryBtn: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "9px 14px",
    background: "var(--brand-primary, #C43A92)",
    color: "white",
    border: "none",
    borderRadius: 8,
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
};

const secondaryBtn: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "9px 14px",
    background: "white",
    color: "#475569",
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
};

const iconBtn: React.CSSProperties = {
    width: 32,
    height: 32,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid #E2E8F0",
    background: "white",
    borderRadius: 8,
    cursor: "pointer",
    color: "#475569",
};

const overlay: React.CSSProperties = {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.5)",
    backdropFilter: "blur(2px)",
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
};

const modal: React.CSSProperties = {
    background: "white",
    borderRadius: 16,
    padding: 22,
    width: "min(560px, 100%)",
    maxHeight: "90vh",
    overflowY: "auto",
    boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
};

const cronCode: React.CSSProperties = {
    fontFamily: "monospace",
    fontSize: 11,
    background: "#F1F5F9",
    padding: "1px 6px",
    borderRadius: 4,
    color: "#0F172A",
};

const badgeOk: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "2px 8px",
    background: "#DCFCE7",
    color: "#166534",
    borderRadius: 999,
    fontSize: 10,
    fontWeight: 600,
};

const badgeKo: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "2px 8px",
    background: "#FEE2E2",
    color: "#991B1B",
    borderRadius: 999,
    fontSize: 10,
    fontWeight: 600,
};

const badgeOff: React.CSSProperties = {
    padding: "2px 8px",
    background: "#F1F5F9",
    color: "#64748B",
    borderRadius: 999,
    fontSize: 10,
    fontWeight: 600,
};

export default AutomationsPage;


/**
 * Workflows Tab — Visual automation builder with React Flow
 * Nodes: Trigger, Agent, Condition, End
 * Sequential execution v0.1 with shared context
 */
const WorkflowsTab: React.FC = () => {
    const [workflows, setWorkflows] = useState<AutomationWorkflow[]>([]);
    const [selectedWorkflow, setSelectedWorkflow] = useState<AutomationWorkflow | null>(null);
    const [selectedWorkflowRuns, setSelectedWorkflowRuns] = useState<WorkflowRun[]>([]);
    const [isCreating, setIsCreating] = useState(false);
    const [newWorkflowName, setNewWorkflowName] = useState("");
    const [loading, setLoading] = useState(true);
    const [subTab, setSubTab] = useState<"list" | "editor" | "runs">("list");
    const [runningWorkflowId, setRunningWorkflowId] = useState<number | null>(null);

    // Load workflows on mount
    useEffect(() => {
        loadWorkflows();
    }, []);

    const loadWorkflows = async () => {
        setLoading(true);
        try {
            const data = await listWorkflows();
            setWorkflows(data);
        } catch (err) {
            toast.error("Erreur lors du chargement des workflows");
        } finally {
            setLoading(false);
        }
    };

    const handleCreateWorkflow = async () => {
        if (!newWorkflowName.trim()) {
            toast.error("Veuillez entrer un nom");
            return;
        }
        try {
            const newWorkflow = await createWorkflow({
                name: newWorkflowName,
                description: "",
                definition: { nodes: [], edges: [] },
            });
            setWorkflows([...workflows, newWorkflow]);
            setSelectedWorkflow(newWorkflow);
            setSubTab("editor");
            setIsCreating(false);
            setNewWorkflowName("");
            toast.success("Workflow créé");
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Erreur lors de la création");
        }
    };

    const handleDeleteWorkflow = async (id: number) => {
        if (!confirm("Êtes-vous sûr de vouloir supprimer ce workflow ?")) return;
        try {
            await deleteWorkflow(id);
            setWorkflows(workflows.filter((w) => w.id !== id));
            if (selectedWorkflow?.id === id) {
                setSelectedWorkflow(null);
                setSubTab("list");
            }
            toast.success("Workflow supprimé");
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Erreur lors de la suppression");
        }
    };

    const handleEditWorkflow = (workflow: AutomationWorkflow) => {
        setSelectedWorkflow(workflow);
        setSubTab("editor");
    };

    const handleViewRuns = async (workflow: AutomationWorkflow) => {
        setSelectedWorkflow(workflow);
        setSubTab("runs");
        try {
            const runs = await listWorkflowRuns(workflow.id, 25);
            setSelectedWorkflowRuns(runs);
        } catch (err) {
            toast.error("Erreur lors du chargement des runs");
        }
    };

    const handleRunWorkflow = async (workflow: AutomationWorkflow) => {
        setRunningWorkflowId(workflow.id);
        try {
            await runWorkflow(workflow.id);
            toast.success("Workflow lancé");
            await loadWorkflows();
            window.setTimeout(loadWorkflows, 2500);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Erreur lors du lancement");
        } finally {
            setRunningWorkflowId(null);
        }
    };

    // List view
    if (subTab === "list") {
        return (
            <div>
                {/* Create dialog */}
                {isCreating && (
                    <div onClick={() => setIsCreating(false)} style={overlay}>
                        <div onClick={(e) => e.stopPropagation()} style={modal}>
                            <h3 style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                                Créer un nouveau workflow
                            </h3>
                            <input
                                type="text"
                                placeholder="Nom du workflow"
                                value={newWorkflowName}
                                onChange={(e) => setNewWorkflowName(e.target.value)}
                                style={{ ...inputStyle, marginBottom: 16 }}
                                autoFocus
                            />
                            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                                <button onClick={() => setIsCreating(false)} style={secondaryBtn}>
                                    Annuler
                                </button>
                                <button onClick={handleCreateWorkflow} style={primaryBtn}>
                                    <Plus size={14} />
                                    Créer
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Header */}
                <div className="automation-toolbar">
                    <div>
                        <h2>Workflows visuels</h2>
                        <p>Construisez des scénarios multi-agents avec traces, runs et erreurs visibles.</p>
                    </div>
                    <button onClick={() => setIsCreating(true)} style={primaryBtn}>
                        <Plus size={14} />
                        Nouveau workflow
                    </button>
                </div>

                <div className="automation-stats">
                    <StatCard icon={Workflow} label="Workflows" value={String(workflows.length)} />
                    <StatCard icon={Power} label="Actifs" value={String(activeCount(workflows))} />
                    <StatCard icon={Activity} label="Runs" value={String(workflows.reduce((sum, item) => sum + (item.run_count || 0), 0))} />
                    <StatCard icon={AlertCircle} label="En erreur" value={String(errorCount(workflows))} tone={errorCount(workflows) ? "danger" : "neutral"} />
                </div>

                {/* Workflows list */}
                {loading ? (
                    <div style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                        <Loader2 size={24} className="spin" style={{ margin: "0 auto 12px" }} />
                        Chargement...
                    </div>
                ) : workflows.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "40px 20px", background: "#F9FAFB", borderRadius: 8, border: "2px dashed #E2E8F0", color: "#64748B" }}>
                        <p>Aucun workflow créé</p>
                        <button onClick={() => setIsCreating(true)} style={primaryBtn}>
                            <Plus size={14} />
                            Créer le premier workflow
                        </button>
                    </div>
                ) : (
                    <div className="automation-workflow-grid">
                        {workflows.map((workflow) => (
                            <div key={workflow.id} className={`automation-workflow-card ${workflow.last_status === "error" ? "automation-card-error" : ""}`}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#0F172A" }}>
                                        {workflow.name}
                                    </h4>
                                    <span className={workflow.enabled ? "automation-badge automation-badge-ok" : "automation-badge automation-badge-off"}>
                                        {workflow.enabled ? "Activé" : "Désactivé"}
                                    </span>
                                </div>
                                {workflow.description && (
                                    <p style={{ margin: "0 0 12px", fontSize: 13, color: "#64748B", lineHeight: 1.4 }}>
                                        {workflow.description}
                                    </p>
                                )}
                                <div className="automation-workflow-metrics">
                                    <MetaChip icon={Activity} label="Runs" value={String(workflow.run_count || 0)} />
                                    <MetaChip icon={History} label="Dernier" value={formatDateTime(workflow.last_run_at)} />
                                    <span className={statusClass(workflow.last_status)}>
                                        {workflow.last_status === "success" ? <CheckCircle2 size={12} /> : workflow.last_status === "error" ? <AlertCircle size={12} /> : <History size={12} />}
                                        {statusLabel(workflow.last_status)}
                                    </span>
                                </div>
                                {workflow.last_status === "error" && workflow.last_error && <ErrorPanel message={workflow.last_error} />}
                                <div style={{ display: "flex", gap: 8 }}>
                                    <button onClick={() => handleRunWorkflow(workflow)} style={{ ...secondaryBtn, flex: 1 }} disabled={runningWorkflowId === workflow.id}>
                                        {runningWorkflowId === workflow.id ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                                        Lancer
                                    </button>
                                    <button onClick={() => handleEditWorkflow(workflow)} style={{ ...secondaryBtn, flex: 1 }}>
                                        <Edit size={14} />
                                        Éditer
                                    </button>
                                    <button onClick={() => handleViewRuns(workflow)} style={{ ...secondaryBtn, flex: 1 }}>
                                        <Clock size={14} />
                                        Runs
                                    </button>
                                    <button onClick={() => handleDeleteWorkflow(workflow.id)} style={{ ...secondaryBtn, flex: 1, color: "#EF4444", borderColor: "#FCA5A5" }}>
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    // Editor view
    if (subTab === "editor" && selectedWorkflow) {
        return (
            <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                        Éditeur : {selectedWorkflow.name}
                    </h3>
                    <button onClick={() => { setSelectedWorkflow(null); setSubTab("list"); }} style={secondaryBtn}>
                        ← Retour
                    </button>
                </div>
                <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #D8E1EC", height: "calc(100vh - 260px)", minHeight: 620, overflow: "hidden", boxShadow: "0 18px 48px rgba(15, 23, 42, 0.08)" }}>
                    <WorkflowEditor
                        workflowId={selectedWorkflow.id}
                        definition={selectedWorkflow.definition}
                        onSave={() => {
                            loadWorkflows();
                        }}
                        onRun={() => {
                            loadWorkflows();
                        }}
                    />
                </div>
            </div>
        );
    }

    // Runs view
    if (subTab === "runs" && selectedWorkflow) {
        return (
            <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
                        Runs : {selectedWorkflow.name}
                    </h3>
                    <button onClick={() => { setSelectedWorkflow(null); setSubTab("list"); }} style={secondaryBtn}>
                        ← Retour
                    </button>
                </div>

                {selectedWorkflowRuns.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "40px 20px", background: "#F9FAFB", borderRadius: 8, color: "#64748B" }}>
                        Aucun run pour ce workflow
                    </div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        {selectedWorkflowRuns.map((run) => (
                            <div key={run.id} style={{ background: "#fff", border: `1px solid ${run.status === "success" ? "#D1FAE5" : run.status === "error" ? "#FEE2E2" : "#FEF3C7"}`, borderLeft: `4px solid ${run.status === "success" ? "#10B981" : run.status === "error" ? "#EF4444" : "#F59E0B"}`, borderRadius: 8, padding: 16 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 14 }}>
                                        {run.status === "success" && <CheckCircle2 size={18} color="#10B981" />}
                                        {run.status === "error" && <AlertCircle size={18} color="#EF4444" />}
                                        {run.status === "running" && <Loader2 size={18} color="#F59E0B" className="spin" />}
                                        <span style={{ textTransform: "capitalize" }}>{run.status}</span>
                                    </div>
                                    <span style={{ fontSize: 12, color: "#64748B" }}>
                                        {new Date(run.started_at).toLocaleString("fr-FR")}
                                    </span>
                                </div>

                                {run.error && (
                                    <div style={{ background: "#FEE2E2", border: "1px solid #FECACA", borderRadius: 6, padding: 10, marginBottom: 12, fontSize: 13, color: "#7F1D1D" }}>
                                        <strong>Erreur :</strong> {run.error}
                                    </div>
                                )}

                                {run.trace && run.trace.length > 0 && (
                                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #E2E8F0" }}>
                                        <div style={{ fontSize: 12, fontWeight: 700, color: "#64748B", marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>
                                            Trace d'exécution
                                        </div>
                                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                            {run.trace.map((node, idx) => (
                                                <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", background: "#F9FAFB", borderRadius: 4, fontSize: 12, borderLeft: `3px solid ${node.status === "success" ? "#10B981" : "#EF4444"}` }}>
                                                    <span style={{ fontWeight: 600, flex: 1 }}>{node.label}</span>
                                                    <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "#64748B" }}>
                                                        {node.status}
                                                    </span>
                                                    {node.ms && <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 600 }}>{node.ms}ms</span>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {run.finished_at && (
                                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #E2E8F0", fontSize: 12, color: "#64748B" }}>
                                        Durée :{" "}
                                        {Math.round(
                                            (new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000
                                        )}
                                        s
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    return null;
};
