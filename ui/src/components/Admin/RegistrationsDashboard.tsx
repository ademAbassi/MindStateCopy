import React, { useEffect, useState, useCallback } from "react";
import {
  listRegistrations,
  getRegistrationStats,
  activateRegistration,
  rejectRegistration,
  deleteRegistration,
  changePlan,
  Registration,
  RegistrationStats,
} from "../../api/registrations";
import {
  IconUserCheck,
  IconUserX,
  IconClock,
  IconUsers,
  IconSearch,
  IconCheck,
  IconX,
  IconTrash,
  IconRefresh,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconNote,
  IconSwitchHorizontal,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import "./Admin.css";

const ROWS_PER_PAGE = 10;

const planColors: Record<string, string> = {
  starter: "bg-blue-100 text-blue-700",
  pro: "bg-[#FFF0F5] text-[var(--brand-primary)]",
  entreprise: "bg-amber-100 text-amber-700",
};

const statusConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pending: {
    label: "En attente",
    color: "bg-yellow-100 text-yellow-700",
    icon: <IconClock size={14} />,
  },
  activated: {
    label: "Activé",
    color: "bg-green-100 text-green-700",
    icon: <IconCheck size={14} />,
  },
  rejected: {
    label: "Rejeté",
    color: "bg-red-100 text-red-700",
    icon: <IconX size={14} />,
  },
};

