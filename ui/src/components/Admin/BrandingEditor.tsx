import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Upload, Save, RefreshCw, Eye, Check, Image as ImageIcon, Trash2, Maximize2, MoveHorizontal, MoveVertical } from "lucide-react";
import toast from "react-hot-toast";
import {
    getClients,
    updateClient,
    uploadClientLogo,
    uploadClientIcon,
    deleteClientLogo,
    deleteClientIcon,
} from "../../api/clients";
import { Client } from "../../types";
import { useBranding, DEFAULT_BRANDING } from "../../contexts/BrandingContext";

interface BrandingForm {
    display_name: string;
    primary_color: string;
    accent_color: string;
    gradient_from: string;
    gradient_to: string;
}

type AssetKind = "logo" | "icon";

interface AssetAdjust {
    src: string;
    file?: File;
    scale: number;
    offsetX: number;
    offsetY: number;
    dirty: boolean;
}

interface PaletteSuggestion {
    primary_color: string;
    accent_color: string;
    gradient_from: string;
    gradient_to: string;
}

const getAssetAdjust = (client: Client, kind: AssetKind): AssetAdjust | null => {
    const src = kind === "logo" ? client.logo_url : client.icon_url;
    if (!src) return null;
    return {
        src,
        scale: (kind === "logo" ? client.logo_scale : client.icon_scale) ?? 100,
        offsetX: (kind === "logo" ? client.logo_offset_x : client.icon_offset_x) ?? 0,
        offsetY: (kind === "logo" ? client.logo_offset_y : client.icon_offset_y) ?? 0,
        dirty: false,
    };
};

const HEX_RE = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

const ASSET_TARGET: Record<AssetKind, { width: number; height: number; label: string }> = {
    logo: { width: 320, height: 80, label: "logo" },
    icon: { width: 80, height: 80, label: "icon" },
};

