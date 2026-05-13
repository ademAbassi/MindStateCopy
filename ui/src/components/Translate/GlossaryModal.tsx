import React, { useCallback, useEffect, useMemo, useState } from "react";
import { X, Plus, Trash2, Search, Edit2, Save, AlertCircle } from "lucide-react";
import {
    createGlossaryEntry,
    deleteGlossaryEntry,
    listGlossary,
    updateGlossaryEntry,
    type GlossaryEntry,
} from "../../api/translate";
import "./GlossaryModal.css";

interface GlossaryModalProps {
    open: boolean;
    onClose: () => void;
    userId: string;
    workspaceId?: string | null;
}

const LANG_OPTIONS: { value: string; label: string }[] = [
    { value: "*", label: "Toutes les langues" },
    { value: "fr", label: "Français" },
    { value: "en", label: "English" },
    { value: "es", label: "Español" },
    { value: "de", label: "Deutsch" },
    { value: "it", label: "Italiano" },
    { value: "pt", label: "Português" },
    { value: "ar", label: "العربية" },
    { value: "zh", label: "中文" },
    { value: "ja", label: "日本語" },
];

const GlossaryModal: React.FC<GlossaryModalProps> = ({ open, onClose, userId, workspaceId }) => {
    const [entries, setEntries] = useState<GlossaryEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [editingId, setEditingId] = useState<number | "new" | null>(null);
    const [draft, setDraft] = useState<Partial<GlossaryEntry>>({
        source_term: "",
        target_term: "",
        target_lang: "*",
        case_sensitive: false,
        notes: "",
    });

    const refresh = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        setError(null);
        try {
            const rows = await listGlossary({ user_id: userId, workspace_id: workspaceId, search: search || undefined });
            setEntries(rows);
        } catch (err: any) {
            setError(err?.message || "Erreur de chargement du glossaire");
        } finally {
            setLoading(false);
        }
    }, [userId, workspaceId, search]);

    useEffect(() => {
        if (open) refresh();
    }, [open, refresh]);

    useEffect(() => {
        if (!open) return;
        const handler = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [open, onClose]);

    const filtered = useMemo(() => entries, [entries]);

    const startNew = () => {
        setEditingId("new");
        setDraft({ source_term: "", target_term: "", target_lang: "*", case_sensitive: false, notes: "" });
    };

    const startEdit = (e: GlossaryEntry) => {
        setEditingId(e.id);
        setDraft({ ...e });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setDraft({});
    };

    const saveEdit = async () => {
        if (!draft.source_term?.trim() || !draft.target_term?.trim()) {
            setError("Le terme source et la traduction sont obligatoires.");
            return;
        }
        setError(null);
        try {
            if (editingId === "new") {
                await createGlossaryEntry({
                    user_id: userId,
                    workspace_id: workspaceId,
                    source_term: draft.source_term.trim(),
                    target_term: draft.target_term.trim(),
                    target_lang: draft.target_lang || "*",
                    case_sensitive: !!draft.case_sensitive,
                    notes: draft.notes || null,
                });
            } else if (typeof editingId === "number") {
                await updateGlossaryEntry(editingId, {
                    user_id: userId,
                    source_term: draft.source_term.trim(),
                    target_term: draft.target_term.trim(),
                    target_lang: draft.target_lang,
                    case_sensitive: draft.case_sensitive,
                    notes: draft.notes,
                });
            }
            cancelEdit();
            refresh();
        } catch (err: any) {
            setError(err?.response?.data?.detail || err?.message || "Échec de l'enregistrement");
        }
    };

    const remove = async (id: number) => {
        if (!confirm("Supprimer cette entrée du glossaire ?")) return;
        try {
            await deleteGlossaryEntry(id, userId);
            refresh();
        } catch (err: any) {
            setError(err?.message || "Échec de la suppression");
        }
    };

    if (!open) return null;

    return (
        <div className="glossary-modal-backdrop" onClick={onClose}>
            <div className="glossary-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <header className="glossary-modal-head">
                    <div>
                        <h2>Glossaire d'entreprise</h2>
                        <p className="glossary-modal-sub">
                            Les termes ci-dessous sont appliqués automatiquement à toutes les traductions.
                            Idéal pour les noms de produits, jargon métier et terminologie réglementaire.
                        </p>
                    </div>
                    <button className="glossary-close" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
                </header>

                <div className="glossary-toolbar">
                    <div className="glossary-search">
                        <Search size={14} />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher un terme..."
                        />
                    </div>
                    <button className="glossary-add-btn" onClick={startNew} disabled={editingId === "new"}>
                        <Plus size={14} /> Nouveau terme
                    </button>
                </div>

                {error && (
                    <div className="glossary-error">
                        <AlertCircle size={14} /> {error}
                    </div>
                )}

                <div className="glossary-table-wrap">
                    <table className="glossary-table">
                        <thead>
                            <tr>
                                <th>Source</th>
                                <th>Traduction</th>
                                <th>Langue cible</th>
                                <th>Aa</th>
                                <th>Notes</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {editingId === "new" && (
                                <EditRow
                                    draft={draft}
                                    setDraft={setDraft}
                                    onCancel={cancelEdit}
                                    onSave={saveEdit}
                                />
                            )}
                            {filtered.map((e) => (
                                editingId === e.id ? (
                                    <EditRow
                                        key={e.id}
                                        draft={draft}
                                        setDraft={setDraft}
                                        onCancel={cancelEdit}
                                        onSave={saveEdit}
                                    />
                                ) : (
                                    <tr key={e.id} className="glossary-row">
                                        <td><code>{e.source_term}</code></td>
                                        <td><strong>{e.target_term}</strong></td>
                                        <td>{LANG_OPTIONS.find(l => l.value === e.target_lang)?.label || e.target_lang}</td>
                                        <td>{e.case_sensitive ? "Aa" : "—"}</td>
                                        <td className="glossary-notes">{e.notes || ""}</td>
                                        <td className="glossary-actions">
                                            <button onClick={() => startEdit(e)} title="Modifier"><Edit2 size={13} /></button>
                                            <button onClick={() => remove(e.id)} title="Supprimer" className="danger"><Trash2 size={13} /></button>
                                        </td>
                                    </tr>
                                )
                            ))}
                            {!loading && filtered.length === 0 && editingId !== "new" && (
                                <tr><td colSpan={6} className="glossary-empty">
                                    Aucun terme. Ajoutez-en un pour commencer à imposer votre terminologie.
                                </td></tr>
                            )}
                        </tbody>
                    </table>
                </div>

                <footer className="glossary-modal-foot">
                    <span className="glossary-count">{entries.length} terme{entries.length !== 1 ? "s" : ""}</span>
                </footer>
            </div>
        </div>
    );
};

