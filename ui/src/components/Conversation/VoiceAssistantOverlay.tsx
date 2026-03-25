// ui/src/components/Conversation/VoiceAssistantOverlay.tsx
// Full-screen voice assistant overlay with animated orb and live transcription.

import React, { useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { FaStop, FaTimes } from "react-icons/fa";
import "./VoiceAssistantOverlay.css";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface VoiceAssistantOverlayProps {
    isOpen: boolean;
    isVoiceActive: boolean;
    userTranscript: string;
    aiTranscript: string;
    isAiSpeaking: boolean;
    onStart: () => void;
    onStop: () => void;
    onClose: () => void;
}

interface HistoryEntry {
    role: "user" | "assistant";
    text: string;
}

type VoiceState = "listening" | "user-speaking" | "ai-speaking" | "processing";

// ---------------------------------------------------------------------------
// State labels
// ---------------------------------------------------------------------------

const STATE_LABELS: Record<VoiceState, string> = {
    listening: "Écoute...",
    "user-speaking": "Vous parlez...",
    "ai-speaking": "Réponse en cours...",
    processing: "Traitement...",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const VoiceAssistantOverlay: React.FC<VoiceAssistantOverlayProps> = ({
    isOpen,
    isVoiceActive,
    userTranscript,
    aiTranscript,
    isAiSpeaking,
    onStart,
    onStop,
    onClose,
}) => {
    // ── Refs ──────────────────────────────────────────────────────────────
    const historyRef = useRef<HistoryEntry[]>([]);
    const prevUserRef = useRef("");
    const prevAiRef = useRef("");
    const transcriptPanelRef = useRef<HTMLDivElement>(null);
    const hasStartedRef = useRef(false);

    // ── Derive voice state ────────────────────────────────────────────────
    const voiceState: VoiceState = useMemo(() => {
        if (!isVoiceActive) return "listening";
        if (isAiSpeaking) return "ai-speaking";
        if (userTranscript) return "user-speaking";
        if (aiTranscript && !isAiSpeaking) return "processing";
        return "listening";
    }, [isVoiceActive, isAiSpeaking, userTranscript, aiTranscript]);

    // ── Auto-start voice when overlay opens ───────────────────────────────
    useEffect(() => {
        if (isOpen && !isVoiceActive && !hasStartedRef.current) {
            hasStartedRef.current = true;
            onStart();
        }
        if (!isOpen) {
            hasStartedRef.current = false;
        }
    }, [isOpen, isVoiceActive, onStart]);

    // ── Accumulate transcript history ─────────────────────────────────────
    // The hook clears userTranscript & aiTranscript to "" after response.done.
    // We snapshot the values before they clear.
    useEffect(() => {
        // When user transcript clears after being non-empty → snapshot it
        if (prevUserRef.current && !userTranscript) {
            historyRef.current = [
                ...historyRef.current,
                { role: "user", text: prevUserRef.current },
            ];
        }
        prevUserRef.current = userTranscript;
    }, [userTranscript]);

    useEffect(() => {
        if (prevAiRef.current && !aiTranscript) {
            historyRef.current = [
                ...historyRef.current,
                { role: "assistant", text: prevAiRef.current },
            ];
        }
        prevAiRef.current = aiTranscript;
    }, [aiTranscript]);

    // ── Clear history when overlay closes ─────────────────────────────────
    useEffect(() => {
        if (!isOpen) {
            historyRef.current = [];
            prevUserRef.current = "";
            prevAiRef.current = "";
        }
    }, [isOpen]);

    // ── Auto-scroll transcript panel ──────────────────────────────────────
    useEffect(() => {
        if (transcriptPanelRef.current) {
            transcriptPanelRef.current.scrollTop = transcriptPanelRef.current.scrollHeight;
        }
    }, [userTranscript, aiTranscript, historyRef.current.length]);

    // ── Body scroll lock ──────────────────────────────────────────────────
    useEffect(() => {
        if (isOpen) {
            const prev = document.body.style.overflow;
            document.body.style.overflow = "hidden";
            return () => {
                document.body.style.overflow = prev;
            };
        }
    }, [isOpen]);

    // ── Escape key to close ───────────────────────────────────────────────
    const handleClose = useCallback(() => {
        if (isVoiceActive) onStop();
        onClose();
    }, [isVoiceActive, onStop, onClose]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                handleClose();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, handleClose]);

    // ── Don't render if closed ────────────────────────────────────────────
    if (!isOpen) return null;

    const hasContent = historyRef.current.length > 0 || userTranscript || aiTranscript;

    return createPortal(
        <div className="voice-overlay-backdrop" role="dialog" aria-modal="true" aria-label="Assistant vocal">
            {/* Close button */}
            <button
                className="voice-overlay-close"
                onClick={handleClose}
                aria-label="Fermer l'assistant vocal"
                type="button"
            >
                <FaTimes />
            </button>

            <div className="voice-overlay-container">
                {/* ── Animated Orb ──────────────────────────────────────── */}
                <div className="voice-orb-wrapper">
                    <div className={`voice-orb ${voiceState}`}>
                        <div className="voice-orb-ring" />
                        <div className="voice-orb-ring voice-orb-ring--delayed" />
                        <div className="voice-orb-ring voice-orb-ring--third" />
                    </div>
                    <span className="voice-state-label">
                        {STATE_LABELS[voiceState]}
                    </span>
                </div>

                {/* ── Transcript Panel ──────────────────────────────────── */}
                <div className="voice-transcript-panel" ref={transcriptPanelRef}>
                    {!hasContent && (
                        <div className="vt-empty">
                            Commencez à parler...
                        </div>
                    )}

                    {/* History (previous turns) */}
                    {historyRef.current.map((entry, i) => (
                        <div key={i} className={`vt-history-item ${entry.role === "user" ? "user" : "ai"}`}>
                            <span className="vt-role-icon">
                                {entry.role === "user" ? "🎤" : "🤖"}
                            </span>
                            {entry.text}
                        </div>
                    ))}

                    {/* Live user transcript */}
                    {userTranscript && (
                        <div className="vt-live user">
                            <span className="vt-role-icon">🎤</span>
                            {userTranscript}
                        </div>
                    )}

                    {/* Live AI transcript */}
                    {aiTranscript && (
                        <div className="vt-live ai">
                            <span className="vt-role-icon">🤖</span>
                            {aiTranscript}
                        </div>
                    )}
                </div>

                {/* ── Stop Button ───────────────────────────────────────── */}
                <button
                    className="voice-stop-btn"
                    onClick={handleClose}
                    type="button"
                    aria-label="Arrêter la conversation vocale"
                >
                    <FaStop />
                </button>
                <span className="voice-stop-label">Appuyez pour arrêter</span>
            </div>
        </div>,
        document.body
    );
};

export default VoiceAssistantOverlay;
