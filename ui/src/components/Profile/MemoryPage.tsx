import { useEffect, useMemo, useState } from "react";
import { Brain, Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { createUserMemory, deleteUserMemory, listUserMemories, MemoryType, UserMemory } from "../../api/memories";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import "./memory.css";

const TYPE_LABELS: Record<MemoryType, string> = {
    preference: "Préférence",
    instruction: "Instruction",
    fact: "Information utile",
    project_context: "Contexte workspace",
};

const TYPE_OPTIONS: { value: MemoryType; label: string }[] = [
    { value: "preference", label: "Préférence" },
    { value: "instruction", label: "Instruction durable" },
    { value: "fact", label: "Information utile" },
    { value: "project_context", label: "Contexte workspace" },
];

export default function MemoryPage() {
    const { userId } = useKeycloakUser();
    const [memories, setMemories] = useState<UserMemory[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [content, setContent] = useState("");
    const [type, setType] = useState<MemoryType>("preference");
    const [typeMenuOpen, setTypeMenuOpen] = useState(false);
    const [notice, setNotice] = useState("");

    const grouped = useMemo(() => {
        return memories.reduce<Record<MemoryType, UserMemory[]>>((acc, memory) => {
            acc[memory.type] = acc[memory.type] || [];
            acc[memory.type].push(memory);
            return acc;
        }, { preference: [], instruction: [], fact: [], project_context: [] });
    }, [memories]);

    useEffect(() => {
        if (!userId) return;
        setLoading(true);
        listUserMemories(userId)
            .then(setMemories)
            .catch(() => setNotice("Impossible de charger la mémoire."))
            .finally(() => setLoading(false));
    }, [userId]);

    const handleAdd = async () => {
        const trimmed = content.trim();
        if (!userId || !trimmed) return;
        setSaving(true);
        setNotice("");
        try {
            const created = await createUserMemory({ user_id: userId, type, content: trimmed });
            setMemories(prev => [created, ...prev]);
            setContent("");
            setNotice("Mémoire ajoutée avec succès.");
        } catch (error: any) {
            setNotice(error?.response?.data?.detail || "Impossible d'ajouter cette mémoire.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (memory: UserMemory) => {
        if (!userId) return;
        await deleteUserMemory(memory.id, userId);
        setMemories(prev => prev.filter(item => item.id !== memory.id));
        setNotice("Mémoire supprimée.");
    };

    return (
        <main className="memory-page">
            <section className="memory-hero">
                <div className="memory-hero-icon">
                    <Brain size={28} />
                </div>
                <div>
                    <h1>Mémoire IA</h1>
                    <p>
                        Gérez ce que l'agent retient pour personnaliser ses réponses. Les secrets,
                        tokens, mots de passe et données sensibles sont exclus automatiquement.
                    </p>
                </div>
            </section>

            <section className="memory-composer">
                <div className="memory-composer-row">
                    <div className={`memory-type-picker ${typeMenuOpen ? "open" : ""}`}>
                        <button
                            type="button"
                            className="memory-type-trigger"
                            onClick={() => setTypeMenuOpen(prev => !prev)}
                            aria-haspopup="listbox"
                            aria-expanded={typeMenuOpen}
                        >
                            <span>{TYPE_OPTIONS.find(option => option.value === type)?.label}</span>
                            <ChevronDown size={17} />
                        </button>
                        {typeMenuOpen && (
                            <div className="memory-type-menu" role="listbox">
                                {TYPE_OPTIONS.map(option => (
                                    <button
                                        type="button"
                                        key={option.value}
                                        role="option"
                                        aria-selected={type === option.value}
                                        className={`memory-type-option ${type === option.value ? "selected" : ""}`}
                                        onClick={() => {
                                            setType(option.value);
                                            setTypeMenuOpen(false);
                                        }}
                                    >
                                        <span>{option.label}</span>
                                        {type === option.value && <Check size={16} />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <button onClick={handleAdd} disabled={saving || !content.trim()}>
                        <Plus size={18} />
                        Ajouter
                    </button>
                </div>
                <textarea
                    value={content}
                    onChange={event => setContent(event.target.value)}
                    placeholder="Exemple : Je préfère des réponses en français, courtes, avec les commandes prêtes à exécuter."
                    rows={3}
                />
                {notice && <div className="memory-notice">{notice}</div>}
            </section>

            <section className="memory-grid">
                {loading ? (
                    <div className="memory-empty">Chargement de la mémoire...</div>
                ) : memories.length === 0 ? (
                    <div className="memory-empty">Aucune mémoire enregistrée pour l'instant.</div>
                ) : (
                    TYPE_OPTIONS.map(group => (
                        <div className="memory-group" key={group.value}>
                            <h2>{group.label}</h2>
                            {grouped[group.value].length === 0 ? (
                                <p className="memory-muted">Rien pour le moment.</p>
                            ) : (
                                grouped[group.value].map(memory => (
                                    <article className="memory-card" key={memory.id}>
                                        <div>
                                            <span>{TYPE_LABELS[memory.type]}</span>
                                            <p>{memory.content}</p>
                                            <small>
                                                {memory.workspace_id ? "Workspace" : "Global"}
                                                {memory.agent_id ? " · Agent spécifique" : ""}
                                            </small>
                                        </div>
                                        <button aria-label="Supprimer cette mémoire" onClick={() => handleDelete(memory)}>
                                            <Trash2 size={16} />
                                        </button>
                                    </article>
                                ))
                            )}
                        </div>
                    ))
                )}
            </section>
        </main>
    );
}
