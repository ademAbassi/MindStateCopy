import React, { useCallback, useEffect, useState } from "react";
import { X, Trash2, History, FileText, AlertCircle, RotateCcw } from "lucide-react";
import {
    clearTranslationHistory,
    deleteTranslationHistoryItem,
    listTranslationHistory,
    type HistoryItem,
} from "../../api/translate";
import "./HistoryModal.css";

interface HistoryModalProps {
    open: boolean;
    onClose: () => void;
    userId: string;
    workspaceId?: string | null;
    /** Called when the user picks an item — used to restore it in the translator. */
    onRestore?: (item: HistoryItem) => void;
}

const HistoryModal: React.FC<HistoryModalProps> = ({ open, onClose, userId, workspaceId, onRestore }) => {
    const [items, setItems] = useState<HistoryItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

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
        const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [open, onClose]);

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

    return (
        <div className="hist-modal-backdrop" onClick={onClose}>
            <div className="hist-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <header className="hist-modal-head">
                    <div>
                        <h2><History size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Historique des traductions</h2>
                        <p className="hist-modal-sub">
                            Vos {items.length} dernière{items.length === 1 ? '' : 's'} traduction{items.length === 1 ? '' : 's'}.
                            Cliquez pour restaurer l'aperçu source + traduit.
                        </p>
                    </div>
                    <div className="hist-head-actions">
                        {items.length > 0 && (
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
                                            onClick={() => { onRestore(it); onClose(); }}
                                            title="Restaurer dans le traducteur"
                                        >
                                            <RotateCcw size={13} />
                                        </button>
                                    )}
                                    <button
                                        className="hist-del"
                                        onClick={() => removeOne(it.id)}
                                        title="Supprimer cette entrée"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>
                            {(it.source_preview || it.target_preview) && (
                                <div className="hist-previews">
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
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default HistoryModal;