export default function RegistrationsDashboard() {
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [stats, setStats] = useState<RegistrationStats>({ total: 0, pending: 0, activated: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedReg, setSelectedReg] = useState<Registration | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [regs, st] = await Promise.all([
        listRegistrations(filter === "all" ? undefined : filter),
        getRegistrationStats(),
      ]);
      setRegistrations(regs);
      setStats(st);
    } catch (e) {
      toast.error("Erreur de chargement");
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filter by search
  const filtered = registrations.filter((r) => {
    const q = search.toLowerCase();
    return (
      r.first_name.toLowerCase().includes(q) ||
      r.last_name.toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q) ||
      r.company.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE));
  const paginated = filtered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

  const handleActivate = async (reg: Registration) => {
    if (!window.confirm(`Activer le compte de ${reg.first_name} ${reg.last_name} (${reg.email}) ?\n\nPlan: ${reg.plan_label} — ${reg.amount} DT/mois`)) return;
    setActionLoading(reg.id);
    try {
      await activateRegistration(reg.id);
      toast.success(`Compte activé : ${reg.email}`);
      fetchData();
    } catch (e: any) {
      toast.error(e.response?.data?.detail || "Erreur d'activation");
    }
    setActionLoading(null);
  };

  const handleReject = async (reg: Registration) => {
    if (!window.confirm(`Rejeter l'inscription de ${reg.first_name} ${reg.last_name} (${reg.email}) ?\n\nCela supprimera son compte Keycloak.`)) return;
    setActionLoading(reg.id);
    try {
      await rejectRegistration(reg.id);
      toast.success(`Inscription rejetée : ${reg.email}`);
      fetchData();
    } catch (e: any) {
      toast.error(e.response?.data?.detail || "Erreur");
    }
    setActionLoading(null);
  };

  const handleChangePlan = async (reg: Registration, newPlan: string) => {
    const planLabels: Record<string, string> = { starter: "Starter", pro: "Pro", entreprise: "Entreprise" };
    if (!window.confirm(`Changer le plan de ${reg.first_name} ${reg.last_name} de ${reg.plan_label} vers ${planLabels[newPlan]} ?`)) return;
    setActionLoading(reg.id);
    try {
      await changePlan(reg.id, newPlan);
      toast.success(`Plan changé vers ${planLabels[newPlan]}`);
      fetchData();
    } catch (e: any) {
      toast.error(e.response?.data?.detail || "Erreur de changement de plan");
    }
    setActionLoading(null);
  };

  const handleDelete = async (reg: Registration) => {
    if (!window.confirm(`Supprimer définitivement l'enregistrement de ${reg.email} ?`)) return;
    try {
      await deleteRegistration(reg.id);
      toast.success("Enregistrement supprimé");
      fetchData();
    } catch (e) {
      toast.error("Erreur de suppression");
    }
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
            Inscriptions SaaS
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Gestion des inscriptions et activation des comptes
          </p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
          style={{ background: "#534AB7", color: "#fff" }}
        >
          <IconRefresh size={16} className={loading ? "animate-spin" : ""} />
          Actualiser
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total"
          value={stats.total}
          icon={<IconUsers size={22} />}
          color="#534AB7"
          bgColor="#EEEDFE"
          onClick={() => { setFilter("all"); setPage(1); }}
          active={filter === "all"}
        />
        <StatCard
          label="En attente"
          value={stats.pending}
          icon={<IconClock size={22} />}
          color="#D97706"
          bgColor="#FEF3C7"
          onClick={() => { setFilter("pending"); setPage(1); }}
          active={filter === "pending"}
        />
        <StatCard
          label="Activés"
          value={stats.activated}
          icon={<IconUserCheck size={22} />}
          color="#059669"
          bgColor="#D1FAE5"
          onClick={() => { setFilter("activated"); setPage(1); }}
          active={filter === "activated"}
        />
        <StatCard
          label="Rejetés"
          value={stats.rejected}
          icon={<IconUserX size={22} />}
          color="#DC2626"
          bgColor="#FEE2E2"
          onClick={() => { setFilter("rejected"); setPage(1); }}
          active={filter === "rejected"}
        />
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Rechercher par nom, email ou entreprise..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="admin-input pl-10"
          style={{ maxWidth: 400 }}
        />
      </div>

      {/* Table (hidden on mobile, visible on sm+) */}
      <div className="admin-table-wrapper bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full admin-table">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-700/50 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <th className="py-3 px-4">Utilisateur</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Entreprise</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Montant</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <IconRefresh size={18} className="animate-spin" />
                      Chargement...
                    </div>
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-gray-400">
                    Aucune inscription trouvée
                  </td>
                </tr>
              ) : (
                paginated.map((reg) => {
                  const sc = statusConfig[reg.status] || statusConfig.pending;
                  const pc = planColors[reg.plan] || planColors.starter;
                  const isLoading = actionLoading === reg.id;

                  return (
                    <tr
                      key={reg.id}
                      className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
                            style={{ background: "#534AB7" }}
                          >
                            {reg.first_name[0]}{reg.last_name[0]}
                          </div>
                          <span className="font-medium text-sm text-gray-900 dark:text-white">
                            {reg.first_name} {reg.last_name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-300">
                        {reg.email}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-300">
                        {reg.company || "—"}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${pc}`}>
                          {reg.plan_label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-gray-900 dark:text-white">
                        {reg.amount} DT
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${sc.color}`}>
                          {sc.icon}
                          {sc.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500">
                        {formatDate(reg.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          {/* View detail */}
                          <button
                            onClick={() => { setSelectedReg(reg); setShowDetail(true); }}
                            className="admin-action-btn p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition"
                            title="Voir détails"
                          >
                            <IconEye size={16} />
                          </button>

                          {reg.status === "pending" && (
                            <>
                              <button
                                onClick={() => handleActivate(reg)}
                                disabled={isLoading}
                                className="admin-action-btn p-1.5 rounded-lg hover:bg-green-50 text-green-600 transition disabled:opacity-50"
                                title="Activer le compte"
                              >
                                <IconUserCheck size={16} />
                              </button>
                              <button
                                onClick={() => handleReject(reg)}
                                disabled={isLoading}
                                className="admin-action-btn p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition disabled:opacity-50"
                                title="Rejeter"
                              >
                                <IconUserX size={16} />
                              </button>
                            </>
                          )}

                          {reg.status === "activated" && (
                            <PlanSwitcher reg={reg} onChangePlan={handleChangePlan} isLoading={isLoading} />
                          )}

                          {reg.status !== "pending" && (
                            <button
                              onClick={() => handleDelete(reg)}
                              className="admin-action-btn p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition"
                              title="Supprimer"
                            >
                              <IconTrash size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination (table view) */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/30">
            <span className="text-xs text-gray-500">
              {filtered.length} inscription{filtered.length > 1 ? "s" : ""} — Page {page}/{totalPages}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-30 transition"
              >
                <IconChevronLeft size={16} />
              </button>
              <button
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-30 transition"
              >
                <IconChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Card Layout (visible only on small screens) */}
      <div className="admin-cards-mobile">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-gray-400">
            <IconRefresh size={18} className="animate-spin mr-2" />
            Chargement...
          </div>
        ) : paginated.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            Aucune inscription trouvée
          </div>
        ) : (
          paginated.map((reg) => {
            const sc = statusConfig[reg.status] || statusConfig.pending;
            const pc = planColors[reg.plan] || planColors.starter;
            const isLoadingReg = actionLoading === reg.id;

            return (
              <div
                key={reg.id}
                className="admin-mobile-card rounded-xl border border-gray-700 p-4 mb-3"
                style={{ background: "#1a1a2e" }}
              >
                {/* Top: Avatar + Name + Email + Company */}
                <div className="flex items-start gap-3 mb-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
                    style={{ background: "#534AB7" }}
                  >
                    {reg.first_name[0]}{reg.last_name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white text-sm truncate">
                      {reg.first_name} {reg.last_name}
                    </div>
                    <div className="text-xs text-gray-400 truncate">{reg.email}</div>
                    {reg.company && (
                      <div className="text-xs text-gray-500 truncate">{reg.company}</div>
                    )}
                  </div>
                </div>

                {/* Middle: Badges row */}
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${pc}`}>
                    {reg.plan_label}
                  </span>
                  <span className="text-xs font-semibold text-white">
                    {reg.amount} DT
                  </span>
                  {reg.payment_method && (
                    <span className="text-xs text-gray-400">
                      {reg.payment_method}
                    </span>
                  )}
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${sc.color}`}>
                    {sc.icon}
                    {sc.label}
                  </span>
                </div>

                {/* Date */}
                <div className="text-xs text-gray-500 mb-3">
                  {formatDate(reg.created_at)}
                </div>

                {/* Action buttons */}
                <div className="admin-mobile-card-actions flex flex-wrap gap-2">
                  <button
                    onClick={() => { setSelectedReg(reg); setShowDetail(true); }}
                    className="admin-mobile-action-btn flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition"
                    style={{ background: "#2a2a4a", color: "#a0a0c0" }}
                  >
                    <IconEye size={14} />
                    Détails
                  </button>

                  {reg.status === "pending" && (
                    <>
                      <button
                        onClick={() => handleActivate(reg)}
                        disabled={isLoadingReg}
                        className="admin-mobile-action-btn flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white transition disabled:opacity-50"
                        style={{ background: "#059669" }}
                      >
                        <IconUserCheck size={14} />
                        Activer
                      </button>
                      <button
                        onClick={() => handleReject(reg)}
                        disabled={isLoadingReg}
                        className="admin-mobile-action-btn flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white transition disabled:opacity-50"
                        style={{ background: "#DC2626" }}
                      >
                        <IconUserX size={14} />
                        Rejeter
                      </button>
                    </>
                  )}

                  {reg.status === "activated" && (
                    <PlanSwitcher reg={reg} onChangePlan={handleChangePlan} isLoading={isLoadingReg} />
                  )}

                  {reg.status !== "pending" && (
                    <button
                      onClick={() => handleDelete(reg)}
                      className="admin-mobile-action-btn flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition"
                      style={{ background: "#2a2a4a", color: "#f87171" }}
                    >
                      <IconTrash size={14} />
                      Supprimer
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Pagination (card view) */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between py-3">
            <span className="text-xs text-gray-500">
              {filtered.length} inscription{filtered.length > 1 ? "s" : ""} — Page {page}/{totalPages}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg hover:bg-gray-700 disabled:opacity-30 transition text-gray-400"
              >
                <IconChevronLeft size={16} />
              </button>
              <button
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg hover:bg-gray-700 disabled:opacity-30 transition text-gray-400"
              >
                <IconChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {showDetail && selectedReg && (
        <DetailModal
          reg={selectedReg}
          onClose={() => setShowDetail(false)}
          onActivate={() => { setShowDetail(false); handleActivate(selectedReg); }}
          onReject={() => { setShowDetail(false); handleReject(selectedReg); }}
          onChangePlan={(newPlan: string) => { setShowDetail(false); handleChangePlan(selectedReg, newPlan); }}
          formatDate={formatDate}
        />
      )}
    </div>
  );
}

// ── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label, value, icon, color, bgColor, onClick, active,
}: {
  label: string; value: number; icon: React.ReactNode;
  color: string; bgColor: string; onClick: () => void; active: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`stat-card flex items-center gap-4 p-4 rounded-xl border transition-all text-left w-full
        ${active
          ? "border-2 shadow-md"
          : "border-gray-200 dark:border-gray-700 hover:shadow-sm"
        }`}
      style={active ? { borderColor: color, background: bgColor + "40" } : { background: "#fff" }}
    >
      <div
        className="admin-card-icon w-11 h-11 rounded-xl flex items-center justify-center"
        style={{ background: bgColor, color }}
      >
        {icon}
      </div>
      <div>
        <div className="text-2xl font-bold" style={{ color }}>
          {value}
        </div>
        <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
          {label}
        </div>
      </div>
    </button>
  );
}

// ── Detail Modal ─────────────────────────────────────────────────────────────

function DetailModal({
  reg, onClose, onActivate, onReject, onChangePlan, formatDate,
}: {
  reg: Registration;
  onClose: () => void;
  onActivate: () => void;
  onReject: () => void;
  onChangePlan: (plan: string) => void;
  formatDate: (d: string | null) => string;
}) {
  const sc = statusConfig[reg.status] || statusConfig.pending;
  const planCfg: Record<string, { messages: string; models: string; users: string }> = {
    starter: { messages: "500 / mois", models: "GPT-5", users: "1" },
    pro: { messages: "5 000 / mois", models: "GPT-5 Pro, Claude, Grok", users: "10" },
    entreprise: { messages: "Illimités", models: "Publics + Privés", users: "Illimités" },
  };
  const cfg = planCfg[reg.plan] || planCfg.starter;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">
            Détail de l'inscription
          </h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition">
            <IconX size={20} className="text-gray-400" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* User info */}
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-bold text-white"
              style={{ background: "#534AB7" }}
            >
              {reg.first_name[0]}{reg.last_name[0]}
            </div>
            <div>
              <div className="font-bold text-gray-900 dark:text-white text-lg">
                {reg.first_name} {reg.last_name}
              </div>
              <div className="text-sm text-gray-500">{reg.email}</div>
              {reg.company && <div className="text-sm text-gray-400">{reg.company}</div>}
            </div>
          </div>

          {/* Status + Plan */}
          <div className="flex gap-3">
            <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${sc.color}`}>
              {sc.icon} {sc.label}
            </span>
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${planColors[reg.plan] || planColors.starter}`}>
              {reg.plan_label} — {reg.amount} DT/mois
            </span>
          </div>

          {/* Plan details */}
          <div className="bg-gray-50 dark:bg-gray-700/40 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Détails du plan
            </div>
            <Row label="Messages" value={cfg.messages} />
            <Row label="Modèles LLM" value={cfg.models} />
            <Row label="Utilisateurs" value={cfg.users} />
            <Row label="Paiement" value={reg.payment_method || "Non spécifié"} />
          </div>

          {/* Dates */}
          <div className="space-y-1 text-sm">
            <Row label="Inscrit le" value={formatDate(reg.created_at)} />
            {reg.activated_at && <Row label="Activé le" value={formatDate(reg.activated_at)} />}
            {reg.keycloak_user_id && (
              <Row label="Keycloak ID" value={reg.keycloak_user_id} mono />
            )}
          </div>

          {/* Notes */}
          {reg.notes && (
            <div className="flex items-start gap-2 text-sm text-gray-500 bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-lg">
              <IconNote size={16} className="text-yellow-500 mt-0.5 flex-shrink-0" />
              {reg.notes}
            </div>
          )}
        </div>

        {/* Footer actions */}
        {reg.status === "pending" && (
          <div className="flex gap-3 px-6 py-4 border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={onActivate}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white transition"
              style={{ background: "#059669" }}
            >
              <IconUserCheck size={18} />
              Activer le compte
            </button>
            <button
              onClick={onReject}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white bg-red-500 hover:bg-red-600 transition"
            >
              <IconUserX size={18} />
              Rejeter
            </button>
          </div>
        )}

        {/* Change plan for activated users */}
        {reg.status === "activated" && (
          <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Changer le plan
            </div>
            <div className="flex gap-2">
              {(["starter", "pro", "entreprise"] as const).map((p) => {
                const labels: Record<string, string> = { starter: "Starter", pro: "Pro", entreprise: "Entreprise" };
                const isCurrent = reg.plan === p;
                return (
                  <button
                    key={p}
                    onClick={() => !isCurrent && onChangePlan(p)}
                    disabled={isCurrent}
                    className={`flex-1 py-2 rounded-xl text-sm font-bold transition ${
                      isCurrent
                        ? "bg-[#FFF0F5] text-[var(--brand-primary)] border-2 border-[var(--brand-accent)] cursor-default"
                        : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-[#FFF7F0] hover:text-[var(--brand-accent)] border border-gray-200 dark:border-gray-600"
                    }`}
                  >
                    {labels[p]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Plan Switcher (table inline) ─────────────────────────────────────────────

function PlanSwitcher({
  reg, onChangePlan, isLoading,
}: {
  reg: Registration;
  onChangePlan: (reg: Registration, plan: string) => void;
  isLoading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const plans = ["starter", "pro", "entreprise"] as const;
  const labels: Record<string, string> = { starter: "Starter", pro: "Pro", entreprise: "Entreprise" };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        disabled={isLoading}
        className="admin-action-btn p-1.5 rounded-lg hover:bg-[#FFF7F0] text-[var(--brand-gradient-from)] transition disabled:opacity-50"
        title="Changer le plan"
      >
        <IconSwitchHorizontal size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl shadow-lg py-1 min-w-[130px]">
          {plans.map((p) => (
            <button
              key={p}
              onClick={() => { setOpen(false); if (p !== reg.plan) onChangePlan(reg, p); }}
              className={`w-full text-left px-3 py-1.5 text-sm transition ${
                p === reg.plan
                  ? "font-bold text-[var(--brand-accent)] bg-[#FFF7F0] dark:bg-[var(--brand-primary)]/20"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              }`}
            >
              {labels[p]} {p === reg.plan && "✓"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Row helper ───────────────────────────────────────────────────────────────

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-xs font-semibold text-gray-400">{label}</span>
      <span className={`text-sm font-medium text-gray-700 dark:text-gray-300 ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </span>
    </div>
  );
}
