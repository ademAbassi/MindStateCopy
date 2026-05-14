import React, { useCallback, useEffect, useRef, useState } from "react";
import { X, Trash2, History, FileText, AlertCircle, RotateCcw, ChevronLeft, Copy, Check, Loader2 } from "lucide-react";
import {
    clearTranslationHistory,
    deleteTranslationHistoryItem,
    getTranslationHistoryDetail,
    listTranslationHistory,
    type HistoryDetail,
    type HistoryItem,
} from "../../api/translate";
import "./HistoryModal.css";

interface HistoryModalProps {
    open: boolean;
    onClose: () => void;
    userId: string;
    workspaceId?: string | null;
    /** Called when the user picks an item — used to restore it in the translator.
     *  When called from the detail view, source/target_text contain the full text. */
    onRestore?: (item: HistoryItem | HistoryDetail) => void;
}

const HistoryModal: React.FC<HistoryModalProps> = ({ open, onClose, userId, workspaceId, onRestore }) => {
    const [items, setItems] = useState<HistoryItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [detail, setDetail] = useState<HistoryDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [copied, setCopied] = useState<"source" | "target" | null>(null);
    const detailRequestRef = useRef(0);

    const openDetail = useCallback(async (id: number) => {
        const requestId = detailRequestRef.current + 1;
        detailRequestRef.current = requestId;
        setDetailLoading(true);
        setDetail(null);
        setError(null);
        try {
            const d = await getTranslationHistoryDetail(id, userId);
            if (detailRequestRef.current === requestId) {
                setDetail(d);
            }
        } catch (err: any) {
            if (detailRequestRef.current === requestId) {
                setError(err?.message || "Impossible de charger le détail");
            }
        } finally {
            if (detailRequestRef.current === requestId) {
                setDetailLoading(false);
            }
        }
    }, [userId]);

    const closeDetail = useCallback(() => {
        detailRequestRef.current += 1;
        setDetail(null);
        setDetailLoading(false);
        setCopied(null);
    }, []);

    const copyDetail = useCallback(async (which: "source" | "target") => {
        if (!detail) return;
        const text = which === "source" ? (detail.source_text || detail.source_preview || "") : (detail.target_text || detail.target_preview || "");
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            setCopied(which);
            setTimeout(() => setCopied(null), 1500);
        } catch {
            // clipboard failed silently
        }
    }, [detail]);

    const refresh = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        setError(null);
        try {
            const rows = await listTranslationHistory({ user_id: userId, workspace_id: workspaceId, limit: 100 });
            setItems(rows);
        } catch (err: any) {
            setError(err?.message || "Erreur de chargement");
        } finally {
            setLoading(false);
        }
    }, [userId, workspaceId]);

    useEffect(() => {
        if (open) refresh();
    }, [open, refresh]);

    useEffect(() => {
        if (!open) return;
        const handler = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (detail) closeDetail();
                else onClose();
            }
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [open, onClose, detail, closeDetail]);

    // Reset detail view when the modal closes
    useEffect(() => {
        if (!open) {
            setDetail(null);
            setCopied(null);
        }
    }, [open]);

    const removeOne = async (id: number) => {
        try {
            await deleteTranslationHistoryItem(id, userId);
            setItems(prev => prev.filter(i => i.id !== id));
        } catch (err: any) {
            setError(err?.message || "Échec de la suppression");
        }
    };

    const clearAll = async () => {
        if (!confirm("Effacer tout l'historique de traduction ?")) return;
        try {
            await clearTranslationHistory(userId, workspaceId);
            setItems([]);
        } catch (err: any) {
            setError(err?.message || "Échec de l'effacement");
        }
    };

    if (!open) return null;

    const isDetailMode = Boolean(detail || detailLoading);

    return (
        <div className="hist-modal-backdrop" onClick={onClose}>
            <div className="hist-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <header className={`hist-modal-head ${isDetailMode ? "hist-modal-head-detail" : ""}`}>
                    <div className="hist-modal-title-wrap">
                        {isDetailMode && (
                            <button className="hist-detail-back" onClick={closeDetail} title="Retour à l'historique">
                                <ChevronLeft size={16} /> Retour
                            </button>
                        )}
                        <div>
                            <h2>
                                {isDetailMode ? (
                                    <>Détail de la traduction</>
                                ) : (
                                    <><History size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Historique des traductions</>
                                )}
                            </h2>
                            <p className="hist-modal-sub">
                                {isDetailMode && detail ? (
                                    <>
                                        <span className="hist-pair">
                                            <strong>{(detail.source_lang || 'AUTO').toUpperCase()}</strong>
                                            {" → "}
                                            <strong>{detail.target_lang.toUpperCase()}</strong>
                                        </span>
                                        {detail.file_name && (
                                            <span className="hist-file hist-file-inline">
                                                <FileText size={12} /> {detail.file_name}
                                            </span>
                                        )}
                                        <span>
                                            {detail.source_chars.toLocaleString('fr-FR')} car.
                                            {" · "}
                                            {detail.created_at ? new Date(detail.created_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                                        </span>
                                    </>
                                ) : isDetailMode ? (
                                    "Chargement de la traduction complète..."
                                ) : (
                                    <>
                                        Vos {items.length} dernière{items.length === 1 ? '' : 's'} traduction{items.length === 1 ? '' : 's'}.
                                        Cliquez pour restaurer l'aperçu source + traduit.
                                    </>
                                )}
                            </p>
                        </div>
                    </div>
                    <div className="hist-head-actions">
                        {detail && onRestore && (detail.source_text || detail.target_text) && (
                            <button
                                className="hist-detail-restore"
                                onClick={() => { onRestore(detail); onClose(); }}
                                title="Restaurer dans le traducteur"
                            >
                                <RotateCcw size={15} /> <span>Restaurer</span>
                            </button>
                        )}
                        {!isDetailMode && items.length > 0 && (
                            <button className="hist-clear" onClick={clearAll} title="Tout effacer">
                                <Trash2 size={13} /> <span>Tout effacer</span>
                            </button>
                        )}
                        <button className="hist-close" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
                    </div>
                </header>

                {error && (
                    <div className="hist-error">
                        <AlertCircle size={14} /> {error}
                    </div>
                )}

                {!isDetailMode && (
                <div className="hist-list">
                    {loading && items.length === 0 && (
                        <div className="hist-empty">Chargement…</div>
                    )}
                    {!loading && items.length === 0 && (
                        <div className="hist-empty">
                            Aucune traduction encore. Vos prochaines traductions apparaîtront ici.
                        </div>
                    )}
                    {items.map(it => (
                        <div key={it.id} className="hist-item">
                            <div className="hist-item-head">
                                <span className="hist-pair">
                                    <strong>{(it.source_lang || 'auto').toUpperCase()}</strong>
                                    {" → "}
                                    <strong>{it.target_lang.toUpperCase()}</strong>
                                </span>
                                {it.file_name && (
                                    <span className="hist-file">
                                        <FileText size={12} /> {it.file_name}
                                    </span>
                                )}
                                <span className="hist-meta">
                                    {it.source_chars.toLocaleString('fr-FR')} car.
                                    {it.chunk_count > 1 && ` · ${it.chunk_count} blocs`}
                                    {it.glossary_applied > 0 && ` · ${it.glossary_applied} terme${it.glossary_applied > 1 ? 's' : ''} glossaire`}
                                </span>
                                <span className="hist-date">
                                    {it.created_at ? new Date(it.created_at).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                                </span>
                                <div className="hist-item-actions">
                                    {onRestore && (it.source_preview || it.target_preview) && !it.file_name && (
                                        <button
                                            className="hist-restore"
                                            onClick={(e) => { e.stopPropagation(); onRestore(it); onClose(); }}
                                            title="Restaurer dans le traducteur (aperçu)"
                                        >
                                            <RotateCcw size={13} />
                                        </button>
                                    )}
                                    <button
                                        className="hist-del"
                                        onClick={(e) => { e.stopPropagation(); removeOne(it.id); }}
                                        title="Supprimer cette entrée"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>
                            {(it.source_preview || it.target_preview) && (
                                <button
                                    type="button"
                                    className="hist-previews hist-previews-clickable"
                                    onClick={() => openDetail(it.id)}
                                    title="Voir la traduction complète"
                                >
                                    {it.source_preview && (
                                        <div className="hist-side hist-side-src">
                                            <div className="hist-side-label">Source</div>
                                            <div className="hist-side-text">{it.source_preview}</div>
                                        </div>
                                    )}
                                    {it.target_preview && (
                                        <div className="hist-side hist-side-tgt">
                                            <div className="hist-side-label">Traduction</div>
                                            <div className="hist-side-text">{it.target_preview}</div>
                                        </div>
                                    )}
                                </button>
                            )}
                        </div>
                    ))}
                </div>
                )}

                {(detail || detailLoading) && (
                    <div className="hist-detail" aria-label="Détail de la traduction">
                        {detailLoading && (
                            <div className="hist-detail-loading">
                                <Loader2 size={18} className="spin" /> Chargement…
                            </div>
                        )}

                        {detail && (
                            <div className="hist-detail-grid">
                                <div className="hist-detail-side">
                                    <div className="hist-detail-side-head">
                                        <span className="hist-side-label">Source</span>
                                        <button
                                            className="hist-detail-copy"
                                            onClick={() => copyDetail("source")}
                                            disabled={!(detail.source_text || detail.source_preview)}
                                            title="Copier la source"
                                        >
                                            {copied === "source" ? <><Check size={12} /> Copié</> : <><Copy size={12} /> Copier</>}
                                        </button>
                                    </div>
                                    <div className="hist-detail-body">
                                        {detail.source_text || detail.source_preview || <em>Aucun texte stocké pour cette entrée.</em>}
                                    </div>
                                </div>
                                <div className="hist-detail-side">
                                    <div className="hist-detail-side-head">
                                        <span className="hist-side-label">Traduction</span>
                                        <button
                                            className="hist-detail-copy"
                                            onClick={() => copyDetail("target")}
                                            disabled={!(detail.target_text || detail.target_preview)}
                                            title="Copier la traduction"
                                        >
                                            {copied === "target" ? <><Check size={12} /> Copié</> : <><Copy size={12} /> Copier</>}
                                        </button>
                                    </div>
                                    <div className="hist-detail-body">
                                        {detail.target_text || detail.target_preview || <em>Aucun texte stocké pour cette entrée.</em>}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default HistoryModal;
