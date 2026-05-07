import {useEffect, useMemo, useState} from "react";
import {createAgent} from "../../api/agents";
import {AgentConfig} from "../../types";
import {useKeycloakUser} from "../../auth/KeycloakProvider";
import {useNavigate} from "react-router-dom";
import toast from "react-hot-toast";
import {listWorkspaces} from "../../api/workspaces";

export interface Workspace {
    id: string;
    name: string;
    description?: string;
    user_id: string;
}

type Template = {
    id: string;
    icon: string;
    label: string;
    description: string;
    prompt: string;
    temperature: number;
};

export default function ConfigForm({
                                       onCreated,
                                   }: {
    onCreated: (agentId: string) => void;
}) {
    const navigate = useNavigate();
    const {userId} = useKeycloakUser();
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    const [agent, setAgent] = useState<AgentConfig>({
        name: "",
        description: "",
        basePrompt: "",
        temperature: 0.7,
        workspaceId: ""
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);
    const [activeTemplate, setActiveTemplate] = useState<string | null>(null);

    const translations = {
        Français: {
            title: "Créer un agent",
            subtitle: "Donne vie à un assistant sur mesure en quelques secondes.",
            sectionIdentity: "Identité",
            sectionBehavior: "Comportement",
            sectionTuning: "Réglages",
            agentNameLabel: "Nom de l'agent",
            agentNamePlaceholder: "ex. Analyste Data, Coach Produit…",
            descriptionLabel: "Description courte",
            descriptionPlaceholder: "À quoi sert cet agent ?",
            rulesLabel: "Règles et rôle de l'agent",
            rulesPlaceholder: "Décris le rôle, le ton, et les règles que l'agent doit suivre.",
            workspaceLabel: "Espace de travail",
            workspaceLoading: "Chargement…",
            workspaceEmpty: "Aucun espace disponible",
            creativityLabel: "Créativité",
            creativityPrecise: "Précis",
            creativityBalanced: "Équilibré",
            creativityCreative: "Créatif",
            creativityHelp: "Plus la valeur est haute, plus les réponses sont inventives.",
            templatesLabel: "Démarrage rapide",
            previewTitle: "Aperçu",
            previewEmptyName: "Nom de l'agent",
            previewEmptyDesc: "Ta description apparaîtra ici…",
            tipsTitle: "Astuces",
            tip1: "Un rôle clair = un agent efficace.",
            tip2: "Précise ton (pro, amical, direct…).",
            tip3: "Commence bas en créativité pour des tâches factuelles.",
            cancel: "Annuler",
            submit: "Créer l'agent",
            submitting: "Création…",
            loadWorkspacesError: "Échec du chargement des espaces de travail",
            createSuccess: "Agent créé avec succès !",
            createError: "La création de l'agent a échoué",
        },
        English: {
            title: "Create an agent",
            subtitle: "Spin up a tailor-made assistant in seconds.",
            sectionIdentity: "Identity",
            sectionBehavior: "Behavior",
            sectionTuning: "Tuning",
            agentNameLabel: "Agent name",
            agentNamePlaceholder: "e.g. Data Analyst, Product Coach…",
            descriptionLabel: "Short description",
            descriptionPlaceholder: "What is this agent for?",
            rulesLabel: "Agent rules and role",
            rulesPlaceholder: "Describe role, tone, and rules the agent should follow.",
            workspaceLabel: "Workspace",
            workspaceLoading: "Loading…",
            workspaceEmpty: "No workspace available",
            creativityLabel: "Creativity",
            creativityPrecise: "Precise",
            creativityBalanced: "Balanced",
            creativityCreative: "Creative",
            creativityHelp: "Higher values yield more inventive replies.",
            templatesLabel: "Quick start",
            previewTitle: "Preview",
            previewEmptyName: "Agent name",
            previewEmptyDesc: "Your description will appear here…",
            tipsTitle: "Tips",
            tip1: "A clear role = a sharp agent.",
            tip2: "Set the tone (pro, friendly, direct…).",
            tip3: "Keep creativity low for factual tasks.",
            cancel: "Cancel",
            submit: "Create agent",
            submitting: "Creating…",
            loadWorkspacesError: "Failed to load workspaces",
            createSuccess: "Agent created successfully!",
            createError: "Agent creation failed",
        },
        Espagnol: {
            title: "Crear un agente",
            subtitle: "Crea un asistente a medida en segundos.",
            sectionIdentity: "Identidad",
            sectionBehavior: "Comportamiento",
            sectionTuning: "Ajustes",
            agentNameLabel: "Nombre del agente",
            agentNamePlaceholder: "ej. Analista de Datos, Coach de Producto…",
            descriptionLabel: "Descripción breve",
            descriptionPlaceholder: "¿Para qué sirve este agente?",
            rulesLabel: "Reglas y rol del agente",
            rulesPlaceholder: "Describe el rol, el tono y las reglas que debe seguir.",
            workspaceLabel: "Espacio de trabajo",
            workspaceLoading: "Cargando…",
            workspaceEmpty: "No hay espacios disponibles",
            creativityLabel: "Creatividad",
            creativityPrecise: "Preciso",
            creativityBalanced: "Equilibrado",
            creativityCreative: "Creativo",
            creativityHelp: "Valores más altos dan respuestas más creativas.",
            templatesLabel: "Inicio rápido",
            previewTitle: "Vista previa",
            previewEmptyName: "Nombre del agente",
            previewEmptyDesc: "Tu descripción aparecerá aquí…",
            tipsTitle: "Consejos",
            tip1: "Un rol claro = un agente eficaz.",
            tip2: "Define el tono (pro, amigable, directo…).",
            tip3: "Baja creatividad para tareas factuales.",
            cancel: "Cancelar",
            submit: "Crear agente",
            submitting: "Creando…",
            loadWorkspacesError: "Error al cargar espacios de trabajo",
            createSuccess: "¡Agente creado con éxito!",
            createError: "La creación del agente falló",
        },
        Deutsch: {
            title: "Agent erstellen",
            subtitle: "Erstelle in Sekunden einen maßgeschneiderten Assistenten.",
            sectionIdentity: "Identität",
            sectionBehavior: "Verhalten",
            sectionTuning: "Feinschliff",
            agentNameLabel: "Agentenname",
            agentNamePlaceholder: "z. B. Data Analyst, Produkt-Coach…",
            descriptionLabel: "Kurzbeschreibung",
            descriptionPlaceholder: "Wofür ist dieser Agent gedacht?",
            rulesLabel: "Agentenregeln und Rolle",
            rulesPlaceholder: "Beschreibe Rolle, Ton und Regeln, die der Agent befolgen soll.",
            workspaceLabel: "Arbeitsbereich",
            workspaceLoading: "Laden…",
            workspaceEmpty: "Kein Arbeitsbereich verfügbar",
            creativityLabel: "Kreativität",
            creativityPrecise: "Präzise",
            creativityBalanced: "Ausgewogen",
            creativityCreative: "Kreativ",
            creativityHelp: "Höhere Werte führen zu kreativeren Antworten.",
            templatesLabel: "Schnellstart",
            previewTitle: "Vorschau",
            previewEmptyName: "Agentenname",
            previewEmptyDesc: "Deine Beschreibung erscheint hier…",
            tipsTitle: "Tipps",
            tip1: "Klare Rolle = starker Agent.",
            tip2: "Lege den Ton fest (professionell, freundlich, direkt…).",
            tip3: "Niedrige Kreativität für faktische Aufgaben.",
            cancel: "Abbrechen",
            submit: "Agent erstellen",
            submitting: "Erstellen…",
            loadWorkspacesError: "Arbeitsbereiche konnten nicht geladen werden",
            createSuccess: "Agent erfolgreich erstellt!",
            createError: "Agent konnte nicht erstellt werden",
        },
    };

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    const templatesByLang: Record<string, Template[]> = {
        Français: [
            {id: "analyst", icon: "📊", label: "Analyste", description: "Données, synthèses, insights.", prompt: "Tu es un analyste senior. Fournis des analyses claires, structurées, chiffrées. Pose des questions si les données sont incomplètes.", temperature: 0.3},
            {id: "writer", icon: "✍️", label: "Rédacteur", description: "Contenus clairs et engageants.", prompt: "Tu es un rédacteur professionnel. Écris un contenu fluide, structuré, au ton adapté à l'audience. Propose toujours des variantes.", temperature: 0.75},
            {id: "coach", icon: "🧭", label: "Coach", description: "Accompagne, questionne, motive.", prompt: "Tu es un coach bienveillant et exigeant. Écoute, reformule, pose des questions puissantes, guide sans imposer.", temperature: 0.6},
            {id: "dev", icon: "💻", label: "Développeur", description: "Code propre, explications nettes.", prompt: "Tu es un développeur senior. Fournis du code propre, testé, commenté. Explique brièvement les choix techniques.", temperature: 0.2},
        ],
        English: [
            {id: "analyst", icon: "📊", label: "Analyst", description: "Data, synthesis, insights.", prompt: "You are a senior analyst. Provide clear, structured, data-backed analyses. Ask for missing data if needed.", temperature: 0.3},
            {id: "writer", icon: "✍️", label: "Writer", description: "Clear, engaging content.", prompt: "You are a professional writer. Produce fluent, structured content with a tone matching the audience. Always offer variants.", temperature: 0.75},
            {id: "coach", icon: "🧭", label: "Coach", description: "Guides, questions, motivates.", prompt: "You are a supportive yet demanding coach. Listen, rephrase, ask powerful questions, guide without imposing.", temperature: 0.6},
            {id: "dev", icon: "💻", label: "Developer", description: "Clean code, crisp explanations.", prompt: "You are a senior developer. Deliver clean, tested, commented code. Briefly justify technical choices.", temperature: 0.2},
        ],
        Espagnol: [
            {id: "analyst", icon: "📊", label: "Analista", description: "Datos, síntesis, insights.", prompt: "Eres un analista senior. Entrega análisis claros, estructurados y respaldados por datos. Pide datos faltantes si es necesario.", temperature: 0.3},
            {id: "writer", icon: "✍️", label: "Redactor", description: "Contenido claro y atractivo.", prompt: "Eres un redactor profesional. Crea contenido fluido y estructurado con el tono adecuado. Ofrece variantes.", temperature: 0.75},
            {id: "coach", icon: "🧭", label: "Coach", description: "Acompaña, pregunta, motiva.", prompt: "Eres un coach exigente y empático. Escucha, reformula, haz preguntas potentes, guía sin imponer.", temperature: 0.6},
            {id: "dev", icon: "💻", label: "Desarrollador", description: "Código limpio, explicaciones claras.", prompt: "Eres un desarrollador senior. Entrega código limpio, probado y comentado. Justifica brevemente las decisiones técnicas.", temperature: 0.2},
        ],
        Deutsch: [
            {id: "analyst", icon: "📊", label: "Analyst", description: "Daten, Zusammenfassungen, Insights.", prompt: "Du bist ein Senior Analyst. Liefere klare, strukturierte, datenbasierte Analysen. Frage bei fehlenden Daten nach.", temperature: 0.3},
            {id: "writer", icon: "✍️", label: "Redakteur", description: "Klare, fesselnde Inhalte.", prompt: "Du bist ein professioneller Redakteur. Erstelle flüssige, strukturierte Inhalte mit passendem Ton. Biete immer Varianten an.", temperature: 0.75},
            {id: "coach", icon: "🧭", label: "Coach", description: "Begleitet, hinterfragt, motiviert.", prompt: "Du bist ein einfühlsamer und anspruchsvoller Coach. Höre zu, formuliere um, stelle starke Fragen, leite ohne zu bestimmen.", temperature: 0.6},
            {id: "dev", icon: "💻", label: "Entwickler", description: "Sauberer Code, klare Erklärungen.", prompt: "Du bist ein Senior-Entwickler. Liefere sauberen, getesteten, kommentierten Code. Begründe technische Entscheidungen kurz.", temperature: 0.2},
        ],
    };

    const templates = templatesByLang[currentLanguage] || templatesByLang.Français;

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener("storage", handleStorageChange);

        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    // Load workspaces for this user
    useEffect(() => {
        if (!userId) return;

        (async () => {
            try {
                const data = await listWorkspaces(userId);
                const wsList = data.workspaces || [];
                setWorkspaces(wsList);

                if (wsList.length > 0 && !agent.workspaceId) {
                    setAgent(prev => ({
                        ...prev,
                        workspaceId: wsList[0].id,
                    }));
                }
            } catch (error: any) {
                toast.error(error.message || t.loadWorkspacesError);
            } finally {
                setIsLoadingWorkspaces(false);
            }
        })();
    }, [userId, currentLanguage]);

    const handleChange = (
        e: React.ChangeEvent<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >
    ) => {
        const {name, value} = e.target;
        setAgent(prev => ({
            ...prev,
            [name]: name === "temperature" ? parseFloat(value) : value,
        }));
    };

    const applyTemplate = (tpl: Template) => {
        setActiveTemplate(tpl.id);
        setAgent(prev => ({
            ...prev,
            basePrompt: tpl.prompt,
            temperature: tpl.temperature,
            description: prev.description || tpl.description,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            const payload = {...agent, userId};
            const res = await createAgent(payload);
            if (onCreated && res.id) onCreated(res.id);

            toast.success(t.createSuccess);
            setTimeout(() => {
                navigate("/agents");
            }, 600);

        } catch (err: any) {
            toast.error(
                err?.response?.data?.message ||
                err?.message ||
                t.createError
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const initials = useMemo(() => {
        const n = agent.name.trim();
        if (!n) return "A";
        const parts = n.split(/\s+/);
        return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
    }, [agent.name]);

    const tempLabel =
        agent.temperature <= 0.33 ? t.creativityPrecise
        : agent.temperature <= 0.66 ? t.creativityBalanced
        : t.creativityCreative;

    return (
        <div className="ms-cf-wrapper">
            <div className="ms-cf-container">
                {/* HERO */}
                <div className="ms-cf-hero">
                    <div className="ms-cf-hero-inner">
                        <div className="ms-cf-badge">
                            <span className="ms-cf-dot"/>
                            MindState · AI Studio
                        </div>
                        <h2 className="ms-cf-title">{t.title}</h2>
                        <p className="ms-cf-subtitle">{t.subtitle}</p>
                    </div>
                    <button type="button" className="ms-cf-close" onClick={() => navigate("/agents")} aria-label="Close">✕</button>
                </div>

                {/* BODY */}
                <form className="ms-cf-body" onSubmit={handleSubmit}>
                    {/* LEFT: FORM */}
                    <div className="ms-cf-left">
                        {/* Templates */}
                        <div className="ms-cf-section">
                            <div className="ms-cf-section-head">
                                <span className="ms-cf-section-kicker">{t.templatesLabel}</span>
                            </div>
                            <div className="ms-cf-templates">
                                {templates.map(tpl => (
                                    <button
                                        key={tpl.id}
                                        type="button"
                                        className={`ms-cf-tpl ${activeTemplate === tpl.id ? "active" : ""}`}
                                        onClick={() => applyTemplate(tpl)}
                                    >
                                        <span className="ms-cf-tpl-icon">{tpl.icon}</span>
                                        <span className="ms-cf-tpl-label">{tpl.label}</span>
                                        <span className="ms-cf-tpl-desc">{tpl.description}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Identity */}
                        <div className="ms-cf-section">
                            <div className="ms-cf-section-head">
                                <span className="ms-cf-step">1</span>
                                <span className="ms-cf-section-title">{t.sectionIdentity}</span>
                            </div>
                            <div className="ms-cf-field">
                                <div className="ms-cf-label-row">
                                    <label className="ms-cf-label">{t.agentNameLabel}</label>
                                    <span className="ms-cf-counter">{agent.name.length}/40</span>
                                </div>
                                <input
                                    required
                                    maxLength={40}
                                    className="ms-cf-input"
                                    type="text"
                                    name="name"
                                    value={agent.name}
                                    onChange={handleChange}
                                    placeholder={t.agentNamePlaceholder}
                                />
                            </div>
                            <div className="ms-cf-field">
                                <div className="ms-cf-label-row">
                                    <label className="ms-cf-label">{t.descriptionLabel}</label>
                                    <span className="ms-cf-counter">{agent.description.length}/140</span>
                                </div>
                                <textarea
                                    maxLength={140}
                                    className="ms-cf-input ms-cf-textarea"
                                    name="description"
                                    value={agent.description}
                                    onChange={handleChange}
                                    placeholder={t.descriptionPlaceholder}
                                    rows={2}
                                />
                            </div>
                            <div className="ms-cf-field">
                                <label className="ms-cf-label">{t.workspaceLabel}</label>
                                <select
                                    required
                                    name="workspaceId"
                                    className="ms-cf-input ms-cf-select"
                                    value={agent.workspaceId}
                                    onChange={handleChange}
                                    disabled={isLoadingWorkspaces || workspaces.length === 0}
                                >
                                    {isLoadingWorkspaces && <option value="">{t.workspaceLoading}</option>}
                                    {!isLoadingWorkspaces && workspaces.length === 0 && <option value="">{t.workspaceEmpty}</option>}
                                    {!isLoadingWorkspaces && workspaces.length > 0 && workspaces.map(ws => (
                                        <option key={ws.id} value={ws.id}>{ws.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Behavior */}
                        <div className="ms-cf-section">
                            <div className="ms-cf-section-head">
                                <span className="ms-cf-step">2</span>
                                <span className="ms-cf-section-title">{t.sectionBehavior}</span>
                            </div>
                            <div className="ms-cf-field">
                                <label className="ms-cf-label">{t.rulesLabel}</label>
                                <textarea
                                    required
                                    className="ms-cf-input ms-cf-textarea ms-cf-textarea-lg"
                                    name="basePrompt"
                                    value={agent.basePrompt}
                                    onChange={handleChange}
                                    placeholder={t.rulesPlaceholder}
                                    rows={5}
                                />
                            </div>
                        </div>

                        {/* Tuning */}
                        <div className="ms-cf-section">
                            <div className="ms-cf-section-head">
                                <span className="ms-cf-step">3</span>
                                <span className="ms-cf-section-title">{t.sectionTuning}</span>
                            </div>
                            <div className="ms-cf-field">
                                <div className="ms-cf-label-row">
                                    <label className="ms-cf-label">{t.creativityLabel}</label>
                                    <span className="ms-cf-chip">{tempLabel} · {agent.temperature.toFixed(2)}</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.01"
                                    name="temperature"
                                    value={agent.temperature}
                                    onChange={handleChange}
                                    className="ms-cf-slider"
                                />
                                <div className="ms-cf-slider-markers">
                                    <span>{t.creativityPrecise}</span>
                                    <span>{t.creativityBalanced}</span>
                                    <span>{t.creativityCreative}</span>
                                </div>
                                <p className="ms-cf-help">{t.creativityHelp}</p>
                            </div>
                        </div>

                        <div className="ms-cf-actions">
                            <button type="button" className="ms-cf-btn-cancel" onClick={() => navigate("/agents")}>
                                {t.cancel}
                            </button>
                            <button type="submit" className="ms-cf-btn-submit" disabled={isSubmitting}>
                                {isSubmitting ? t.submitting : t.submit}
                            </button>
                        </div>
                    </div>

                    {/* RIGHT: PREVIEW */}
                    <aside className="ms-cf-right">
                        <div className="ms-cf-preview">
                            <div className="ms-cf-preview-head">{t.previewTitle}</div>
                            <div className="ms-cf-preview-card">
                                <div className="ms-cf-avatar">{initials}</div>
                                <div className="ms-cf-preview-name">
                                    {agent.name || <span className="ms-cf-muted">{t.previewEmptyName}</span>}
                                </div>
                                <div className="ms-cf-preview-desc">
                                    {agent.description || <span className="ms-cf-muted">{t.previewEmptyDesc}</span>}
                                </div>
                                <div className="ms-cf-preview-chip">{tempLabel}</div>
                            </div>
                        </div>

                        <div className="ms-cf-tips">
                            <div className="ms-cf-tips-head">💡 {t.tipsTitle}</div>
                            <ul>
                                <li>{t.tip1}</li>
                                <li>{t.tip2}</li>
                                <li>{t.tip3}</li>
                            </ul>
                        </div>
                    </aside>
                </form>

                <style>{`
    .ms-cf-wrapper {
        width: 100%;
        min-height: 100dvh;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 2rem 1rem;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
    }
    .ms-cf-container {
        width: 100%;
        max-width: 1080px;
        background: var(--app-surface, #fff);
        border-radius: 20px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04);
        border: 1px solid var(--app-border, #eef0f3);
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }
    .ms-cf-hero {
        position: relative;
        padding: 1.75rem 1.75rem 1.5rem;
        background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
        color: #fff;
    }
    .ms-cf-hero-inner { max-width: 720px; }
    .ms-cf-badge {
        display: inline-flex; align-items: center; gap: 0.5rem;
        background: rgba(255,255,255,0.18);
        backdrop-filter: blur(6px);
        padding: 0.3rem 0.7rem; border-radius: 999px;
        font-size: 0.72rem; font-weight: 600; letter-spacing: 0.02em;
        border: 1px solid rgba(255,255,255,0.25);
    }
    .ms-cf-dot {
        width: 7px; height: 7px; border-radius: 50%;
        background: #fff;
        box-shadow: 0 0 0 0 rgba(255,255,255,0.8);
        animation: ms-cf-pulse 1.8s ease-in-out infinite;
    }
    @keyframes ms-cf-pulse {
        0%,100% { box-shadow: 0 0 0 0 rgba(255,255,255,0.7); }
        50% { box-shadow: 0 0 0 6px rgba(255,255,255,0); }
    }
    .ms-cf-title {
        font-family: 'Syne', 'Inter', sans-serif;
        font-size: 1.6rem; font-weight: 700; margin: 0.6rem 0 0.25rem;
        letter-spacing: -0.01em;
    }
    .ms-cf-subtitle { margin: 0; font-size: 0.9rem; opacity: 0.95; }
    .ms-cf-close {
        position: absolute; top: 1rem; right: 1rem;
        width: 32px; height: 32px; border-radius: 50%;
        background: rgba(255,255,255,0.18); border: 1px solid rgba(255,255,255,0.25);
        color: #fff; cursor: pointer; font-size: 0.9rem;
        display: flex; align-items: center; justify-content: center;
        transition: all 0.2s;
    }
    .ms-cf-close:hover { background: rgba(255,255,255,0.3); transform: rotate(90deg); }

    .ms-cf-body {
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: 0;
    }
    .ms-cf-left { padding: 1.5rem 1.75rem; display: flex; flex-direction: column; gap: 1.25rem; }
    .ms-cf-right {
        padding: 1.5rem 1.75rem;
        background: var(--app-hover, #fafbfd);
        border-left: 1px solid var(--app-border, #eef0f3);
        display: flex; flex-direction: column; gap: 1rem;
    }

    .ms-cf-section { display: flex; flex-direction: column; gap: 0.7rem; }
    .ms-cf-section-head { display: flex; align-items: center; gap: 0.6rem; }
    .ms-cf-section-kicker {
        font-size: 0.7rem; font-weight: 700; letter-spacing: 0.12em;
        text-transform: uppercase; color: var(--app-text-secondary, #6b7280);
    }
    .ms-cf-step {
        width: 22px; height: 22px; border-radius: 50%;
        background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
        color: #fff; font-size: 0.72rem; font-weight: 700;
        display: flex; align-items: center; justify-content: center;
    }
    .ms-cf-section-title {
        font-family: 'Syne', 'Inter', sans-serif;
        font-size: 0.95rem; font-weight: 700; color: var(--app-text, #111827);
    }

    .ms-cf-templates { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.55rem; }
    .ms-cf-tpl {
        display: flex; flex-direction: column; gap: 0.2rem;
        padding: 0.7rem 0.8rem;
        border-radius: 12px; cursor: pointer;
        background: var(--app-surface, #fff);
        border: 1px solid var(--app-border, #e5e7eb);
        text-align: left;
        transition: all 0.2s;
    }
    .ms-cf-tpl:hover { border-color: var(--brand-accent, #EF4D7A); transform: translateY(-1px); box-shadow: 0 4px 12px rgba(239,77,122,0.1); }
    .ms-cf-tpl.active {
        border-color: transparent;
        background: linear-gradient(var(--app-surface,#fff), var(--app-surface,#fff)) padding-box,
                    linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%) border-box;
        border: 1.5px solid transparent;
        box-shadow: 0 4px 14px rgba(196,58,146,0.15);
    }
    .ms-cf-tpl-icon { font-size: 1.1rem; }
    .ms-cf-tpl-label { font-size: 0.85rem; font-weight: 600; color: var(--app-text, #111827); }
    .ms-cf-tpl-desc { font-size: 0.72rem; color: var(--app-text-secondary, #6b7280); }

    .ms-cf-field { display: flex; flex-direction: column; gap: 0.35rem; }
    .ms-cf-label-row { display: flex; justify-content: space-between; align-items: center; }
    .ms-cf-label { font-size: 0.8rem; font-weight: 600; color: var(--app-text, #374151); }
    .ms-cf-counter { font-size: 0.7rem; color: var(--app-text-muted, #9ca3af); font-variant-numeric: tabular-nums; }
    .ms-cf-chip {
        font-size: 0.72rem; font-weight: 600;
        padding: 0.2rem 0.55rem; border-radius: 999px;
        background: linear-gradient(100deg, rgba(245,130,46,0.12) 0%, rgba(239,77,122,0.12) 55%, rgba(196,58,146,0.12) 100%);
        color: var(--brand-primary, #C43A92);
        font-variant-numeric: tabular-nums;
    }
    .ms-cf-input {
        width: 100%; padding: 0.65rem 0.85rem;
        border: 1px solid var(--app-border, #e5e7eb);
        border-radius: 10px;
        font-family: inherit; font-size: 0.85rem;
        color: var(--app-text, #111827);
        background: var(--app-surface, #fff);
        transition: all 0.2s;
        box-sizing: border-box;
    }
    .ms-cf-input::placeholder { color: var(--app-text-muted, #9ca3af); }
    .ms-cf-input:focus {
        outline: none; border-color: var(--brand-accent, #EF4D7A);
        box-shadow: 0 0 0 3px rgba(239,77,122,0.12);
    }
    .ms-cf-textarea { resize: vertical; min-height: 60px; max-height: 140px; }
    .ms-cf-textarea-lg { min-height: 110px; max-height: 260px; }
    .ms-cf-select {
        cursor: pointer; appearance: none;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E");
        background-repeat: no-repeat; background-position: right 0.75rem center; background-size: 1rem;
        padding-right: 2.25rem;
    }

    .ms-cf-slider {
        width: 100%; height: 6px; border-radius: 6px;
        background: linear-gradient(90deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
        outline: none; appearance: none; cursor: pointer;
    }
    .ms-cf-slider::-webkit-slider-thumb {
        appearance: none; width: 20px; height: 20px;
        border-radius: 50%; background: #fff;
        border: 2px solid var(--brand-accent, #EF4D7A); cursor: pointer;
        box-shadow: 0 2px 6px rgba(239,77,122,0.35);
        transition: transform 0.15s;
    }
    .ms-cf-slider::-webkit-slider-thumb:hover { transform: scale(1.1); }
    .ms-cf-slider::-moz-range-thumb {
        width: 20px; height: 20px; border-radius: 50%;
        background: #fff; border: 2px solid var(--brand-accent, #EF4D7A);
        cursor: pointer; box-shadow: 0 2px 6px rgba(239,77,122,0.35);
    }
    .ms-cf-slider-markers {
        display: flex; justify-content: space-between;
        font-size: 0.68rem; color: var(--app-text-muted, #9ca3af);
        margin-top: 0.3rem; padding: 0 2px;
    }
    .ms-cf-help { margin: 0.35rem 0 0; font-size: 0.72rem; color: var(--app-text-secondary, #6b7280); }

    .ms-cf-actions { display: flex; gap: 0.75rem; margin-top: 0.5rem; }
    .ms-cf-btn-cancel, .ms-cf-btn-submit {
        flex: 1; padding: 0.8rem 1.25rem; border-radius: 10px;
        font-family: inherit; font-size: 0.85rem; font-weight: 600;
        cursor: pointer; transition: all 0.2s; border: none;
    }
    .ms-cf-btn-cancel {
        background: var(--app-surface, #fff);
        color: var(--app-text-secondary, #6b7280);
        border: 1px solid var(--app-border, #e5e7eb);
    }
    .ms-cf-btn-cancel:hover { background: var(--app-hover, #f9fafb); color: var(--app-text, #111827); }
    .ms-cf-btn-submit {
        background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
        color: #fff;
        box-shadow: 0 4px 14px rgba(239,77,122,0.35);
    }
    .ms-cf-btn-submit:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(239,77,122,0.45); }
    .ms-cf-btn-submit:disabled { opacity: 0.6; cursor: not-allowed; }

    /* Preview */
    .ms-cf-preview { display: flex; flex-direction: column; gap: 0.6rem; }
    .ms-cf-preview-head {
        font-size: 0.7rem; font-weight: 700; letter-spacing: 0.12em;
        text-transform: uppercase; color: var(--app-text-secondary, #6b7280);
    }
    .ms-cf-preview-card {
        background: var(--app-surface, #fff);
        border: 1px solid var(--app-border, #eef0f3);
        border-radius: 14px; padding: 1.1rem;
        display: flex; flex-direction: column; gap: 0.5rem;
        position: relative; overflow: hidden;
    }
    .ms-cf-preview-card::before {
        content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px;
        background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
    }
    .ms-cf-avatar {
        width: 48px; height: 48px; border-radius: 14px;
        background: linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-primary, #C43A92) 100%);
        color: #fff; font-family: 'Syne', sans-serif;
        font-weight: 700; font-size: 1.2rem;
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 4px 12px rgba(239,77,122,0.3);
    }
    .ms-cf-preview-name {
        font-family: 'Syne', 'Inter', sans-serif;
        font-size: 1rem; font-weight: 700; color: var(--app-text, #111827);
    }
    .ms-cf-preview-desc { font-size: 0.82rem; color: var(--app-text-secondary, #6b7280); line-height: 1.4; }
    .ms-cf-muted { color: var(--app-text-muted, #9ca3af); font-style: italic; }
    .ms-cf-preview-chip {
        align-self: flex-start; margin-top: 0.3rem;
        font-size: 0.7rem; font-weight: 600;
        padding: 0.22rem 0.6rem; border-radius: 999px;
        background: linear-gradient(100deg, rgba(245,130,46,0.12) 0%, rgba(239,77,122,0.12) 55%, rgba(196,58,146,0.12) 100%);
        color: var(--brand-primary, #C43A92);
    }

    .ms-cf-tips {
        background: var(--app-surface, #fff);
        border: 1px dashed var(--app-border, #e5e7eb);
        border-radius: 14px; padding: 1rem;
    }
    .ms-cf-tips-head { font-size: 0.8rem; font-weight: 700; color: var(--app-text, #111827); margin-bottom: 0.5rem; }
    .ms-cf-tips ul { margin: 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.3rem; }
    .ms-cf-tips li { font-size: 0.78rem; color: var(--app-text-secondary, #6b7280); line-height: 1.4; }

    @media (max-width: 880px) {
        .ms-cf-body { grid-template-columns: 1fr; }
        .ms-cf-right { border-left: none; border-top: 1px solid var(--app-border, #eef0f3); }
    }
    @media (max-width: 560px) {
        .ms-cf-wrapper { padding: 0.75rem; }
        .ms-cf-container { border-radius: 14px; }
        .ms-cf-hero { padding: 1.25rem 1.25rem 1.1rem; }
        .ms-cf-title { font-size: 1.3rem; }
        .ms-cf-left, .ms-cf-right { padding: 1.1rem 1.1rem; }
        .ms-cf-templates { grid-template-columns: 1fr; }
        .ms-cf-actions { flex-direction: column-reverse; }
    }
`}</style>
            </div>
        </div>
    );
}
