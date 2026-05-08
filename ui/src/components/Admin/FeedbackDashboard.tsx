import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, MessageSquareText, RefreshCw, Search, ThumbsDown, ThumbsUp } from "lucide-react";
import toast from "react-hot-toast";
import {
    listAdminConversationFeedback,
    type AdminConversationFeedbackItem,
    type ConversationFeedbackValue,
} from "../../api/conversations";

const PAGE_SIZE = 25;

const FeedbackDashboard: React.FC = () => {
    const [items, setItems] = useState<AdminConversationFeedbackItem[]>([]);
    const [total, setTotal] = useState(0);
    const [stats, setStats] = useState({ likes: 0, dislikes: 0, total: 0 });
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(0);
    const [feedbackFilter, setFeedbackFilter] = useState<"" | ConversationFeedbackValue>("");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<AdminConversationFeedbackItem | null>(null);

    const filters = useMemo(() => ({
        feedback: feedbackFilter || undefined,
        search: search.trim() || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
    }), [feedbackFilter, search, page]);

    const refresh = async () => {
        setLoading(true);
        try {
            const data = await listAdminConversationFeedback(filters);
            setItems(data.items);
            setTotal(data.total);
            setStats(data.stats);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Impossible de charger les retours utilisateurs.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, feedbackFilter]);

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return (
        <div style={{ padding: 24, background: "#F8FAFC", minHeight: "100vh" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
                        Retours utilisateurs
                    </h1>
                    <p style={{ margin: "6px 0 0", color: "#64748B", fontSize: 14 }}>
                        Suivez les réponses aimées ou signalées pour comprendre la qualité réelle du chatbot.
                    </p>
                </div>
                <button onClick={refresh} disabled={loading} style={buttonStyle}>
                    <RefreshCw size={15} className={loading ? "spin" : ""} />
                    Actualiser
                </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, marginBottom: 18 }}>
                <StatCard icon={<MessageSquareText size={20} />} label="Total retours" value={stats.total} color="#334155" />
                <StatCard icon={<ThumbsUp size={20} />} label="J'aime" value={stats.likes} color="#16A34A" />
                <StatCard icon={<ThumbsDown size={20} />} label="Je n'aime pas" value={stats.dislikes} color="#DC2626" />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "minmax(240px, 1fr) 180px", gap: 10, marginBottom: 14 }}>
                <div style={{ position: "relative" }}>
                    <Search size={15} style={{ position: "absolute", left: 12, top: 13, color: "#94A3B8" }} />
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") {
                                setPage(0);
                                refresh();
                            }
                        }}
                        placeholder="Rechercher dans la question ou la réponse..."
                        style={{ ...inputStyle, paddingLeft: 36 }}
                    />
                </div>
                <select
                    value={feedbackFilter}
                    onChange={(event) => {
                        setFeedbackFilter(event.target.value as "" | ConversationFeedbackValue);
                        setPage(0);
                    }}
                    style={inputStyle}
                >
                    <option value="">Tous les retours</option>
                    <option value="like">J'aime</option>
                    <option value="dislike">Je n'aime pas</option>
                </select>
            </div>

            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, overflow: "hidden" }}>
                <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: "#F8FAFC", textAlign: "left" }}>
                                <Th>Date</Th>
                                <Th>Retour</Th>
                                <Th>Utilisateur</Th>
                                <Th>Client</Th>
                                <Th>Workspace</Th>
                                <Th>Question</Th>
                                <Th>Réponse</Th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.length === 0 && !loading && (
                                <tr>
                                    <td colSpan={7} style={{ padding: 42, textAlign: "center", color: "#94A3B8" }}>
                                        Aucun retour trouvé.
                                    </td>
                                </tr>
                            )}
                            {items.map((item) => (
                                <tr
                                    key={item.id}
                                    onClick={() => setSelected(item)}
                                    style={{ borderTop: "1px solid #F1F5F9", cursor: "pointer" }}
                                    onMouseEnter={(event) => ((event.currentTarget as HTMLElement).style.background = "#FAFAFA")}
                                    onMouseLeave={(event) => ((event.currentTarget as HTMLElement).style.background = "transparent")}
                                >
                                    <Td muted>{item.created_at ? new Date(item.created_at).toLocaleString("fr-FR") : "-"}</Td>
                                    <Td>{item.feedback === "like" ? <LikeBadge /> : <DislikeBadge />}</Td>
                                    <Td>
                                        <strong>{item.user_name || "Utilisateur"}</strong>
                                        <div style={mutedSmall}>{item.user_email || item.user_id}</div>
                                    </Td>
                                    <Td muted>{item.client_name || item.client_id || "-"}</Td>
                                    <Td muted>{item.workspace_name || "-"}</Td>
                                    <Td>{truncate(item.user_prompt, 90)}</Td>
                                    <Td>{truncate(item.assistant_response, 110)}</Td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 14px", borderTop: "1px solid #E2E8F0" }}>
                    <span style={{ color: "#64748B", fontSize: 13 }}>
                        {total} retour{total > 1 ? "s" : ""} utilisateur
                    </span>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <button style={pagerStyle} disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                            <ChevronLeft size={16} />
                        </button>
                        <span style={{ fontSize: 13, color: "#475569" }}>
                            {page + 1} / {totalPages}
                        </span>
                        <button style={pagerStyle} disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>

            {selected && (
                <div style={drawerOverlay} onClick={() => setSelected(null)}>
                    <div style={drawerPanel} onClick={(event) => event.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 18 }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Détail du retour</h2>
                                <p style={{ margin: "4px 0 0", color: "#64748B", fontSize: 13 }}>
                                    {selected.created_at ? new Date(selected.created_at).toLocaleString("fr-FR") : ""}
                                </p>
                            </div>
                            {selected.feedback === "like" ? <LikeBadge /> : <DislikeBadge />}
                        </div>

                        <InfoLine label="Utilisateur" value={`${selected.user_name || selected.user_id}${selected.user_email ? ` · ${selected.user_email}` : ""}`} />
                        <InfoLine label="Client" value={selected.client_name || selected.client_id || "-"} />
                        <InfoLine label="Workspace" value={selected.workspace_name || "-"} />
                        <InfoLine label="Conversation" value={selected.conversation_id} mono />

                        <Block title="Question utilisateur" value={selected.user_prompt || "-"} />
                        <Block title="Réponse assistant" value={selected.assistant_response || "-"} />
                    </div>
                </div>
            )}
        </div>
    );
};

const StatCard = ({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) => (
    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 18, display: "flex", gap: 14, alignItems: "center" }}>
        <div style={{ width: 42, height: 42, borderRadius: 14, display: "grid", placeItems: "center", color, background: `${color}14` }}>
            {icon}
        </div>
        <div>
            <div style={{ color: "#64748B", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>{label}</div>
            <div style={{ color: "#0F172A", fontSize: 24, fontWeight: 900 }}>{value}</div>
        </div>
    </div>
);

const LikeBadge = () => <span style={{ ...badgeStyle, color: "#166534", background: "#DCFCE7" }}><ThumbsUp size={13} /> J'aime</span>;
const DislikeBadge = () => <span style={{ ...badgeStyle, color: "#991B1B", background: "#FEE2E2" }}><ThumbsDown size={13} /> Je n'aime pas</span>;

const Th = ({ children }: { children: React.ReactNode }) => (
    <th style={{ padding: "12px 14px", color: "#475569", fontSize: 12, fontWeight: 800, textTransform: "uppercase", whiteSpace: "nowrap" }}>{children}</th>
);

const Td = ({ children, muted }: { children: React.ReactNode; muted?: boolean }) => (
    <td style={{ padding: "13px 14px", color: muted ? "#64748B" : "#0F172A", verticalAlign: "top" }}>{children}</td>
);

const InfoLine = ({ label, value, mono }: { label: string; value: string; mono?: boolean }) => (
    <div style={{ marginBottom: 10 }}>
        <div style={{ color: "#64748B", fontSize: 12, fontWeight: 800, textTransform: "uppercase" }}>{label}</div>
        <div style={{ color: "#0F172A", fontSize: 14, fontFamily: mono ? "monospace" : undefined }}>{value}</div>
    </div>
);

const Block = ({ title, value }: { title: string; value: string }) => (
    <div style={{ marginTop: 18 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 800, color: "#0F172A" }}>{title}</h3>
        <div style={{ padding: 14, borderRadius: 12, background: "#F8FAFC", border: "1px solid #E2E8F0", whiteSpace: "pre-wrap", color: "#334155", lineHeight: 1.55 }}>
            {value}
        </div>
    </div>
);

const truncate = (value: string | null | undefined, max: number) => {
    if (!value) return "-";
    return value.length > max ? `${value.slice(0, max)}...` : value;
};

const inputStyle: React.CSSProperties = {
    width: "100%",
    height: 42,
    border: "1px solid #E2E8F0",
    borderRadius: 12,
    padding: "0 12px",
    outline: "none",
    background: "#FFFFFF",
    color: "#0F172A",
    fontWeight: 600,
};

const buttonStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    height: 40,
    padding: "0 14px",
    border: "1px solid #E2E8F0",
    borderRadius: 12,
    background: "#FFFFFF",
    color: "#475569",
    fontWeight: 800,
    cursor: "pointer",
};

const pagerStyle: React.CSSProperties = {
    width: 34,
    height: 34,
    border: "1px solid #E2E8F0",
    borderRadius: 10,
    background: "#FFFFFF",
    color: "#475569",
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
};

const badgeStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    padding: "6px 10px",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "nowrap",
};

const mutedSmall: React.CSSProperties = {
    color: "#64748B",
    fontSize: 12,
    marginTop: 3,
};

const drawerOverlay: React.CSSProperties = {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.35)",
    zIndex: 1200,
    display: "flex",
    justifyContent: "flex-end",
};

const drawerPanel: React.CSSProperties = {
    width: "min(720px, 100vw)",
    height: "100%",
    overflowY: "auto",
    background: "#FFFFFF",
    padding: 24,
    boxShadow: "-20px 0 50px rgba(15, 23, 42, 0.24)",
};

export default FeedbackDashboard;