const BrandingEditor: React.FC = () => {
    const { previewBranding, refresh } = useBranding();
    const [clients, setClients] = useState<Client[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [previewLogoUrl, setPreviewLogoUrl] = useState<string | null>(null);
    const [previewIconUrl, setPreviewIconUrl] = useState<string | null>(null);
    const [form, setForm] = useState<BrandingForm>({
        display_name: "",
        primary_color: DEFAULT_BRANDING.primary_color,
        accent_color: DEFAULT_BRANDING.accent_color,
        gradient_from: DEFAULT_BRANDING.gradient_from,
        gradient_to: DEFAULT_BRANDING.gradient_to,
    });
    const [logoAdjust, setLogoAdjust] = useState<AssetAdjust | null>(null);
    const [iconAdjust, setIconAdjust] = useState<AssetAdjust | null>(null);
    const [paletteSuggestion, setPaletteSuggestion] = useState<PaletteSuggestion | null>(null);

    const logoInputRef = useRef<HTMLInputElement>(null);
    const iconInputRef = useRef<HTMLInputElement>(null);

    const [confirmKind, setConfirmKind] = useState<"logo" | "icon" | null>(null);

    const selected = useMemo(
        () => clients.find((c) => c.id === selectedId) || null,
        [clients, selectedId]
    );

    useEffect(() => {
        (async () => {
            setLoading(true);
            try {
                const data = await getClients();
                setClients(data);
                if (data.length && !selectedId) setSelectedId(data[0].id);
            } catch (e: any) {
                toast.error(e.message || "Failed to load clients");
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    // sync form when selection changes
    useEffect(() => {
        if (!selected) return;
        setForm({
            display_name: selected.display_name || selected.name || "",
            primary_color: selected.primary_color || DEFAULT_BRANDING.primary_color,
            accent_color: selected.accent_color || DEFAULT_BRANDING.accent_color,
            gradient_from: selected.gradient_from || DEFAULT_BRANDING.gradient_from,
            gradient_to: selected.gradient_to || DEFAULT_BRANDING.gradient_to,
        });
        setLogoAdjust(getAssetAdjust(selected, "logo"));
        setIconAdjust(getAssetAdjust(selected, "icon"));
    }, [selected]);

    useEffect(() => {
        return () => {
            if (logoAdjust?.src.startsWith("blob:")) URL.revokeObjectURL(logoAdjust.src);
            if (iconAdjust?.src.startsWith("blob:")) URL.revokeObjectURL(iconAdjust.src);
        };
    }, [logoAdjust?.src, iconAdjust?.src]);

    useEffect(() => {
        let cancelled = false;
        let nextLogoUrl: string | null = null;
        let nextIconUrl: string | null = null;
        const timer = window.setTimeout(async () => {
            try {
                if (logoAdjust) {
                    const file = await renderAdjustedAsset("logo", logoAdjust);
                    if (cancelled) return;
                    nextLogoUrl = URL.createObjectURL(file);
                    setPreviewLogoUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return nextLogoUrl;
                    });
                } else {
                    setPreviewLogoUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return null;
                    });
                }

                if (iconAdjust) {
                    const file = await renderAdjustedAsset("icon", iconAdjust);
                    if (cancelled) return;
                    nextIconUrl = URL.createObjectURL(file);
                    setPreviewIconUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return nextIconUrl;
                    });
                } else {
                    setPreviewIconUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return null;
                    });
                }
            } catch {
                setPreviewLogoUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                });
                setPreviewIconUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                });
            }
        }, 120);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            if (nextLogoUrl) URL.revokeObjectURL(nextLogoUrl);
            if (nextIconUrl) URL.revokeObjectURL(nextIconUrl);
        };
    }, [logoAdjust, iconAdjust]);

    useEffect(() => {
        return () => {
            setPreviewLogoUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
            });
            setPreviewIconUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
            });
        };
    }, []);

    // live preview while editing
    useEffect(() => {
        if (!selected) return;
        previewBranding({
            client_id: selected.id,
            display_name: form.display_name,
            logo_url: logoAdjust?.src || selected.logo_url,
            icon_url: iconAdjust?.src || selected.icon_url,
            logo_scale: logoAdjust?.scale ?? selected.logo_scale,
            logo_offset_x: logoAdjust?.offsetX ?? selected.logo_offset_x,
            logo_offset_y: logoAdjust?.offsetY ?? selected.logo_offset_y,
            icon_scale: iconAdjust?.scale ?? selected.icon_scale,
            icon_offset_x: iconAdjust?.offsetX ?? selected.icon_offset_x,
            icon_offset_y: iconAdjust?.offsetY ?? selected.icon_offset_y,
            primary_color: form.primary_color,
            accent_color: form.accent_color,
            gradient_from: form.gradient_from,
            gradient_to: form.gradient_to,
        });
        return () => previewBranding(null);
    }, [form, selected, logoAdjust, iconAdjust, previewBranding]);

    const handleSave = async () => {
        if (!selected) return;
        for (const c of [form.primary_color, form.accent_color, form.gradient_from, form.gradient_to]) {
            if (c && !HEX_RE.test(c)) {
                toast.error(`Invalid hex color: ${c}`);
                return;
            }
        }
        setSaving(true);
        try {
            let updated = await updateClient(selected.id, {
                display_name: form.display_name || null,
                primary_color: form.primary_color,
                accent_color: form.accent_color,
                gradient_from: form.gradient_from,
                gradient_to: form.gradient_to,
                logo_scale: logoAdjust ? logoAdjust.scale : null,
                logo_offset_x: logoAdjust ? logoAdjust.offsetX : null,
                logo_offset_y: logoAdjust ? logoAdjust.offsetY : null,
                icon_scale: iconAdjust ? iconAdjust.scale : null,
                icon_offset_x: iconAdjust ? iconAdjust.offsetX : null,
                icon_offset_y: iconAdjust ? iconAdjust.offsetY : null,
            });
            const supportsAssetAdjustments =
                "logo_scale" in updated ||
                "logo_offset_x" in updated ||
                "icon_scale" in updated ||
                "icon_offset_x" in updated;
            if (logoAdjust?.file || (logoAdjust?.dirty && !supportsAssetAdjustments)) {
                updated = await uploadClientLogo(
                    selected.id,
                    supportsAssetAdjustments && logoAdjust.file
                        ? logoAdjust.file
                        : await renderAdjustedAsset("logo", logoAdjust)
                );
            }
            if (iconAdjust?.file || (iconAdjust?.dirty && !supportsAssetAdjustments)) {
                updated = await uploadClientIcon(
                    selected.id,
                    supportsAssetAdjustments && iconAdjust.file
                        ? iconAdjust.file
                        : await renderAdjustedAsset("icon", iconAdjust)
                );
            }
            const v = Date.now();
            const withCacheBust = {
                ...updated,
                logo_url: updated.logo_url ? `${updated.logo_url}?v=${v}` : updated.logo_url,
                icon_url: updated.icon_url ? `${updated.icon_url}?v=${v}` : updated.icon_url,
            };
            setClients((prev) =>
                prev.map((c) => (c.id === updated.id ? { ...c, ...withCacheBust } : c))
            );
            setLogoAdjust(getAssetAdjust(withCacheBust, "logo"));
            setIconAdjust(getAssetAdjust(withCacheBust, "icon"));
            toast.success("Branding saved");
            await refresh();
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || e.message || "Failed to save");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (kind: "logo" | "icon") => {
        if (!selected) return;
        const t = toast.loading(`Suppression du ${kind}…`);
        try {
            const updated =
                kind === "logo"
                    ? await deleteClientLogo(selected.id)
                    : await deleteClientIcon(selected.id);
            setClients((prev) =>
                prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c))
            );
            toast.success(`${kind === "logo" ? "Logo" : "Icône"} supprimé`, { id: t });
            await refresh();
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || e.message || "Suppression échouée", { id: t });
        }
    };

    const handleUpload = async (kind: "logo" | "icon", file: File) => {
        if (!selected) return;
        const t = toast.loading(`Uploading ${kind}…`);
        try {
            const updated =
                kind === "logo"
                    ? await uploadClientLogo(selected.id, file)
                    : await uploadClientIcon(selected.id, file);
            // bust cache by appending v= timestamp
            const v = Date.now();
            const withCacheBust = {
                ...updated,
                logo_url: updated.logo_url ? `${updated.logo_url}?v=${v}` : updated.logo_url,
                icon_url: updated.icon_url ? `${updated.icon_url}?v=${v}` : updated.icon_url,
            };
            setClients((prev) =>
                prev.map((c) => (c.id === updated.id ? { ...c, ...withCacheBust } : c))
            );
            toast.success(`${kind === "logo" ? "Logo" : "Icon"} updated`, { id: t });
            await refresh();
        } catch (e: any) {
            toast.error(e?.response?.data?.detail || e.message || "Upload failed", { id: t });
        }
    };

    const handleDraftUpload = async (kind: AssetKind, file: File) => {
        const src = URL.createObjectURL(file);
        const next = { src, file, scale: 100, offsetX: 0, offsetY: 0, dirty: true };
        if (kind === "logo") {
            if (logoAdjust?.src.startsWith("blob:")) URL.revokeObjectURL(logoAdjust.src);
            setLogoAdjust(next);
            try {
                setPaletteSuggestion(await extractPaletteFromImage(src));
            } catch {
                toast("Palette non détectée automatiquement");
            }
        } else {
            if (iconAdjust?.src.startsWith("blob:")) URL.revokeObjectURL(iconAdjust.src);
            setIconAdjust(next);
        }
        toast.success(`${kind === "logo" ? "Logo" : "Icône"} prêt à ajuster`);
    };

    const handleReset = () => {
        setForm({
            display_name: selected?.name || "",
            primary_color: DEFAULT_BRANDING.primary_color,
            accent_color: DEFAULT_BRANDING.accent_color,
            gradient_from: DEFAULT_BRANDING.gradient_from,
            gradient_to: DEFAULT_BRANDING.gradient_to,
        });
        setLogoAdjust(selected ? getAssetAdjust(selected, "logo") : null);
        setIconAdjust(selected ? getAssetAdjust(selected, "icon") : null);
    };

    return (
        <div className="branding-editor" style={{ padding: 24 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 16 }}>
                Branding clients
            </h2>
            <p style={{ color: "#64748B", marginBottom: 20, fontSize: 14 }}>
                Personnalisez l'expérience par client : logo (sidebar ouverte), icône (sidebar fermée), couleurs.
                Les changements s'appliquent en temps réel pour les utilisateurs du client.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 24 }}>
                {/* ── Client list ── */}
                <div
                    style={{
                        border: "1px solid #E2E8F0",
                        borderRadius: 12,
                        background: "#fff",
                        maxHeight: 600,
                        overflowY: "auto",
                    }}
                >
                    <div
                        style={{
                            padding: "12px 14px",
                            borderBottom: "1px solid #F1F5F9",
                            fontWeight: 600,
                            fontSize: 13,
                            color: "#475569",
                        }}
                    >
                        Clients ({clients.length})
                    </div>
                    {loading ? (
                        <div style={{ padding: 16, fontSize: 13, color: "#64748B" }}>Chargement…</div>
                    ) : clients.length === 0 ? (
                        <div style={{ padding: 16, fontSize: 13, color: "#64748B" }}>
                            Aucun client. Créez-en un d'abord.
                        </div>
                    ) : (
                        clients.map((c) => (
                            <button
                                key={c.id}
                                onClick={() => setSelectedId(c.id)}
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 10,
                                    width: "100%",
                                    padding: "10px 14px",
                                    border: "none",
                                    background: selectedId === c.id ? "#F8F0FF" : "transparent",
                                    borderLeft:
                                        selectedId === c.id
                                            ? `3px solid var(--brand-primary, ${DEFAULT_BRANDING.primary_color})`
                                            : "3px solid transparent",
                                    cursor: "pointer",
                                    textAlign: "left",
                                    fontSize: 14,
                                    color: "#0F172A",
                                }}
                            >
                                {c.icon_url ? (
                                    <img
                                        src={c.icon_url}
                                        alt=""
                                        style={{ width: 24, height: 24, objectFit: "contain", borderRadius: 4 }}
                                    />
                                ) : (
                                    <div
                                        style={{
                                            width: 24,
                                            height: 24,
                                            borderRadius: 4,
                                            background: c.primary_color || "#E2E8F0",
                                        }}
                                    />
                                )}
                                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {c.display_name || c.name}
                                </span>
                                {selectedId === c.id && <Check size={14} />}
                            </button>
                        ))
                    )}
                </div>

                {/* ── Editor ── */}
                <div>
                    {!selected ? (
                        <div style={{ color: "#64748B", padding: 40, textAlign: "center" }}>
                            Sélectionnez un client.
                        </div>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                            {/* Display name */}
                            <Field label="Nom affiché">
                                <input
                                    type="text"
                                    value={form.display_name}
                                    onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                                    placeholder={selected.name}
                                    style={inputStyle}
                                />
                            </Field>

                            {/* Logos */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                                <UploadCard
                                    title="Logo (sidebar ouverte)"
                                    hint="Wordmark horizontal — PNG/SVG ~ 320×80"
                                    asset={logoAdjust}
                                    onAdjust={setLogoAdjust}
                                    onPick={() => logoInputRef.current?.click()}
                                    onRemove={logoAdjust?.dirty ? () => setLogoAdjust(getAssetAdjust(selected, "logo")) : selected.logo_url ? () => setConfirmKind("logo") : undefined}
                                />
                                <UploadCard
                                    title="Icône (sidebar fermée)"
                                    hint="Carré — PNG/SVG 80×80"
                                    asset={iconAdjust}
                                    onAdjust={setIconAdjust}
                                    onPick={() => iconInputRef.current?.click()}
                                    onRemove={iconAdjust?.dirty ? () => setIconAdjust(getAssetAdjust(selected, "icon")) : selected.icon_url ? () => setConfirmKind("icon") : undefined}
                                    square
                                />
                                <input
                                    ref={logoInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                                    style={{ display: "none" }}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleDraftUpload("logo", f);
                                        e.target.value = "";
                                    }}
                                />
                                <input
                                    ref={iconInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                                    style={{ display: "none" }}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleDraftUpload("icon", f);
                                        e.target.value = "";
                                    }}
                                />
                            </div>

                            {/* Colors */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                                <ColorField
                                    label="Couleur primaire"
                                    value={form.primary_color}
                                    onChange={(v) => setForm({ ...form, primary_color: v })}
                                />
                                <ColorField
                                    label="Couleur d'accent"
                                    value={form.accent_color}
                                    onChange={(v) => setForm({ ...form, accent_color: v })}
                                />
                                <ColorField
                                    label="Dégradé — début"
                                    value={form.gradient_from}
                                    onChange={(v) => setForm({ ...form, gradient_from: v })}
                                />
                                <ColorField
                                    label="Dégradé — fin"
                                    value={form.gradient_to}
                                    onChange={(v) => setForm({ ...form, gradient_to: v })}
                                />
                            </div>

                            {/* Preview swatch */}
                            <div
                                style={{
                                    border: "1px solid #E2E8F0",
                                    borderRadius: 12,
                                    padding: 16,
                                    background: "#FAFAFA",
                                }}
                            >
                                <div style={{ fontSize: 12, color: "#64748B", marginBottom: 8 }}>
                                    <Eye size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                                    Aperçu live (visible dans la sidebar à gauche)
                                </div>
                                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                                    <div
                                        style={{
                                            width: 48,
                                            height: 48,
                                            borderRadius: 12,
                                            background: `linear-gradient(100deg, ${form.gradient_from} 0%, ${form.accent_color} 55%, ${form.gradient_to} 100%)`,
                                        }}
                                    />
                                    <div
                                        style={{
                                            padding: "10px 18px",
                                            borderRadius: 999,
                                            background: form.primary_color,
                                            color: "white",
                                            fontWeight: 600,
                                            fontSize: 14,
                                        }}
                                    >
                                        Bouton primaire
                                    </div>
                                </div>
                            </div>

                            {/* Actions */}
                            <div style={{ display: "flex", gap: 12 }}>
                                <button
                                    onClick={handleSave}
                                    disabled={saving}
                                    style={{
                                        ...primaryBtn,
                                        opacity: saving ? 0.6 : 1,
                                    }}
                                >
                                    <Save size={16} /> {saving ? "Sauvegarde…" : "Enregistrer"}
                                </button>
                                <button onClick={handleReset} style={secondaryBtn}>
                                    <RefreshCw size={16} /> Réinitialiser
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── In-app confirmation modal (replaces window.confirm) ── */}
            {confirmKind && (
                <ConfirmModal
                    title={`Supprimer ${confirmKind === "logo" ? "le logo" : "l'icône"} ?`}
                    message={
                        confirmKind === "logo"
                            ? "Le logo client sera retiré. La sidebar reviendra au logo MindState par défaut."
                            : "L'icône client sera retirée. La sidebar repliée reviendra à l'icône MindState par défaut."
                    }
                    confirmLabel="Supprimer"
                    onCancel={() => setConfirmKind(null)}
                    onConfirm={async () => {
                        const k = confirmKind;
                        setConfirmKind(null);
                        if (k) await handleDelete(k);
                    }}
                />
            )}
            {paletteSuggestion && (
                <PaletteSuggestionModal
                    suggestion={paletteSuggestion}
                    onCancel={() => setPaletteSuggestion(null)}
                    onApply={() => {
                        setForm((prev) => ({ ...prev, ...paletteSuggestion }));
                        setPaletteSuggestion(null);
                        toast.success("Palette appliquée. Pensez à enregistrer.");
                    }}
                />
            )}
        </div>
    );
};

