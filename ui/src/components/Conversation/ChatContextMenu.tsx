import React, { useEffect, useRef } from "react";
import { Scissors, Copy, ClipboardPaste, AtSign, Bot } from "lucide-react";
import "./ChatContextMenu.css";

export type ChatContextMenuAction =
    | "cut"
    | "copy"
    | "paste"
    | "mention-agent"
    | "create-agent";

interface Props {
    x: number;
    y: number;
    onClose: () => void;
    onAction: (action: ChatContextMenuAction) => void;
    /** Hide cut/copy when there is no selection in the input. */
    hasSelection: boolean;
    labels?: Partial<Record<ChatContextMenuAction, string>>;
}

const DEFAULTS: Record<ChatContextMenuAction, string> = {
    cut: "Cut",
    copy: "Copy",
    paste: "Paste",
    "mention-agent": "Mention agent",
    "create-agent": "Create agent",
};

/**
 * Custom context menu for the chat composer. Positioned at the cursor,
 * closes on outside click / Escape / scroll. Keeps the viewport clamping
 * minimal: just shifts left/up if it would overflow.
 */
const ChatContextMenu: React.FC<Props> = ({ x, y, onClose, onAction, hasSelection, labels }) => {
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
        };
        const handleEscape = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        const handleScroll = () => onClose();

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleEscape);
        document.addEventListener("scroll", handleScroll, true);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleEscape);
            document.removeEventListener("scroll", handleScroll, true);
        };
    }, [onClose]);

    // Clamp position so the menu stays on-screen
    useEffect(() => {
        const el = menuRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const vw = window.innerWidth, vh = window.innerHeight;
        let nx = x, ny = y;
        if (rect.right > vw - 8) nx = Math.max(8, vw - rect.width - 8);
        if (rect.bottom > vh - 8) ny = Math.max(8, vh - rect.height - 8);
        if (nx !== x || ny !== y) {
            el.style.left = `${nx}px`;
            el.style.top = `${ny}px`;
        }
    }, [x, y]);

    const label = (k: ChatContextMenuAction) => labels?.[k] || DEFAULTS[k];

    const item = (key: ChatContextMenuAction, Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>, disabled = false) => (
        <button
            type="button"
            className={`ccm-item ${disabled ? "ccm-item-disabled" : ""}`}
            onClick={() => { if (!disabled) { onAction(key); onClose(); } }}
            disabled={disabled}
        >
            <span className="ccm-item-icon"><Icon size={15} strokeWidth={1.8} /></span>
            <span className="ccm-item-label">{label(key)}</span>
        </button>
    );

    return (
        <div
            ref={menuRef}
            className="ccm"
            style={{ left: x, top: y }}
            role="menu"
            onContextMenu={(e) => e.preventDefault()}
        >
            {item("cut", Scissors, !hasSelection)}
            {item("copy", Copy, !hasSelection)}
            {item("paste", ClipboardPaste)}
            <div className="ccm-divider" />
            {item("mention-agent", AtSign)}
            {item("create-agent", Bot)}
        </div>
    );
};

export default ChatContextMenu;
