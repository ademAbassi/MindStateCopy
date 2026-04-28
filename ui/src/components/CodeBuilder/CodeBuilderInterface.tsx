import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
    ArrowLeft,
    Code2,
    Copy,
    Check,
    Download,
    Eye,
    FileCode,
    Loader2,
    Sparkles,
    Globe,
    Terminal,
    Server,
    Atom,
    Wand2,
    AlertCircle,
    X,
    Layers,
    Cpu,
} from "lucide-react";
import toast from "react-hot-toast";
import JSZip from "jszip";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

import {
    generateCode,
    type CodeFile,
    type CodeKind,
    type GenerateCodeResponse,
} from "../../api/codeBuilder";
import "./codeBuilder.css";

type Lang = "Français" | "English" | "Espagnol" | "Deutsch";

const T: Record<Lang, Record<string, string>> = {
    Français: {
        back: "Retour",
        eyebrow: "MindState AI Nova",
        titleA: "Du prompt",
        titleB: "au code, livré.",
        tagline:
            "Décrivez votre idée — l'agent expédie un projet complet, prêt à copier, télécharger ou packager en .zip.",
        promptLabel: "Décrivez votre projet",
        promptPlaceholder:
            "ex: une landing page SaaS dark mode avec hero, 3 features, pricing 3 plans et un CTA…",
        kindLabel: "Type de projet",
        kinds_auto: "Auto",
        kinds_website: "Site web",
        kinds_react: "React",
        kinds_python: "Python",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Générer le code",
        generating: "Génération en cours…",
        loadingHint: "Nova rédige et structure votre projet — ça prend 15 à 60 secondes.",
        examples: "Exemples",
        ex1: "Landing page SaaS dark mode avec pricing 3 plans",
        ex2: "Composant React de tableau de bord ventes avec graphique",
        ex3: "Script Python qui fusionne plusieurs CSV en un seul",
        ex4: "API FastAPI todo list avec CRUD en mémoire",
        files: "Fichiers",
        preview: "Aperçu",
        code: "Code",
        copy: "Copier",
        copied: "Copié",
        downloadFile: "Télécharger",
        downloadAll: "Télécharger .zip",
        runInstructions: "Comment l'exécuter",
        modelLabel: "Modèle",
        emptyTitle: "Le code généré apparaîtra ici",
        emptyHint:
            "Copiez un fichier, téléchargez-le seul ou récupérez le projet complet en .zip — sans configurer un seul outil.",
        step1: "Décrivez ce que vous voulez bâtir",
        step2: "Choisissez le type de projet",
        step3: "Récupérez le code clé en main",
        promptRequired: "Décrivez d'abord ce que vous voulez coder.",
        genFailed: "La génération a échoué.",
        zipReady: "Archive .zip téléchargée",
        errorTitle: "La génération n'a pas abouti",
    },
    English: {
        back: "Back",
        eyebrow: "MindState AI Nova",
        titleA: "From prompt",
        titleB: "to shipped code.",
        tagline:
            "Describe your idea — the agent delivers a complete project, ready to copy, download or zip up.",
        promptLabel: "Describe your project",
        promptPlaceholder:
            "e.g. dark-mode SaaS landing page with hero, 3 features, 3-tier pricing and a CTA…",
        kindLabel: "Project type",
        kinds_auto: "Auto",
        kinds_website: "Website",
        kinds_react: "React",
        kinds_python: "Python",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Generate code",
        generating: "Generating…",
        loadingHint: "Nova is drafting and structuring your project — typically 15–60 seconds.",
        examples: "Examples",
        ex1: "Dark-mode SaaS landing page with 3-tier pricing",
        ex2: "React sales dashboard component with a chart",
        ex3: "Python script that merges multiple CSVs into one",
        ex4: "FastAPI todo list with in-memory CRUD",
        files: "Files",
        preview: "Preview",
        code: "Code",
        copy: "Copy",
        copied: "Copied",
        downloadFile: "Download",
        downloadAll: "Download .zip",
        runInstructions: "How to run",
        modelLabel: "Model",
        emptyTitle: "Generated code will appear here",
        emptyHint:
            "Copy a file, download it on its own, or grab the whole project as a .zip — no setup, no fuss.",
        step1: "Describe what you want to build",
        step2: "Pick the project type",
        step3: "Get production-ready code",
        promptRequired: "Describe what you want to build first.",
        genFailed: "Generation failed.",
        zipReady: ".zip downloaded",
        errorTitle: "Generation didn't complete",
    },
    Espagnol: {
        back: "Volver",
        eyebrow: "MindState AI Nova",
        titleA: "Del prompt",
        titleB: "al código entregado.",
        tagline:
            "Describe tu idea — el agente entrega un proyecto completo, listo para copiar, descargar o empaquetar en .zip.",
        promptLabel: "Describe tu proyecto",
        promptPlaceholder: "ej: landing SaaS dark mode con hero, 3 features, pricing 3 planes y CTA…",
        kindLabel: "Tipo de proyecto",
        kinds_auto: "Auto",
        kinds_website: "Sitio web",
        kinds_react: "React",
        kinds_python: "Python",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Generar código",
        generating: "Generando…",
        loadingHint: "Nova está estructurando tu proyecto — suele tardar 15–60 segundos.",
        examples: "Ejemplos",
        ex1: "Landing SaaS dark mode con pricing de 3 planes",
        ex2: "Componente React dashboard de ventas con gráfico",
        ex3: "Script Python que fusiona varios CSV en uno",
        ex4: "API FastAPI todo con CRUD en memoria",
        files: "Archivos",
        preview: "Vista previa",
        code: "Código",
        copy: "Copiar",
        copied: "Copiado",
        downloadFile: "Descargar",
        downloadAll: "Descargar .zip",
        runInstructions: "Cómo ejecutar",
        modelLabel: "Modelo",
        emptyTitle: "El código aparecerá aquí",
        emptyHint:
            "Copia un archivo, descárgalo solo o llévate el proyecto entero en .zip — sin configurar nada.",
        step1: "Describe lo que quieres construir",
        step2: "Elige el tipo de proyecto",
        step3: "Obtén código listo para producción",
        promptRequired: "Describe primero lo que quieres construir.",
        genFailed: "La generación falló.",
        zipReady: ".zip descargado",
        errorTitle: "La generación no se completó",
    },
    Deutsch: {
        back: "Zurück",
        eyebrow: "MindState AI Nova",
        titleA: "Vom Prompt",
        titleB: "zum geliefertem Code.",
        tagline:
            "Beschreiben Sie Ihre Idee — der Agent liefert ein komplettes Projekt, bereit zum Kopieren, Herunterladen oder als .zip.",
        promptLabel: "Beschreiben Sie Ihr Projekt",
        promptPlaceholder: "z.B. Dark-Mode SaaS Landingpage mit Hero, 3 Features, 3-stufigem Pricing und CTA…",
        kindLabel: "Projekttyp",
        kinds_auto: "Auto",
        kinds_website: "Website",
        kinds_react: "React",
        kinds_python: "Python",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Code generieren",
        generating: "Generiere…",
        loadingHint: "Nova entwirft und strukturiert Ihr Projekt — meist 15–60 Sekunden.",
        examples: "Beispiele",
        ex1: "Dark-Mode SaaS Landingpage mit 3-stufigem Pricing",
        ex2: "React Sales-Dashboard mit Diagramm",
        ex3: "Python-Skript, das mehrere CSVs zusammenführt",
        ex4: "FastAPI Todo-Liste mit In-Memory-CRUD",
        files: "Dateien",
        preview: "Vorschau",
        code: "Code",
        copy: "Kopieren",
        copied: "Kopiert",
        downloadFile: "Herunterladen",
        downloadAll: ".zip herunterladen",
        runInstructions: "So wird's ausgeführt",
        modelLabel: "Modell",
        emptyTitle: "Generierter Code erscheint hier",
        emptyHint:
            "Kopieren, einzeln herunterladen oder alles als .zip greifen — ohne Setup.",
        step1: "Beschreiben Sie, was Sie bauen möchten",
        step2: "Wählen Sie den Projekttyp",
        step3: "Holen Sie sich produktionsreifen Code",
        promptRequired: "Beschreiben Sie zuerst, was Sie bauen möchten.",
        genFailed: "Generierung fehlgeschlagen.",
        zipReady: ".zip heruntergeladen",
        errorTitle: "Generierung nicht abgeschlossen",
    },
};