/* ── In-app confirmation modal (platform UI, not browser native) ── */
const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });

const renderAdjustedAsset = async (kind: AssetKind, asset: AssetAdjust): Promise<File> => {
    const target = ASSET_TARGET[kind];
    const image = await loadImage(asset.src);
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.clearRect(0, 0, target.width, target.height);

    const sourceWidth = image.naturalWidth || image.width || target.width;
    const sourceHeight = image.naturalHeight || image.height || target.height;
    const baseScale = Math.min(target.width / sourceWidth, target.height / sourceHeight);
    const scale = baseScale * (asset.scale / 100);
    const width = sourceWidth * scale;
    const height = sourceHeight * scale;
    const x = (target.width - width) / 2 + asset.offsetX;
    const y = (target.height - height) / 2 + asset.offsetY;
    ctx.drawImage(image, x, y, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Image export failed")), "image/png");
    });
    return new File([blob], `client-${target.label}.png`, { type: "image/png" });
};

const rgbToHex = (r: number, g: number, b: number) =>
    `#${[r, g, b].map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0")).join("")}`;

const hexToRgbTuple = (hex: string): [number, number, number] => {
    const value = hex.replace("#", "");
    return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
};

const mixHex = (a: string, b: string, amount: number) => {
    const [ar, ag, ab] = hexToRgbTuple(a);
    const [br, bg, bb] = hexToRgbTuple(b);
    return rgbToHex(ar + (br - ar) * amount, ag + (bg - ag) * amount, ab + (bb - ab) * amount);
};

