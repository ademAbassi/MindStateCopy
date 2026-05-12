import React, { useEffect, useRef, useState } from "react";
import { MessageSquare, Trash2, X } from "lucide-react";
import {
    createMessageComment,
    deleteMessageComment,
    type MessageComment,
} from "../../api/conversations";
import "./MessageCommentsThread.css";

interface MessageCommentsThreadProps {
    conversationId: string | null;
    messageIndex: number;
    comments: MessageComment[];
    currentUserId: string;
    currentUserName: string | null;
    readOnly?: boolean;
    onChange: () => void;
    /** Increments when an external trigger (e.g. action-row button) wants to open the composer */
    openSignal?: number;
    /** Hide the built-in "Commenter / Ajouter" inline trigger (use external trigger instead) */
    hideInlineTrigger?: boolean;
}

const MessageCommentsThread: React.FC<MessageCommentsThreadProps> = ({
    conversationId,
    messageIndex,
    comments,
    currentUserId,
    currentUserName,
    readOnly,
    onChange,
    openSignal = 0,
    hideInlineTrigger = false,
}) => {
    const [expanded, setExpanded] = useState(false);
    const [composer, setComposer] = useState(false);
    const [draft, setDraft] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // External trigger: when openSignal increases, open the composer
    const lastOpenSignalRef = useRef(0);
    useEffect(() => {
        if (openSignal > lastOpenSignalRef.current) {
            lastOpenSignalRef.current = openSignal;
            if (!readOnly && conversationId) {
                setComposer(true);
                setExpanded(true);
            }
        }
    }, [openSignal, readOnly, conversationId]);

    const ownThreadComments = comments.filter((c) => c.message_index === messageIndex);
    const count = ownThreadComments.length;

    const submit = async () => {
        const body = draft.trim();
        if (!body || !conversationId || submitting) return;
        setSubmitting(true);
        try {
            await createMessageComment(conversationId, {
                user_id: currentUserId,
                message_index: messageIndex,
                body,
                author_name: currentUserName,
            });
            setDraft("");
            setComposer(false);
            setExpanded(true);
            onChange();
        } catch (err) {
            console.error("[comments] create failed", err);
        } finally {
            setSubmitting(false);
        }
    };

    const remove = async (commentId: number) => {
        if (!conversationId) return;
        try {
            await deleteMessageComment(conversationId, commentId, currentUserId);
            onChange();
        } catch (err) {
            console.error("[comments] delete failed", err);
        }
    };

    if (count === 0 && (readOnly || !conversationId)) return null;
    // When using an external trigger and there's no thread yet and composer not open, render nothing.
    if (hideInlineTrigger && count === 0 && !composer) return null;

    return (
        <div className="msg-comments">
            <div className="msg-comments-controls">
                {count > 0 && (
                    <button
                        type="button"
                        className="msg-comments-toggle"
                        onClick={() => setExpanded((v) => !v)}
                    >
                        <MessageSquare size={13} />
                        <span>{count} commentaire{count > 1 ? "s" : ""}</span>
                    </button>
                )}
                {!readOnly && conversationId && !composer && !hideInlineTrigger && (
                    <button
                        type="button"
                        className="msg-comments-add"
                        onClick={() => { setComposer(true); setExpanded(true); }}
                    >
                        <MessageSquare size={13} />
                        <span>{count === 0 ? "Commenter" : "Ajouter"}</span>
                    </button>
                )}
            </div>

            {expanded && count > 0 && (
                <ul className="msg-comments-list">
                    {ownThreadComments.map((c) => (
                        <li key={c.id} className="msg-comments-item">
                            <div className="msg-comments-meta">
                                <span className="msg-comments-author">
                                    {c.author_name || c.user_id.slice(0, 8)}
                                </span>
                                {c.created_at && (
                                    <span className="msg-comments-time">
                                        {new Date(c.created_at).toLocaleString("fr-FR", {
                                            day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
                                        })}
                                    </span>
                                )}
                                {c.is_own && !readOnly && (
                                    <button
                                        type="button"
                                        className="msg-comments-delete"
                                        onClick={() => remove(c.id)}
                                        title="Supprimer ce commentaire"
                                        aria-label="Supprimer ce commentaire"
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                )}
                            </div>
                            <div className="msg-comments-body">{c.body}</div>
                        </li>
                    ))}
                </ul>
            )}

            {composer && !readOnly && (
                <div className="msg-comments-composer">
                    <textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="Votre commentaire..."
                        rows={2}
                        maxLength={4000}
                        autoFocus
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault();
                                submit();
                            } else if (e.key === "Escape") {
                                setComposer(false);
                                setDraft("");
                            }
                        }}
                    />
                    <div className="msg-comments-composer-actions">
                        <button
                            type="button"
                            className="msg-comments-cancel"
                            onClick={() => { setComposer(false); setDraft(""); }}
                            disabled={submitting}
                        >
                            <X size={12} /> Annuler
                        </button>
                        <button
                            type="button"
                            className="msg-comments-submit"
                            onClick={submit}
                            disabled={!draft.trim() || submitting}
                        >
                            {submitting ? "Envoi…" : "Publier"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MessageCommentsThread;
