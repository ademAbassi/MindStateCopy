import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";

export interface CustomSelectOption {
    value: string;
    label: string;
    description?: string;
}

interface Props {
    value: string;
    options: CustomSelectOption[];
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    fontFamily?: string;
}

/**
 * Platform-coherent select replacement. Replaces the native browser
 * <select> with a custom dropdown matching the rest of the UI:
 * brand-coloured highlight, soft border, animated chevron, scroll for
 * long lists, click-outside to close.
 */
const CustomSelect: React.FC<Props> = ({ value, options, onChange, placeholder, disabled, fontFamily }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const selected = options.find((o) => o.value === value);

    return (
        <div ref={ref} style={{ position: "relative", width: "100%" }}>
            <button
                type="button"
                onClick={() => !disabled && setOpen(!open)}
                disabled={disabled}
                style={{
                    width: "100%",
                    padding: "9px 12px",
                    border: "1px solid #E2E8F0",
                    borderRadius: 8,
                    background: disabled ? "#F8FAFC" : "white",
                    color: selected ? "#0F172A" : "#94A3B8",
                    fontSize: 13,
                    fontFamily: fontFamily || "inherit",
                    textAlign: "left",
                    cursor: disabled ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    boxSizing: "border-box",
                    outline: "none",
                    transition: "border-color 0.15s, box-shadow 0.15s",
                    boxShadow: open ? "0 0 0 3px rgba(196, 58, 146, 0.12)" : "none",
                    borderColor: open ? "var(--brand-primary, #C43A92)" : "#E2E8F0",
                }}
            >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {selected?.label || placeholder || "—"}
                </span>
                <ChevronDown
                    size={15}
                    style={{
                        flexShrink: 0,
                        marginLeft: 6,
                        color: "#64748B",
                        transition: "transform 0.18s ease",
                        transform: open ? "rotate(180deg)" : "rotate(0deg)",
                    }}
                />
            </button>

            {open && !disabled && (
                <div
                    style={{
                        position: "absolute",
                        top: "calc(100% + 4px)",
                        left: 0,
                        right: 0,
                        background: "white",
                        border: "1px solid #E2E8F0",
                        borderRadius: 12,
                        boxShadow: "0 12px 28px rgba(15, 23, 42, 0.12)",
                        zIndex: 1000,
                        maxHeight: 260,
                        overflowY: "auto",
                        padding: 4,
                        animation: "ms-dd-in 0.15s ease-out",
                    }}
                >
                    {options.length === 0 && (
                        <div style={{ padding: "10px 14px", color: "#94A3B8", fontSize: 12 }}>
                            Aucune option
                        </div>
                    )}
                    {options.map((opt) => {
                        const active = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                                onMouseEnter={(e) => {
                                    if (!active) (e.currentTarget as HTMLElement).style.background = "#F8F0FF";
                                }}
                                onMouseLeave={(e) => {
                                    if (!active) (e.currentTarget as HTMLElement).style.background = "transparent";
                                }}
                                style={{
                                    width: "100%",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 10,
                                    padding: "9px 12px",
                                    border: "none",
                                    borderRadius: 8,
                                    background: active ? "var(--brand-primary, #C43A92)" : "transparent",
                                    color: active ? "white" : "#0F172A",
                                    fontWeight: active ? 600 : 500,
                                    fontSize: 13,
                                    fontFamily: fontFamily || "inherit",
                                    textAlign: "left",
                                    cursor: "pointer",
                                    transition: "background 0.12s",
                                }}
                            >
                                <span style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                        {opt.label}
                                    </div>
                                    {opt.description && (
                                        <div
                                            style={{
                                                fontSize: 11,
                                                fontWeight: 400,
                                                color: active ? "rgba(255,255,255,0.85)" : "#94A3B8",
                                                marginTop: 1,
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            {opt.description}
                                        </div>
                                    )}
                                </span>
                                {active && <Check size={14} style={{ flexShrink: 0 }} />}
                            </button>
                        );
                    })}
                </div>
            )}

            <style>{`@keyframes ms-dd-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }`}</style>
        </div>
    );
};

export default CustomSelect;