const colorScore = (r: number, g: number, b: number, count: number) => {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const contrastPenalty = luminance < 35 || luminance > 235 ? 0.35 : 1;
    return count * (0.55 + saturation) * contrastPenalty;
};

const extractPaletteFromImage = async (src: string): Promise<PaletteSuggestion> => {
    const image = await loadImage(src);
    const canvas = document.createElement("canvas");
    const size = 96;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");

    ctx.clearRect(0, 0, size, size);
    const sourceWidth = image.naturalWidth || image.width || size;
    const sourceHeight = image.naturalHeight || image.height || size;
    const scale = Math.min(size / sourceWidth, size / sourceHeight);
    const width = sourceWidth * scale;
    const height = sourceHeight * scale;
    ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);

    const pixels = ctx.getImageData(0, 0, size, size).data;
    const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
    for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3];
        if (alpha < 150) continue;
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (luminance > 245 || luminance < 18 || max - min < 12) continue;
        const qr = Math.round(r / 24) * 24;
        const qg = Math.round(g / 24) * 24;
        const qb = Math.round(b / 24) * 24;
        const key = `${qr},${qg},${qb}`;
        const bucket = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.count += 1;
        buckets.set(key, bucket);
    }

    const colors = [...buckets.values()]
        .map((bucket) => ({
            hex: rgbToHex(bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count),
            score: colorScore(bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count, bucket.count),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);

    const primary = colors[0]?.hex || DEFAULT_BRANDING.primary_color;
    const accent = colors.find((color) => color.hex !== primary)?.hex || mixHex(primary, "#ffffff", 0.28);

    return {
        primary_color: primary,
        accent_color: accent,
        gradient_from: mixHex(accent, "#ffffff", 0.12),
        gradient_to: mixHex(primary, "#000000", 0.18),
    };
};

const ConfirmModal: React.FC<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
}> = ({ title, message, confirmLabel, onConfirm, onCancel }) => {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onCancel();
            if (e.key === "Enter") onConfirm();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onConfirm, onCancel]);

    return (
        <div
            onClick={onCancel}
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.55)",
                backdropFilter: "blur(2px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 9999,
                animation: "ms-fade-in 0.15s ease-out",
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                style={{
                    background: "white",
                    borderRadius: 16,
                    padding: 24,
                    width: "min(420px, 90vw)",
                    boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
                    animation: "ms-scale-in 0.18s ease-out",
                }}
            >
                <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 12 }}>
                    <div
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 10,
                            background: "#FEE2E2",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                        }}
                    >
                        <AlertTriangle size={20} color="#DC2626" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F172A" }}>{title}</h3>
                        <p style={{ margin: "6px 0 0", fontSize: 13, color: "#64748B", lineHeight: 1.5 }}>{message}</p>
                    </div>
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
                    <button
                        onClick={onCancel}
                        style={{
                            padding: "9px 16px",
                            background: "white",
                            color: "#475569",
                            border: "1px solid #E2E8F0",
                            borderRadius: 8,
                            fontWeight: 600,
                            fontSize: 13,
                            cursor: "pointer",
                        }}
                    >
                        Annuler
                    </button>
                    <button
                        onClick={onConfirm}
                        autoFocus
                        style={{
                            padding: "9px 16px",
                            background: "#DC2626",
                            color: "white",
                            border: "none",
                            borderRadius: 8,
                            fontWeight: 600,
                            fontSize: 13,
                            cursor: "pointer",
                        }}
                    >
                        {confirmLabel}
                    </button>
                </div>
                <style>{`
                    @keyframes ms-fade-in { from { opacity: 0; } to { opacity: 1; } }
                    @keyframes ms-scale-in { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
                `}</style>
            </div>
        </div>
    );
};

