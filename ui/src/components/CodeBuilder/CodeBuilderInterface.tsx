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
        title: "Code Builder",
        subtitle:
            "Décrivez ce que vous voulez créer — l'agent génère un projet complet, prêt à copier ou télécharger.",
        promptLabel: "Que voulez-vous coder ?",
        promptPlaceholder:
            "ex: une landing page SaaS dark mode avec hero, 3 features et un CTA…",
        kindLabel: "Type de projet",
        kinds_auto: "Auto",
        kinds_website: "Site web",
        kinds_react: "Composant React",
        kinds_python: "Script Python",
        kinds_api: "API FastAPI",
        kinds_snippet: "Snippet",
        generate: "Générer le code",
        generating: "Génération…",
        examples: "Exemples",
        ex1: "Landing page SaaS dark mode avec pricing 3 plans",
        ex2: "Composant React de tableau de bord ventes avec graphique",
        ex3: "Script Python qui fusionne plusieurs CSV en un seul",
        ex4: "API FastAPI todo list avec CRUD en mémoire",
        files: "Fichiers",
        preview: "Aperçu",
        code: "Code",
        copy: "Copier",
        copied: "Copié !",
        downloadFile: "Télécharger ce fichier",
        downloadAll: "Télécharger tout (.zip)",
        runInstructions: "Comment l'exécuter",
        modelLabel: "Modèle",
        emptyHint:
            "Le code généré apparaîtra ici. Copiez un fichier, téléchargez-le ou récupérez le projet complet en .zip.",
        promptRequired: "Décrivez d'abord ce que vous voulez coder.",
        genFailed: "La génération a échoué. Réessayez.",
        zipReady: "Archive .zip prête",
        new: "Nouvelle génération",
    },
    English: {
        back: "Back",
        title: "Code Builder",
        subtitle:
            "Describe what you want to build — the agent ships a complete project, ready to copy or download.",
        promptLabel: "What do you want to build?",
        promptPlaceholder: "e.g. dark-mode SaaS landing page with hero, 3 features and a CTA…",
        kindLabel: "Project type",
        kinds_auto: "Auto",
        kinds_website: "Website",
        kinds_react: "React component",
        kinds_python: "Python script",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Generate code",
        generating: "Generating…",
        examples: "Examples",
        ex1: "Dark-mode SaaS landing page with 3-tier pricing",
        ex2: "React sales dashboard component with a chart",
        ex3: "Python script that merges multiple CSVs into one",
        ex4: "FastAPI todo list with in-memory CRUD",
        files: "Files",
        preview: "Preview",
        code: "Code",
        copy: "Copy",
        copied: "Copied!",
        downloadFile: "Download file",
        downloadAll: "Download all (.zip)",
        runInstructions: "How to run",
        modelLabel: "Model",
        emptyHint:
            "Generated code will appear here. Copy a file, download it, or grab the whole project as a .zip.",
        promptRequired: "Describe what you want to build first.",
        genFailed: "Generation failed. Please retry.",
        zipReady: ".zip archive ready",
        new: "New generation",
    },
    Espagnol: {
        back: "Volver",
        title: "Code Builder",
        subtitle:
            "Describe lo que quieres construir — el agente entrega un proyecto completo, listo para copiar o descargar.",
        promptLabel: "¿Qué quieres programar?",
        promptPlaceholder: "ej: landing SaaS dark mode con hero, 3 features y CTA…",
        kindLabel: "Tipo de proyecto",
        kinds_auto: "Auto",
        kinds_website: "Sitio web",
        kinds_react: "Componente React",
        kinds_python: "Script Python",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Generar código",
        generating: "Generando…",
        examples: "Ejemplos",
        ex1: "Landing SaaS dark mode con pricing de 3 planes",
        ex2: "Componente React dashboard de ventas con gráfico",
        ex3: "Script Python que fusiona varios CSV en uno",
        ex4: "API FastAPI todo con CRUD en memoria",
        files: "Archivos",
        preview: "Vista previa",
        code: "Código",
        copy: "Copiar",
        copied: "¡Copiado!",
        downloadFile: "Descargar archivo",
        downloadAll: "Descargar todo (.zip)",
        runInstructions: "Cómo ejecutar",
        modelLabel: "Modelo",
        emptyHint:
            "El código generado aparecerá aquí. Copia un archivo, descárgalo o llévate el proyecto entero en .zip.",
        promptRequired: "Describe primero lo que quieres construir.",
        genFailed: "La generación falló. Reintenta.",
        zipReady: "Archivo .zip listo",
        new: "Nueva generación",
    },
    Deutsch: {
        back: "Zurück",
        title: "Code Builder",
        subtitle:
            "Beschreiben Sie, was Sie bauen möchten — der Agent liefert ein vollständiges Projekt, bereit zum Kopieren oder Herunterladen.",
        promptLabel: "Was möchten Sie programmieren?",
        promptPlaceholder: "z.B. Dark-Mode SaaS Landingpage mit Hero, 3 Features, CTA…",
        kindLabel: "Projekttyp",
        kinds_auto: "Auto",
        kinds_website: "Website",
        kinds_react: "React-Komponente",
        kinds_python: "Python-Skript",
        kinds_api: "FastAPI",
        kinds_snippet: "Snippet",
        generate: "Code generieren",
        generating: "Generiere…",
        examples: "Beispiele",
        ex1: "Dark-Mode SaaS Landingpage mit 3-stufigem Pricing",
        ex2: "React Sales-Dashboard mit Diagramm",
        ex3: "Python-Skript, das mehrere CSVs zusammenführt",
        ex4: "FastAPI Todo-Liste mit In-Memory-CRUD",
        files: "Dateien",
        preview: "Vorschau",
        code: "Code",
        copy: "Kopieren",
        copied: "Kopiert!",
        downloadFile: "Datei herunterladen",
        downloadAll: "Alles herunterladen (.zip)",
        runInstructions: "So wird's ausgeführt",
        modelLabel: "Modell",
        emptyHint:
            "Generierter Code erscheint hier. Kopieren, herunterladen oder als .zip mitnehmen.",
        promptRequired: "Beschreiben Sie zuerst, was Sie bauen möchten.",
        genFailed: "Generierung fehlgeschlagen. Bitte erneut versuchen.",
        zipReady: ".zip-Archiv bereit",
        new: "Neue Generierung",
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

    const examples = useMemo(() => [t.ex1, t.ex2, t.ex3, t.ex4], [language]);

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            toast.error(t.promptRequired);
            return;
        }
        setLoading(true);
        setResult(null);
        setActiveFile(0);
        setView("code");
        try {
            const langCode = language === "Français" ? "fr" : language === "English" ? "en" : language === "Espagnol" ? "es" : "de";
            const res = await generateCode({ prompt: prompt.trim(), kind, language: langCode });
            setResult(res);
            if (res.preview_html) setView("preview");
        } catch (err: any) {
            const detail = err?.response?.data?.detail || err?.message;
            toast.error(detail || t.genFailed);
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
            <div className="cb-topbar">
                <button className="cb-back" onClick={() => navigate("/agents")}>
                    <ArrowLeft size={18} />
                    <span>{t.back}</span>
                </button>
                <div className="cb-brand">
                    <span className="cb-brand-dot" />
                    <span className="cb-brand-text">MindState AI</span>
                </div>
                <div className="cb-spacer" />
            </div>

            <div className="cb-container">
                <header className="cb-header">
                    <div className="cb-icon-pill">
                        <Code2 size={20} strokeWidth={2} />
                    </div>
                    <div className="cb-header-text">
                        <h1 className="cb-title">{t.title}</h1>
                        <p className="cb-subtitle">{t.subtitle}</p>
                    </div>
                </header>

                <section className="cb-form">
                    <label className="cb-label">{t.promptLabel}</label>
                    <textarea
                        className="cb-textarea"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={t.promptPlaceholder}
                        rows={4}
                        disabled={loading}
                    />

                    <div className="cb-kinds-head">
                        <span className="cb-section-chip">
                            <Sparkles size={13} strokeWidth={2.2} />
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

                    <div className="cb-examples">
                        <span className="cb-examples-label">{t.examples} :</span>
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

                    <div className="cb-actions">
                        <button
                            type="button"
                            className="cb-cta"
                            onClick={handleGenerate}
                            disabled={loading || !prompt.trim()}
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={16} className="cb-spin" />
                                    <span>{t.generating}</span>
                                </>
                            ) : (
                                <>
                                    <Sparkles size={16} />
                                    <span>{t.generate}</span>
                                </>
                            )}
                        </button>
                    </div>
                </section>

                <AnimatePresence mode="wait">
                    {!result && !loading && (
                        <motion.div
                            key="empty"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="cb-empty"
                        >
                            <Code2 size={28} className="cb-empty-icon" />
                            <p>{t.emptyHint}</p>
                        </motion.div>
                    )}

                    {loading && (
                        <motion.div
                            key="loading"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="cb-loading"
                        >
                            <Loader2 size={28} className="cb-spin" />
                            <p>{t.generating}</p>
                        </motion.div>
                    )}

                    {result && !loading && (
                        <motion.section
                            key="result"
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="cb-result"
                        >
                            <div className="cb-result-head">
                                <div className="cb-result-meta">
                                    <h2 className="cb-result-title">{result.title}</h2>
                                    <p className="cb-result-summary">{result.summary}</p>
                                    <span className="cb-model-badge">
                                        {t.modelLabel} : {result.model}
                                    </span>
                                </div>
                                <div className="cb-result-actions">
                                    <button className="cb-btn cb-btn-primary" onClick={handleDownloadZip}>
                                        <Download size={15} />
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
                                        <Eye size={14} />
                                        <span>{t.preview}</span>
                                    </button>
                                    <button
                                        className={`cb-tab ${view === "code" ? "cb-tab-active" : ""}`}
                                        onClick={() => setView("code")}
                                    >
                                        <FileCode size={14} />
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
                                        <div className="cb-files-label">{t.files}</div>
                                        {result.files.map((f, i) => (
                                            <button
                                                key={f.path}
                                                className={`cb-file ${i === activeFile ? "cb-file-active" : ""}`}
                                                onClick={() => setActiveFile(i)}
                                                title={f.path}
                                            >
                                                <FileCode size={13} />
                                                <span className="cb-file-path">{f.path}</span>
                                                <span className="cb-file-lang">{f.language}</span>
                                            </button>
                                        ))}
                                    </aside>

                                    {file && (
                                        <div className="cb-code-pane">
                                            <div className="cb-code-head">
                                                <span className="cb-code-path">{file.path}</span>
                                                <div className="cb-code-actions">
                                                    <button
                                                        className="cb-btn cb-btn-ghost"
                                                        onClick={() => handleCopy(file)}
                                                        title={t.copy}
                                                    >
                                                        {copiedPath === file.path ? (
                                                            <>
                                                                <Check size={14} />
                                                                <span>{t.copied}</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Copy size={14} />
                                                                <span>{t.copy}</span>
                                                            </>
                                                        )}
                                                    </button>
                                                    <button
                                                        className="cb-btn cb-btn-ghost"
                                                        onClick={() => handleDownloadFile(file)}
                                                        title={t.downloadFile}
                                                    >
                                                        <Download size={14} />
                                                        <span>.{(file.path.split(".").pop() || "txt")}</span>
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="cb-code-body">
                                                <SyntaxHighlighter
                                                    language={file.language}
                                                    style={oneDark}
                                                    customStyle={{
                                                        margin: 0,
                                                        padding: "16px 18px",
                                                        background: "transparent",
                                                        fontSize: 13,
                                                        lineHeight: 1.55,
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
                                        <Terminal size={14} />
                                        <span>{t.runInstructions}</span>
                                    </div>
                                    <pre className="cb-run-body">{result.run_instructions}</pre>
                                </div>
                            )}
                        </motion.section>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default CodeBuilderInterface;
