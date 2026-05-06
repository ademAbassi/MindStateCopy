import React, { useEffect, useMemo, useState } from "react";
import {
    Search,
    CheckCircle2,
    XCircle,
    Clock,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Eye,
    AlertTriangle,
    Activity,
} from "lucide-react";
import toast from "react-hot-toast";
import {
    listAgentActions,
    listAuditTools,
    getAuditStats,
    type AgentActionLogItem,
    type AuditFilters,
} from "../../api/audit";

const PAGE_SIZE = 25;

const AuditTrail: React.FC = () => {
    const [items, setItems] = useState<AgentActionLogItem[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(0);
    const [tools, setTools] = useState<{ name: string; count: number }[]>([]);
    const [stats, setStats] = useState<{ total: number; errors: number; today: number } | null>(null);

    const [search, setSearch] = useState("");
    const [toolFilter, setToolFilter] = useState<string>("");
    const [statusFilter, setStatusFilter] = useState<"" | "success" | "error">("");
    const [since, setSince] = useState<string>("");
    const [until, setUntil] = useState<string>("");

    const [drawer, setDrawer] = useState<AgentActionLogItem | null>(null);

    const filters: AuditFilters = useMemo(
        () => ({
            tool_name: toolFilter || undefined,
            status: statusFilter || undefined,
            since: since ? new Date(since).toISOString() : undefined,
            until: until ? new Date(until).toISOString() : undefined,
            search: search.trim() || undefined,
            limit: PAGE_SIZE,
            offset: page * PAGE_SIZE,
        }),
        [toolFilter, statusFilter, since, until, search, page]
    );

    const refresh = async () => {
        setLoading(true);
        try {
            const [data, t, s] = await Promise.all([
                listAgentActions(filters),
                listAuditTools(),
                getAuditStats(),
            ]);
            setItems(data.items);
            setTotal(data.total);
            setTools(t.tools);
            setStats(s);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Failed to load audit");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, toolFilter, statusFilter, since, until]);

    // search has its own debounce — refresh button or Enter
    const onSearchKey = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            setPage(0);
            refresh();
        }
    };

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return (
        <div style={{ padding: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#0F172A" }}>
                        Audit trail — actions des agents
                    </h2>
                    <p style={{ margin: "4px 0 0", color: "#64748B", fontSize: 13 }}>
                        Trace de chaque appel d'outil par un agent : qui, quand, sur quelle conversation, avec quels arguments.
                    </p>
                </div>
                <button
                    onClick={refresh}
                    disabled={loading}
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "8px 14px",
                        background: "white",
                        color: "#475569",
                        border: "1px solid #E2E8F0",
                        borderRadius: 8,
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: "pointer",
                    }}
                >
                    <RefreshCw size={14} className={loading ? "spin" : ""} />
                    Actualiser
                </button>
            </div>

            {/* Stat cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 18 }}>
                <StatCard icon={Activity} label="Total actions" value={stats?.total ?? "—"} color="#475569" />
                <StatCard icon={Clock} label="Aujourd'hui" value={stats?.today ?? "—"} color="var(--brand-primary, #C43A92)" />
                <StatCard icon={AlertTriangle} label="Erreurs" value={stats?.errors ?? "—"} color="#DC2626" />
            </div>

            {/* Filters */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(220px, 1fr) 200px 160px 160px 160px",
                    gap: 8,
                    marginBottom: 14,
                }}
            >
                <div style={{ position: "relative" }}>
                    <Search size={14} style={{ position: "absolute", left: 10, top: 12, color: "#94A3B8" }} />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={onSearchKey}
                        placeholder="Rechercher (tool name)…"
                        style={{ ...inputStyle, paddingLeft: 30 }}
                    />
                </div>
                <select value={toolFilter} onChange={(e) => { setToolFilter(e.target.value); setPage(0); }} style={inputStyle}>
                    <option value="">Tous les outils</option>
                    {tools.map((t) => (
                        <option key={t.name} value={t.name}>
                            {t.name} ({t.count})
                        </option>
                    ))}
                </select>
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as any); setPage(0); }} style={inputStyle}>
                    <option value="">Tous statuts</option>
                    <option value="success">Succès</option>
                    <option value="error">Erreur</option>
                </select>
                <input type="date" value={since} onChange={(e) => { setSince(e.target.value); setPage(0); }} style={inputStyle} />
                <input type="date" value={until} onChange={(e) => { setUntil(e.target.value); setPage(0); }} style={inputStyle} />
            </div>

            {/* Table */}
            <div style={{ background: "white", border: "1px solid #E2E8F0", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: "#F8FAFC", textAlign: "left" }}>
                                <Th>Date</Th>
                                <Th>Outil</Th>
                                <Th>Statut</Th>
                                <Th>Durée</Th>
                                <Th>Utilisateur</Th>
                                <Th>Conversation</Th>
                                <Th style={{ width: 50 }}>{""}</Th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.length === 0 && !loading && (
                                <tr>
                                    <td colSpan={7} style={{ padding: 40, textAlign: "center", color: "#94A3B8" }}>
                                        Aucune action trouvée.
                                    </td>
                                </tr>
                            )}
                            {items.map((it) => (
                                <tr
                                    key={it.id}
                                    style={{ borderTop: "1px solid #F1F5F9", cursor: "pointer" }}
                                    onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "#FAFAFA")}
                                    onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "transparent")}
                                    onClick={() => setDrawer(it)}
                                >
                                    <Td muted>{it.created_at ? new Date(it.created_at).toLocaleString() : "—"}</Td>
                                    <Td bold>{it.tool_name}</Td>
                                    <Td>
                                        {it.status === "success" ? (
                                            <span style={badgeOk}><CheckCircle2 size={12} /> Succès</span>
                                        ) : (
                                            <span style={badgeKo}><XCircle size={12} /> Erreur</span>
                                        )}
                                    </Td>
                                    <Td muted>{it.duration_ms != null ? `${it.duration_ms} ms` : "—"}</Td>
                                    <Td muted style={{ fontFamily: "monospace", fontSize: 11 }}>
                                        {it.user_id?.slice(0, 8)}…
                                    </Td>
                                    <Td muted style={{ fontFamily: "monospace", fontSize: 11 }}>
                                        {it.conversation_id ? `${it.conversation_id.slice(0, 8)}…` : "—"}
                                    </Td>
                                    <Td>
                                        <Eye size={14} color="#94A3B8" />
                                    </Td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 16px",
                        borderTop: "1px solid #F1F5F9",
                        fontSize: 12,
                        color: "#64748B",
                    }}
                >
                    <span>
                        {total === 0 ? "0" : `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)}`} sur {total}
                    </span>
                    <div style={{ display: "flex", gap: 4 }}>
                        <PageBtn onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
                            <ChevronLeft size={14} />
                        </PageBtn>
                        <span style={{ padding: "6px 10px" }}>
                            {page + 1} / {totalPages}
                        </span>
                        <PageBtn onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}>
                            <ChevronRight size={14} />
                        </PageBtn>
                    </div>
                </div>
            </div>

            {/* Detail drawer */}
            {drawer && <ActionDetailDrawer item={drawer} onClose={() => setDrawer(null)} />}

            <style>{`
                .spin { animation: ms-spin 0.9s linear infinite; }
                @keyframes ms-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            `}</style>
        </div>
    );
};