/* ── small inline UI helpers ── */
const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    fontSize: 14,
    outline: "none",
};

const primaryBtn: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "10px 16px",
    background: "var(--brand-primary, #C43A92)",
    color: "white",
    border: "none",
    borderRadius: 8,
    fontWeight: 600,
    fontSize: 14,
    cursor: "pointer",
};

const secondaryBtn: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "10px 16px",
    background: "white",
    color: "#475569",
    border: "1px solid #E2E8F0",
    borderRadius: 8,
    fontWeight: 600,
    fontSize: 14,
    cursor: "pointer",
};

const PaletteSuggestionModal: React.FC<{
    suggestion: PaletteSuggestion;
    onApply: () => void;
    onCancel: () => void;
}> = ({ suggestion, onApply, onCancel }) => {
    const swatches = [
        ["Primaire", suggestion.primary_color],
        ["Accent", suggestion.accent_color],
        ["Dégradé début", suggestion.gradient_from],
        ["Dégradé fin", suggestion.gradient_to],
    ];

    return (
        <div
            onClick={onCancel}
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.45)",
                backdropFilter: "blur(2px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 9999,
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                style={{
                    width: "min(520px, 92vw)",
                    background: "white",
                    borderRadius: 16,
                    padding: 22,
                    boxShadow: "0 20px 60px rgba(0,0,0,0.22)",
                }}
            >
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                    Palette détectée depuis le logo
                </h3>
                <p style={{ margin: "8px 0 16px", color: "#64748B", fontSize: 13, lineHeight: 1.5 }}>
                    Ces couleurs peuvent être appliquées à toute la plateforme pour ce client. Vous gardez le contrôle avant sauvegarde.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
                    {swatches.map(([label, color]) => (
                        <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, border: "1px solid #E2E8F0", borderRadius: 10, padding: 10 }}>
                            <div style={{ width: 34, height: 34, borderRadius: 8, background: color, border: "1px solid #CBD5E1" }} />
                            <div>
                                <div style={{ fontSize: 12, color: "#475569", fontWeight: 600 }}>{label}</div>
                                <div style={{ fontSize: 12, color: "#0F172A", fontFamily: "monospace" }}>{color}</div>
                            </div>
                        </div>
                    ))}
                </div>
                <div
                    style={{
                        height: 54,
                        borderRadius: 12,
                        background: `linear-gradient(100deg, ${suggestion.gradient_from} 0%, ${suggestion.accent_color} 55%, ${suggestion.gradient_to} 100%)`,
                        marginBottom: 18,
                    }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                    <button onClick={onCancel} style={secondaryBtn}>
                        Garder mes couleurs
                    </button>
                    <button onClick={onApply} style={primaryBtn}>
                        <Check size={16} /> Appliquer
                    </button>
                </div>
            </div>
        </div>
    );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div>
        <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 6 }}>
            {label}
        </label>
        {children}
    </div>
);