type KindMeta = { id: CodeKind; icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>; labelKey: string };
const KINDS: KindMeta[] = [
    { id: "auto", icon: Wand2, labelKey: "kinds_auto" },
    { id: "website", icon: Globe, labelKey: "kinds_website" },
    { id: "react-app", icon: Atom, labelKey: "kinds_react" },
    { id: "python-script", icon: Terminal, labelKey: "kinds_python" },
    { id: "api", icon: Server, labelKey: "kinds_api" },
    { id: "snippet", icon: FileCode, labelKey: "kinds_snippet" },
];

const safeFilename = (s: string) =>
    s
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "code-builder";

const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const totalLines = (files: CodeFile[]) =>
    files.reduce((acc, f) => acc + (f.content?.split("\n").length || 0), 0);

const CodeBuilderInterface: React.FC = () => {
    const navigate = useNavigate();

    const [language, setLanguage] = useState<Lang>(() => {
        const saved = (localStorage.getItem("selectedLanguage") || "Français") as Lang;
        return (["Français", "English", "Espagnol", "Deutsch"].includes(saved) ? saved : "Français") as Lang;
    });
    const t = T[language];

    useEffect(() => {
        const handler = () => {
            const lang = (localStorage.getItem("selectedLanguage") || "Français") as Lang;
            if (["Français", "English", "Espagnol", "Deutsch"].includes(lang)) setLanguage(lang);
        };
        window.addEventListener("storage", handler);
        const id = setInterval(handler, 600);
        return () => {
            window.removeEventListener("storage", handler);
            clearInterval(id);
        };
    }, []);

    const [prompt, setPrompt] = useState("");
    const [kind, setKind] = useState<CodeKind>("auto");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<GenerateCodeResponse | null>(null);
    const [activeFile, setActiveFile] = useState(0);
    const [view, setView] = useState<"code" | "preview">("code");
    const [copiedPath, setCopiedPath] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const examples = useMemo(() => [t.ex1, t.ex2, t.ex3, t.ex4], [language]);

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            toast.error(t.promptRequired);
            return;
        }
        setLoading(true);
        setResult(null);
        setError(null);
        setActiveFile(0);
        setView("code");
        try {
            const langCode = language === "Français" ? "fr" : language === "English" ? "en" : language === "Espagnol" ? "es" : "de";
            const res = await generateCode({ prompt: prompt.trim(), kind, language: langCode });
            setResult(res);
            if (res.preview_html) setView("preview");
        } catch (err: any) {
            const status = err?.response?.status;
            const detail =
                err?.response?.data?.detail ||
                err?.response?.data?.message ||
                err?.message ||
                t.genFailed;
            const msg = status ? `[${status}] ${detail}` : String(detail);
            setError(msg);
            toast.error(t.genFailed);
            console.error("[CodeBuilder] generate failed", err);
        } finally {
            setLoading(false);
        }
    };

    const handleCopy = async (file: CodeFile) => {
        try {
            await navigator.clipboard.writeText(file.content);
            setCopiedPath(file.path);
            toast.success(t.copied);
            setTimeout(() => setCopiedPath((p) => (p === file.path ? null : p)), 1500);
        } catch {
            toast.error("Clipboard error");
        }
    };

    const handleDownloadFile = (file: CodeFile) => {
        const ext = file.path.split(".").pop() || "txt";
        const mimeMap: Record<string, string> = {
            html: "text/html",
            css: "text/css",
            js: "application/javascript",
            ts: "application/typescript",
            tsx: "application/typescript",
            jsx: "application/javascript",
            py: "text/x-python",
            json: "application/json",
            md: "text/markdown",
            sh: "application/x-sh",
            sql: "application/sql",
            yml: "application/yaml",
            yaml: "application/yaml",
        };
        const mime = mimeMap[ext.toLowerCase()] || "text/plain";
        const blob = new Blob([file.content], { type: `${mime};charset=utf-8` });
        const filename = file.path.split("/").pop() || `file.${ext}`;
        downloadBlob(blob, filename);
    };

    const handleDownloadZip = async () => {
        if (!result) return;
        const zip = new JSZip();
        for (const f of result.files) {
            zip.file(f.path, f.content);
        }
        if (result.run_instructions) {
            zip.file(
                "RUN.md",
                `# ${result.title}\n\n${result.summary}\n\n## How to run\n${result.run_instructions}\n`
            );
        }
        const blob = await zip.generateAsync({ type: "blob" });
        downloadBlob(blob, `${safeFilename(result.title)}.zip`);
        toast.success(t.zipReady);
    };

    const file = result?.files[activeFile];

    return (
        <div className="cb-page">
            {/* TOPBAR */}
            <div className="cb-topbar">
                <button className="cb-back" onClick={() => navigate("/agents")}>
                    <ArrowLeft size={16} strokeWidth={2} />
                    <span>{t.back}</span>
                </button>
                <div className="cb-brand">
                    <span className="cb-brand-dot" />
                    <span className="cb-brand-text">MindState AI</span>
                </div>
                <div className="cb-spacer" />
            </div>

            {/* HERO */}
            <header className="cb-hero">
                <div className="cb-eyebrow">
                    <span className="cb-eyebrow-dot" />
                    <span>{t.eyebrow}</span>
                </div>
                <h1 className="cb-title">
                    <span className="cb-title-1">{t.titleA}</span>
                    <span className="cb-title-2">{t.titleB}</span>
                </h1>
                <p className="cb-tagline">{t.tagline}</p>
            </header>

            {/* COMPOSER */}
            <section className="cb-composer">
                <div className="cb-composer-head">
                    <span className="cb-composer-label">
                        <Sparkles size={14} strokeWidth={2.2} />
                        <span>{t.promptLabel}</span>
                    </span>
                    <span className="cb-composer-counter">{prompt.length}/2000</span>
                </div>

                <textarea
                    className="cb-prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value.slice(0, 2000))}
                    placeholder={t.promptPlaceholder}
                    rows={4}
                    disabled={loading}
                    maxLength={2000}
                />

                <div className="cb-divider" />

                <div className="cb-kinds-section">
                    <div className="cb-section-head">
                        <span className="cb-section-chip">
                            <Layers size={13} strokeWidth={2.2} />
                        </span>
                        <span className="cb-section-label">{t.kindLabel}</span>
                    </div>
                    <div className="cb-kinds">
                        {KINDS.map((k) => {
                            const Icon = k.icon;
                            const active = kind === k.id;
                            return (
                                <button
                                    key={k.id}
                                    type="button"
                                    className={`cb-kind ${active ? "cb-kind-active" : ""}`}
                                    onClick={() => setKind(k.id)}
                                    disabled={loading}
                                >
                                    <Icon size={16} strokeWidth={1.8} />
                                    <span>{t[k.labelKey]}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="cb-examples">
                    <span className="cb-examples-label">{t.examples}</span>
                    {examples.map((ex, i) => (
                        <button
                            key={i}
                            type="button"
                            className="cb-example"
                            onClick={() => setPrompt(ex)}
                            disabled={loading}
                        >
                            {ex}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    className="cb-cta"
                    onClick={handleGenerate}
                    disabled={loading || !prompt.trim()}
                >
                    {loading ? (
                        <>
                            <span className="cb-spinner" />
                            <span>{t.generating}</span>
                        </>
                    ) : (
                        <>
                            <Sparkles size={16} strokeWidth={2.2} />
                            <span>{t.generate}</span>
                        </>
                    )}
                </button>
            </section>

            {/* INLINE ERROR */}
            <AnimatePresence>
                {error && (
                    <motion.div
                        key="error"
                        className="cb-error"
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                    >
                        <AlertCircle size={18} strokeWidth={2} className="cb-error-icon" />
                        <div className="cb-error-body">
                            <div className="cb-error-title">{t.errorTitle}</div>
                            <div className="cb-error-detail">{error}</div>
                        </div>
                        <button className="cb-error-close" onClick={() => setError(null)} aria-label="close">
                            <X size={16} />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* EMPTY / LOADING / RESULT */}
            <AnimatePresence mode="wait">
                {!result && !loading && !error && (
                    <motion.div
                        key="empty"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="cb-empty"
                    >
                        <span className="cb-empty-icon">
                            <Code2 size={28} strokeWidth={1.7} />
                        </span>
                        <div>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "inherit" }}>{t.emptyTitle}</h3>
                            <p style={{ marginTop: 6 }}>{t.emptyHint}</p>
                        </div>
                        <div className="cb-empty-steps">
                            <div className="cb-empty-step">
                                <span className="cb-empty-step-num">1</span>
                                <span className="cb-empty-step-text">{t.step1}</span>
                            </div>
                            <div className="cb-empty-step">
                                <span className="cb-empty-step-num">2</span>
                                <span className="cb-empty-step-text">{t.step2}</span>
                            </div>
                            <div className="cb-empty-step">
                                <span className="cb-empty-step-num">3</span>
                                <span className="cb-empty-step-text">{t.step3}</span>
                            </div>
                        </div>
                    </motion.div>
                )}

                {loading && (
                    <motion.div
                        key="loading"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="cb-loading"
                    >
                        <span className="cb-loading-icon">
                            <Loader2 size={26} strokeWidth={2} />
                        </span>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "inherit" }}>{t.generating}</h3>
                        <div className="cb-loading-bar" />
                        <p>{t.loadingHint}</p>
                    </motion.div>
                )}

                {result && !loading && (
                    <motion.section
                        key="result"
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="cb-result"
                    >
                        <div className="cb-result-head">
                            <div className="cb-result-meta">
                                <h2 className="cb-result-title">{result.title}</h2>
                                <p className="cb-result-summary">{result.summary}</p>
                                <div className="cb-result-badges">
                                    <span className="cb-badge">
                                        <Cpu size={11} strokeWidth={2.2} />
                                        {result.model}
                                    </span>
                                    <span className="cb-badge cb-badge-neutral">
                                        <FileCode size={11} strokeWidth={2.2} />
                                        {result.files.length} {result.files.length > 1 ? "files" : "file"}
                                    </span>
                                    <span className="cb-badge cb-badge-neutral">
                                        ~{totalLines(result.files)} lines
                                    </span>
                                </div>
                            </div>
                            <div className="cb-result-actions">
                                <button className="cb-btn cb-btn-primary" onClick={handleDownloadZip}>
                                    <Download size={15} strokeWidth={2} />
                                    <span>{t.downloadAll}</span>
                                </button>
                            </div>
                        </div>

                        {result.preview_html && (
                            <div className="cb-tabs">
                                <button
                                    className={`cb-tab ${view === "preview" ? "cb-tab-active" : ""}`}
                                    onClick={() => setView("preview")}
                                >
                                    <Eye size={14} strokeWidth={2} />
                                    <span>{t.preview}</span>
                                </button>
                                <button
                                    className={`cb-tab ${view === "code" ? "cb-tab-active" : ""}`}
                                    onClick={() => setView("code")}
                                >
                                    <FileCode size={14} strokeWidth={2} />
                                    <span>{t.code}</span>
                                </button>
                            </div>
                        )}

                        {view === "preview" && result.preview_html ? (
                            <div className="cb-preview-wrap">
                                <iframe
                                    title="preview"
                                    sandbox="allow-scripts"
                                    srcDoc={result.preview_html}
                                    className="cb-preview-iframe"
                                />
                            </div>
                        ) : (
                            <div className="cb-files-layout">
                                <aside className="cb-files-list">
                                    <div className="cb-files-label">
                                        <span>{t.files}</span>
                                        <span className="cb-files-count">{result.files.length}</span>
                                    </div>
                                    {result.files.map((f, i) => (
                                        <button
                                            key={f.path}
                                            className={`cb-file ${i === activeFile ? "cb-file-active" : ""}`}
                                            onClick={() => setActiveFile(i)}
                                            title={f.path}
                                        >
                                            <FileCode size={13} strokeWidth={1.8} />
                                            <span className="cb-file-path">{f.path}</span>
                                            <span className="cb-file-lang">{f.language}</span>
                                        </button>
                                    ))}
                                </aside>

                                {file && (
                                    <div className="cb-code-pane">
                                        <div className="cb-code-head">
                                            <span className="cb-code-path">
                                                <FileCode size={13} strokeWidth={1.8} className="cb-code-path-icon" />
                                                <span>{file.path}</span>
                                            </span>
                                            <div className="cb-code-actions">
                                                <button
                                                    className="cb-btn cb-btn-ghost"
                                                    onClick={() => handleCopy(file)}
                                                    title={t.copy}
                                                >
                                                    {copiedPath === file.path ? (
                                                        <>
                                                            <Check size={14} strokeWidth={2.2} />
                                                            <span>{t.copied}</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy size={14} strokeWidth={2} />
                                                            <span>{t.copy}</span>
                                                        </>
                                                    )}
                                                </button>
                                                <button
                                                    className="cb-btn cb-btn-ghost"
                                                    onClick={() => handleDownloadFile(file)}
                                                    title={t.downloadFile}
                                                >
                                                    <Download size={14} strokeWidth={2} />
                                                    <span>{t.downloadFile}</span>
                                                </button>
                                            </div>
                                        </div>
                                        <div className="cb-code-body">
                                            <SyntaxHighlighter
                                                language={file.language}
                                                style={oneDark}
                                                showLineNumbers
                                                customStyle={{
                                                    margin: 0,
                                                    padding: "16px 18px",
                                                    background: "transparent",
                                                    fontSize: 13,
                                                    lineHeight: 1.6,
                                                }}
                                                lineNumberStyle={{
                                                    color: "#475569",
                                                    paddingRight: 16,
                                                    minWidth: 28,
                                                    userSelect: "none",
                                                }}
                                                wrapLongLines
                                            >
                                                {file.content}
                                            </SyntaxHighlighter>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {result.run_instructions && (
                            <div className="cb-run">
                                <div className="cb-run-head">
                                    <Terminal size={13} strokeWidth={2} />
                                    <span>{t.runInstructions}</span>
                                </div>
                                <pre className="cb-run-body">{result.run_instructions}</pre>
                            </div>
                        )}
                    </motion.section>
                )}
            </AnimatePresence>
        </div>
    );
};

export default CodeBuilderInterface;
