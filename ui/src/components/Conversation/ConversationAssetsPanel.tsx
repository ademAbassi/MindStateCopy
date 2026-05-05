import React, { useEffect, useState } from "react";
import { X, Download, FileText, FileSpreadsheet, Image as ImageIcon, File, Trash2, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
    listConversationAssets,
    deleteConversationAsset,
    type ConversationAsset,
} from "../../api/conversations";
import keycloak from "../../auth/keycloak";

interface Props {
    open: boolean;
    onClose: () => void;
    conversationId: string;
    userId: string;
}

const ICON_BY_FORMAT: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
    pdf: FileText,
    docx: FileText,
    xlsx: FileSpreadsheet,
    csv: FileSpreadsheet,
    png: ImageIcon,
    jpg: ImageIcon,
    jpeg: ImageIcon,
};

const COLOR_BY_FORMAT: Record<string, string> = {
    pdf: "#E74C3C",
    docx: "#2B5797",
    xlsx: "#1F7244",
    csv: "#475569",
    png: "#8B5CF6",
    jpg: "#8B5CF6",
    jpeg: "#8B5CF6",
};

function formatBytes(n: number | null): string {
    if (!n) return "—";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function formatDate(iso: string | null): string {
    if (!iso) return "";
    try {
        return new Date(iso).toLocaleString();
    } catch {
        return iso;
    }
}

const ConversationAssetsPanel: React.FC<Props> = ({ open, onClose, conversationId, userId }) => {
    const [assets, setAssets] = useState<ConversationAsset[]>([]);
    const [loading, setLoading] = useState(false);

    const refresh = async () => {
        if (!conversationId || !userId) return;
        setLoading(true);
        try {
            const data = await listConversationAssets(conversationId, userId);
            setAssets(data);
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || "Impossible de charger les fichiers");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open) refresh();
    }, [open, conversationId, userId]);

    const resolveUrl = (url: string | null): string | null => {
        if (!url) return null;
        if (/^https?:\/\//i.test(url)) return url;
        const aiBase = (import.meta.env.VITE_AI_URL || "").replace(/\/$/, "");
        if (!aiBase) return url;
        // Backend may have stored "/ai/documents/..." (legacy) — normalize
        return url.startsWith("/ai/") ? `${aiBase}${url.slice(3)}` : `${aiBase}${url}`;
    };

    const handleDownload = async (a: ConversationAsset) => {
        const url = resolveUrl(a.download_url);
        if (!url) {
            toast.error("Lien indisponible");
            return;
        }
        try {
            const res = await fetch(url, {
                headers: keycloak.token ? { Authorization: `Bearer ${keycloak.token}` } : {},
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = a.filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
        } catch (e: any) {
            toast.error("Téléchargement échoué");
        }
    };

    const handleDelete = async (a: ConversationAsset) => {
        try {
            await deleteConversationAsset(conversationId, a.id, userId);
            setAssets((prev) => prev.filter((x) => x.id !== a.id));
            toast.success("Référence supprimée");
        } catch (e: any) {
            toast.error("Suppression échouée");
        }
    };

    if (!open) return null;

    return (
        <div
            onClick={onClose}
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.45)",
                backdropFilter: "blur(2px)",
                zIndex: 9998,
                display: "flex",
                justifyContent: "flex-end",
                animation: "ms-fade-in 0.15s ease-out",
            }}
        >
            <aside
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: "min(420px, 100vw)",
                    height: "100%",
                    background: "white",
                    boxShadow: "-8px 0 30px rgba(0,0,0,0.15)",
                    display: "flex",
                    flexDirection: "column",
                    animation: "ms-slide-in 0.22s ease-out",
                }}
            >
                {/* Header */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "18px 20px",
                        borderBottom: "1px solid #E2E8F0",
                    }}
                >
                    <div>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
                            Fichiers générés
                        </h3>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748B" }}>
                            {assets.length} {assets.length > 1 ? "fichiers" : "fichier"} dans cette conversation
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        style={{
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            padding: 6,
                            borderRadius: 8,
                            color: "#64748B",
                        }}
                        aria-label="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* List */}
                <div style={{ flex: 1, overflowY: "auto", padding: "12px 0" }}>
                    {loading ? (
                        <div style={{ display: "flex", justifyContent: "center", padding: 32, color: "#64748B" }}>
                            <Loader2 size={22} style={{ animation: "spin 0.9s linear infinite" }} />
                        </div>
                    ) : assets.length === 0 ? (
                        <div style={{ padding: "40px 20px", textAlign: "center", color: "#94A3B8" }}>
                            <File size={36} style={{ opacity: 0.4, marginBottom: 8 }} />
                            <p style={{ margin: 0, fontSize: 13 }}>
                                Aucun fichier généré pour l'instant.
                            </p>
                            <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                                Demandez au chatbot de créer un PDF, Word, Excel ou CSV.
                            </p>
                        </div>
                    ) : (
                        assets.map((a) => {
                            const ext = a.format.toLowerCase();
                            const Icon = ICON_BY_FORMAT[ext] || File;
                            const color = COLOR_BY_FORMAT[ext] || "#475569";
                            return (
                                <div
                                    key={a.id}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 12,
                                        padding: "10px 20px",
                                        borderBottom: "1px solid #F1F5F9",
                                        transition: "background 0.15s",
                                    }}
                                    onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "#F8FAFC")}
                                    onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "transparent")}
                                >
                                    <div
                                        style={{
                                            width: 38,
                                            height: 38,
                                            borderRadius: 8,
                                            background: `${color}15`,
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Icon size={18} color={color} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div
                                            style={{
                                                fontSize: 13,
                                                fontWeight: 600,
                                                color: "#0F172A",
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}
                                            title={a.title || a.filename}
                                        >
                                            {a.title || a.filename}
                                        </div>
                                        <div style={{ fontSize: 11, color: "#94A3B8" }}>
                                            {a.format.toUpperCase()} · {formatBytes(a.size_bytes)} · {formatDate(a.created_at)}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleDownload(a)}
                                        title="Télécharger"
                                        style={{
                                            border: "1px solid #E2E8F0",
                                            background: "white",
                                            borderRadius: 8,
                                            padding: 7,
                                            cursor: "pointer",
                                            color: "var(--brand-primary, #C43A92)",
                                        }}
                                    >
                                        <Download size={14} />
                                    </button>
                                    <button
                                        onClick={() => handleDelete(a)}
                                        title="Supprimer"
                                        style={{
                                            border: "1px solid #FCA5A5",
                                            background: "white",
                                            borderRadius: 8,
                                            padding: 7,
                                            cursor: "pointer",
                                            color: "#DC2626",
                                        }}
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            );
                        })
                    )}
                </div>
                <style>{`
                    @keyframes ms-fade-in { from { opacity: 0; } to { opacity: 1; } }
                    @keyframes ms-slide-in { from { transform: translateX(20px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
                    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                `}</style>
            </aside>
        </div>
    );
};

export default ConversationAssetsPanel;