const ColorField: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({
    label,
    value,
    onChange,
}) => (
    <Field label={label}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
                type="color"
                value={HEX_RE.test(value) ? value : "#000000"}
                onChange={(e) => onChange(e.target.value)}
                style={{ width: 44, height: 38, padding: 0, border: "1px solid #E2E8F0", borderRadius: 8, cursor: "pointer" }}
            />
            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="#RRGGBB"
                style={{ ...inputStyle, fontFamily: "monospace" }}
            />
        </div>
    </Field>
);

const AssetSlider: React.FC<{
    icon: React.ReactNode;
    label: string;
    value: number;
    min: number;
    max: number;
    suffix: string;
    onChange: (value: number) => void;
}> = ({ icon, label, value, min, max, suffix, onChange }) => (
    <label style={{ display: "grid", gridTemplateColumns: "92px 1fr 58px", gap: 8, alignItems: "center", fontSize: 12, color: "#475569" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
            {icon}
            {label}
        </span>
        <input
            type="range"
            min={min}
            max={max}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            style={{ width: "100%", accentColor: "var(--brand-primary, #C43A92)" }}
        />
        <span style={{ fontFamily: "monospace", color: "#0F172A", textAlign: "right" }}>
            {value}{suffix}
        </span>
    </label>
);

const UploadCard: React.FC<{
    title: string;
    hint: string;
    asset: AssetAdjust | null;
    onAdjust: React.Dispatch<React.SetStateAction<AssetAdjust | null>>;
    onPick: () => void;
    onRemove?: () => void;
    square?: boolean;
}> = ({ title, hint, asset, onAdjust, onPick, onRemove, square }) => (
    <div
        style={{
            border: "1px dashed #CBD5E1",
            borderRadius: 12,
            padding: 16,
            background: "#FAFAFA",
        }}
    >
        <div style={{ fontSize: 13, fontWeight: 600, color: "#475569", marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 11, color: "#94A3B8", marginBottom: 12 }}>{hint}</div>
        <div
            style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: square ? 80 : "100%",
                height: 80,
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                background: "white",
                marginBottom: 10,
                overflow: "hidden",
            }}
        >
            {asset ? (
                <img
                    src={asset.src}
                    alt=""
                    style={{
                        maxWidth: "100%",
                        maxHeight: "100%",
                        objectFit: "contain",
                        transform: `translate(${asset.offsetX}px, ${asset.offsetY}px) scale(${asset.scale / 100})`,
                        transformOrigin: "center",
                    }}
                />
            ) : (
                <ImageIcon size={28} color="#CBD5E1" />
            )}
        </div>
        {asset && (
            <div style={{ display: "grid", gap: 8, marginBottom: 10 }}>
                <AssetSlider
                    icon={<Maximize2 size={13} />}
                    label="Taille"
                    value={asset.scale}
                    min={40}
                    max={190}
                    suffix="%"
                    onChange={(scale) => onAdjust((prev) => prev ? { ...prev, scale, dirty: true } : prev)}
                />
                <AssetSlider
                    icon={<MoveHorizontal size={13} />}
                    label="Horizontal"
                    value={asset.offsetX}
                    min={-80}
                    max={80}
                    suffix="px"
                    onChange={(offsetX) => onAdjust((prev) => prev ? { ...prev, offsetX, dirty: true } : prev)}
                />
                <AssetSlider
                    icon={<MoveVertical size={13} />}
                    label="Vertical"
                    value={asset.offsetY}
                    min={-40}
                    max={40}
                    suffix="px"
                    onChange={(offsetY) => onAdjust((prev) => prev ? { ...prev, offsetY, dirty: true } : prev)}
                />
                <button
                    type="button"
                    onClick={() => onAdjust((prev) => prev ? { ...prev, scale: 100, offsetX: 0, offsetY: 0, dirty: true } : prev)}
                    style={{ ...secondaryBtn, justifyContent: "center", padding: "8px 10px", fontSize: 12 }}
                >
                    <RefreshCw size={13} /> Réinitialiser l'image
                </button>
            </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
            <button onClick={onPick} style={{ ...secondaryBtn, flex: 1, justifyContent: "center" }}>
                <Upload size={14} /> {asset ? "Remplacer" : "Téléverser"}
            </button>
            {onRemove && (
                <button
                    onClick={onRemove}
                    title="Supprimer"
                    style={{
                        ...secondaryBtn,
                        padding: "10px 12px",
                        color: "#DC2626",
                        borderColor: "#FCA5A5",
                    }}
                >
                    <Trash2 size={14} />
                </button>
            )}
        </div>
    </div>
);

export default BrandingEditor;