const StatCard: React.FC<{ icon: React.ComponentType<any>; label: string; value: number | string; color: string }> = ({
    icon: Icon,
    label,
    value,
    color,
}) => (
    <div style={{ background: "white", border: "1px solid #E2E8F0", borderRadius: 12, padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
        <div
            style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: `${color}15`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
            }}
        >
            <Icon size={18} color={color} />
        </div>
        <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: "#0F172A" }}>{value}</div>
        </div>
    </div>
);

const ActionDetailDrawer: React.FC<{ item: AgentActionLogItem; onClose: () => void }> = ({ item, onClose }) => (
    <div
        onClick={onClose}
        style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            zIndex: 9999,
            display: "flex",
            justifyContent: "flex-end",
        }}
    >
        <aside
            onClick={(e) => e.stopPropagation()}
            style={{
                width: "min(560px, 100vw)",
                height: "100%",
                background: "white",
                overflowY: "auto",
                boxShadow: "-8px 0 30px rgba(0,0,0,0.15)",
                animation: "slide-in 0.2s ease-out",
            }}
        >
            <div style={{ padding: "18px 20px", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Détail action #{item.id}</h3>
                <button onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 18, color: "#64748B" }}>
                    ✕
                </button>
            </div>
            <div style={{ padding: 20, fontSize: 13, color: "#0F172A" }}>
                <KV k="Outil" v={<code style={codeStyle}>{item.tool_name}</code>} />
                <KV k="Date" v={item.created_at ? new Date(item.created_at).toLocaleString() : "—"} />
                <KV
                    k="Statut"
                    v={
                        item.status === "success" ? (
                            <span style={badgeOk}><CheckCircle2 size={12} /> Succès</span>
                        ) : (
                            <span style={badgeKo}><XCircle size={12} /> Erreur</span>
                        )
                    }
                />
                <KV k="Durée" v={item.duration_ms != null ? `${item.duration_ms} ms` : "—"} />
                <KV k="User" v={<code style={codeStyle}>{item.user_id}</code>} />
                <KV k="Client" v={item.client_id ? <code style={codeStyle}>{item.client_id}</code> : "—"} />
                <KV k="Conversation" v={item.conversation_id ? <code style={codeStyle}>{item.conversation_id}</code> : "—"} />

                <h4 style={sectionTitle}>Arguments</h4>
                <pre style={preStyle}>{item.tool_args ? JSON.stringify(item.tool_args, null, 2) : "—"}</pre>

                <h4 style={sectionTitle}>Résultat</h4>
                <pre style={preStyle}>{item.result_summary || "—"}</pre>

                {item.error_message && (
                    <>
                        <h4 style={{ ...sectionTitle, color: "#DC2626" }}>Erreur</h4>
                        <pre style={{ ...preStyle, background: "#FEF2F2", color: "#991B1B" }}>{item.error_message}</pre>
                    </>
                )}
            </div>
            <style>{`@keyframes slide-in { from { transform: translateX(20px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }`}</style>
        </aside>
    </div>
);