interface EditRowProps {
    draft: Partial<GlossaryEntry>;
    setDraft: (d: Partial<GlossaryEntry>) => void;
    onCancel: () => void;
    onSave: () => void;
}

const EditRow: React.FC<EditRowProps> = ({ draft, setDraft, onCancel, onSave }) => (
    <tr className="glossary-row glossary-row-edit">
        <td><input
            autoFocus
            value={draft.source_term || ""}
            onChange={(e) => setDraft({ ...draft, source_term: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") onSave(); if (e.key === "Escape") onCancel(); }}
            placeholder="Terme original"
        /></td>
        <td><input
            value={draft.target_term || ""}
            onChange={(e) => setDraft({ ...draft, target_term: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") onSave(); if (e.key === "Escape") onCancel(); }}
            placeholder="Traduction (ou identique pour 'ne pas traduire')"
        /></td>
        <td>
            <select
                value={draft.target_lang || "*"}
                onChange={(e) => setDraft({ ...draft, target_lang: e.target.value })}
            >
                {LANG_OPTIONS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
        </td>
        <td>
            <label className="glossary-cs">
                <input
                    type="checkbox"
                    checked={!!draft.case_sensitive}
                    onChange={(e) => setDraft({ ...draft, case_sensitive: e.target.checked })}
                />
            </label>
        </td>
        <td><input
            value={draft.notes || ""}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            placeholder="Optionnel"
        /></td>
        <td className="glossary-actions">
            <button onClick={onSave} title="Enregistrer (Enter)" className="primary"><Save size={13} /></button>
            <button onClick={onCancel} title="Annuler (Esc)"><X size={13} /></button>
        </td>
    </tr>
);

export default GlossaryModal;