const KV: React.FC<{ k: string; v: React.ReactNode }> = ({ k, v }) => (
    <div style={{ display: "flex", gap: 12, padding: "6px 0", borderBottom: "1px solid #F1F5F9" }}>
        <span style={{ width: 110, color: "#64748B", fontSize: 12, fontWeight: 600 }}>{k}</span>
        <span style={{ flex: 1, fontSize: 13, wordBreak: "break-all" }}>{v}</span>
    </div>
);

const Th: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
    <th style={{ padding: "10px 14px", fontWeight: 700, color: "#475569", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4, ...style }}>
        {children}
    </th>
);

const Td: React.FC<{ children: React.ReactNode; bold?: boolean; muted?: boolean; style?: React.CSSProperties }> = ({ children, bold, muted, style }) => (
    <td
        style={{
            padding: "10px 14px",
            color: muted ? "#64748B" : "#0F172A",
            fontWeight: bold ? 600 : 400,
            ...style,
        }}
    >
        {children}
    </td>
);

const PageBtn: React.FC<{ children: React.ReactNode; onClick: () => void; disabled: boolean }> = ({ children, onClick, disabled }) => (
    <button
        onClick={onClick}
        disabled={disabled}
        style={{
            border: "1px solid #E2E8F0",
            background: "white",
            borderRadius: 6,
            padding: "6px 10px",
            cursor: disabled ? "not-allowed" : "pointer",
            opacity: disabled ? 0.4 : 1,
        }}
    >
        {children}
    </button>
);

const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "9px 12px",
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    fontSize: 13,
    background: "white",
    outline: "none",
};

const sectionTitle: React.CSSProperties = {
    margin: "16px 0 6px",
    fontSize: 12,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: "#475569",
};

const preStyle: React.CSSProperties = {
    margin: 0,
    padding: 12,
    background: "#F8FAFC",
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    fontSize: 12,
    fontFamily: "monospace",
    overflowX: "auto",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    maxHeight: 280,
    overflowY: "auto",
};

const codeStyle: React.CSSProperties = {
    fontFamily: "monospace",
    fontSize: 12,
    background: "#F1F5F9",
    padding: "1px 6px",
    borderRadius: 4,
};

const badgeOk: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "3px 8px",
    background: "#DCFCE7",
    color: "#166534",
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 600,
};

const badgeKo: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "3px 8px",
    background: "#FEE2E2",
    color: "#991B1B",
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 600,
};

export default AuditTrail;
