import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
    ReactFlow,
    ReactFlowProvider,
    Controls,
    MiniMap,
    Background,
    BackgroundVariant,
    addEdge,
    useNodesState,
    useEdgesState,
    useReactFlow,
    type Connection,
    type Edge,
    type Node,
    type NodeTypes,
    MarkerType,
    type DefaultEdgeOptions,
    Handle,
    Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import "./PlaybookAgent.css";

// ── Types ─────────────────────────────────────────────────────
interface Template {
    id: string;
    title: string;
    category: string;
    icon: string;
    color: string;
    description: string;
}

interface SavedPlaybook {
    id: string;
    title: string;
    category: string;
    created_at: string;
}

interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}

type TabKey = "templates" | "editor" | "library" | "flow";

// ── API base ──────────────────────────────────────────────────
const API = "/ai/api/playbook";

// ── Icon mapping ──────────────────────────────────────────────
const IconMap: Record<string, React.ReactNode> = {
    target: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>,
    rocket: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>,
    users: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
    clipboard: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>,
    "trending-up": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>,
    shield: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
    "edit-3": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>,
    search: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pb-icon"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
};

// ── Category colors ───────────────────────────────────────────
const CATEGORY_COLORS: Record<string, string> = {
    Sales: "var(--brand-primary, #C43A92)",
    Marketing: "#EC4899",
    RH: "#10B981",
    "Opérations": "#F59E0B",
    Startup: "#6366F1",
};

// ── Step Node for ReactFlow ───────────────────────────────────
function StepNode({ data }: { data: { label: string; step: number; color: string; description?: string } }) {
    return (
        <div className="pb-flow-node" style={{ borderColor: data.color }}>
            <Handle type="target" position={Position.Top} className="pb-handle" />
            <div className="pb-flow-node-header" style={{ background: data.color }}>
                <span className="pb-flow-step">Étape {data.step}</span>
            </div>
            <div className="pb-flow-node-body">
                <div className="pb-flow-node-title">{data.label}</div>
                {data.description && <div className="pb-flow-node-desc">{data.description}</div>}
            </div>
            <Handle type="source" position={Position.Bottom} className="pb-handle" />
        </div>
    );
}

const nodeTypes: NodeTypes = { stepNode: StepNode as any };

const defaultEdgeOptions: DefaultEdgeOptions = {
    animated: true,
    style: { stroke: "var(--brand-primary, #C43A92)", strokeWidth: 2 },
    markerEnd: { type: MarkerType.ArrowClosed, color: "var(--brand-primary, #C43A92)", width: 20, height: 20 },
};

// ── Main component ────────────────────────────────────────────
function PlaybookAgentInner() {
    const { userId, firstName, token } = useKeycloakUser();
    const authHeaders = (): Record<string, string> => ({
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    });
    const [activeTab, setActiveTab] = useState<TabKey>("templates");
    const [templates, setTemplates] = useState<Template[]>([
        { id: "sales-prospection", title: "Blueprint Prospection B2B", category: "Sales", icon: "target", color: "var(--brand-primary, #C43A92)", description: "Guide complet de prospection : ICP, canaux, scripts, séquences, KPIs" },
        { id: "marketing-launch", title: "Go-to-Market Launch", category: "Marketing", icon: "rocket", color: "#EC4899", description: "Plan de lancement produit complet : positionnement, canaux, timeline, budget" },
        { id: "hr-onboarding", title: "Onboarding Employé 30-60-90", category: "RH", icon: "users", color: "#10B981", description: "Programme d'intégration structuré sur 90 jours avec checklists" },
        { id: "ops-sop", title: "Standard Operating Procedures", category: "Opérations", icon: "clipboard", color: "#F59E0B", description: "Template SOP avec processus, responsables, checklists qualité" },
        { id: "startup-fundraise", title: "Guide Levée de Fonds", category: "Startup", icon: "trending-up", color: "#6366F1", description: "Stratégie complète de fundraising : préparation, pitch, term sheet, closing" },
        { id: "sales-objections", title: "Gestion des Objections", category: "Sales", icon: "shield", color: "#EF4444", description: "Scripts et techniques pour gérer toutes les objections commerciales" },
        { id: "marketing-content", title: "Stratégie Content Marketing", category: "Marketing", icon: "edit-3", color: "var(--brand-accent, #EF4D7A)", description: "Plan éditorial, création de contenu, distribution, mesure de performance" },
        { id: "hr-recruitment", title: "Processus de Recrutement", category: "RH", icon: "search", color: "#14B8A6", description: "Pipeline de recrutement end-to-end : sourcing, entretiens, offre, intégration" },
    ]);
    const [savedPlaybooks, setSavedPlaybooks] = useState<SavedPlaybook[]>([]);
    const [filterCategory, setFilterCategory] = useState<string>("all");

    // Editor state
    const [editorTitle, setEditorTitle] = useState("");
    const [editorCategory, setEditorCategory] = useState("Sales");
    const [editorContent, setEditorContent] = useState("");
    const [isGenerating, setIsGenerating] = useState(false);
    const [chatInput, setChatInput] = useState("");
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
    const chatEndRef = useRef<HTMLDivElement>(null);
    const editorContentRef = useRef<HTMLDivElement>(null);

    // Flow state
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const { fitView } = useReactFlow();

    const onConnect = useCallback(
        (params: Connection) => setEdges((eds) => addEdge(params, eds)),
        [setEdges]
    );

    // ── Load templates (refresh from backend if available) ────
    useEffect(() => {
        if (!token) return;
        fetch(`${API}/templates`, { headers: authHeaders() })
            .then(r => r.json())
            .then(d => { if (d.templates?.length) setTemplates(d.templates); })
            .catch(() => { /* fallback to hardcoded templates */ });
    }, [token]);

    // ── Load saved playbooks ──────────────────────────────────
    const loadSavedPlaybooks = useCallback(() => {
        if (!userId || !token) return;
        fetch(`${API}/list/${userId}`, { headers: authHeaders() })
            .then(r => r.json())
            .then(d => setSavedPlaybooks(d.playbooks || []))
            .catch(() => { });
    }, [userId, token]);

    useEffect(() => { loadSavedPlaybooks(); }, [loadSavedPlaybooks]);

    // ── Auto-scroll chat ──────────────────────────────────────
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [chatHistory]);

    // ── Generate from template ────────────────────────────────
    const generateFromTemplate = async (template: Template) => {
        setActiveTab("editor");
        setEditorTitle(template.title);
        setEditorCategory(template.category);
        setEditorContent("");
        setIsGenerating(true);
        setChatHistory([]);

        try {
            const res = await fetch(`${API}/generate-from-template`, {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    template_id: template.id,
                    user_id: userId,
                    model: "Qwen/Qwen3-30B-A3B-Instruct-2507",
                }),
            });

            if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);

            const reader = res.body?.getReader();
            const decoder = new TextDecoder();
            let full = "";

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    const chunk = decoder.decode(value, { stream: true });
                    for (const line of chunk.split("\n").filter(Boolean)) {
                        try {
                            const parsed = JSON.parse(line);
                            if (parsed.type === "stream" && parsed.content) {
                                full += parsed.content;
                                setEditorContent(full);
                            } else if (parsed.type === "error") {
                                setEditorContent(`⚠️ **Erreur :** ${parsed.message}\n\nVeuillez réessayer.`);
                            }
                        } catch { }
                    }
                }
            }

            if (!full) {
                setEditorContent("⚠️ **Aucune réponse du serveur.** Le service Strategic Blueprint n'est peut-être pas encore disponible. Veuillez réessayer plus tard.");
            } else {
                generateFlowFromContent(full, template.category);
            }
        } catch (e: any) {
            console.error("Template generation error:", e);
            setEditorContent(`⚠️ **Erreur de connexion au serveur Strategic Blueprint.**\n\n${e?.message || "Service temporairement indisponible."}\n\nVérifiez que le backend est déployé et réessayez.`);
        } finally {
            setIsGenerating(false);
        }
    };

    // ── Chat with Strategic Blueprint ─────────────────────────────────
    const sendChat = async () => {
        if (!chatInput.trim() || isGenerating) return;
        const msg = chatInput.trim();
        setChatInput("");

        const newHistory: ChatMessage[] = [...chatHistory, { role: "user", content: msg }];
        setChatHistory([...newHistory, { role: "assistant", content: "" }]);
        setIsGenerating(true);

        try {
            const res = await fetch(`${API}/chat`, {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    message: msg,
                    user_id: userId,
                    model: "Qwen/Qwen3-30B-A3B-Instruct-2507",
                    history: newHistory,
                }),
            });

            if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);

            const reader = res.body?.getReader();
            const decoder = new TextDecoder();
            let full = "";

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    const chunk = decoder.decode(value, { stream: true });
                    for (const line of chunk.split("\n").filter(Boolean)) {
                        try {
                            const parsed = JSON.parse(line);
                            if (parsed.type === "stream" && parsed.content) {
                                full += parsed.content;
                                setChatHistory([...newHistory, { role: "assistant", content: full }]);
                            } else if (parsed.type === "error") {
                                setChatHistory([...newHistory, { role: "assistant", content: `⚠️ ${parsed.message}` }]);
                            }
                        } catch { }
                    }
                }
            }

            if (!full) {
                setChatHistory([...newHistory, { role: "assistant", content: "⚠️ Le service Strategic Blueprint n'est pas encore disponible. Veuillez réessayer plus tard." }]);
            }

            // If it looks like a full playbook, update editor
            if (full.includes("##") && full.length > 500) {
                setEditorContent(full);
                const titleMatch = full.match(/^#\s+(.+)$/m) || full.match(/^##\s+(.+)$/m);
                if (titleMatch) setEditorTitle(titleMatch[1]);
            }
        } catch (e: any) {
            console.error("Chat error:", e);
            setChatHistory([...newHistory, { role: "assistant", content: `⚠️ **Erreur de connexion.** ${e?.message || "Service temporairement indisponible."}` }]);
        } finally {
            setIsGenerating(false);
        }
    };

    // ── Generate flow diagram from playbook content ───────────
    const generateFlowFromContent = (content: string, category: string) => {
        const color = CATEGORY_COLORS[category] || "var(--brand-primary, #C43A92)";
        const stepRegex = /^#{2,3}\s*(?:Étape|Step|Phase)?\s*\d*[.:)\-]?\s*(.+)$/gm;
        const matches: string[] = [];
        let m;
        while ((m = stepRegex.exec(content)) !== null) {
            matches.push(m[1].trim());
        }

        // Fallback: use all ## headings
        if (matches.length < 2) {
            const h2Regex = /^##\s+(.+)$/gm;
            while ((m = h2Regex.exec(content)) !== null) {
                matches.push(m[1].trim());
            }
        }

        if (matches.length === 0) return;

        const newNodes: Node[] = matches.slice(0, 12).map((label, i) => ({
            id: `step-${i}`,
            type: "stepNode",
            position: { x: 250, y: i * 140 },
            data: { label, step: i + 1, color },
        }));

        const newEdges: Edge[] = matches.slice(0, 11).map((_, i) => ({
            id: `edge-${i}`,
            source: `step-${i}`,
            target: `step-${i + 1}`,
            ...defaultEdgeOptions,
        }));

        setNodes(newNodes);
        setEdges(newEdges);
    };

    // ── Export PDF ─────────────────────────────────────────────
    const exportPDF = async () => {
        if (!editorContent) return;
        try {
            const res = await fetch(`${API}/export-pdf`, {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    title: editorTitle || "Strategic Blueprint",
                    category: editorCategory,
                    content: editorContent,
                    author: firstName,
                    user_id: userId,
                }),
            });
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `playbook_${editorTitle.replace(/\s/g, "_").substring(0, 30)}.pdf`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (e) {
            console.error("PDF export error:", e);
        }
    };

    // ── Save playbook ─────────────────────────────────────────
    const savePlaybook = async () => {
        if (!editorContent || !editorTitle) return;
        try {
            await fetch(`${API}/save`, {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    user_id: userId,
                    title: editorTitle,
                    category: editorCategory,
                    content: editorContent,
                    flow_data: { nodes, edges },
                }),
            });
            loadSavedPlaybooks();
        } catch (e) {
            console.error("Save error:", e);
        }
    };

    // ── Load saved playbook ───────────────────────────────────
    const loadPlaybook = async (id: string) => {
        try {
            const res = await fetch(`${API}/load/${userId}/${id}`, { headers: authHeaders() });
            const data = await res.json();
            setEditorTitle(data.title);
            setEditorCategory(data.category);
            setEditorContent(data.content);
            if (data.flow_data) {
                setNodes(data.flow_data.nodes || []);
                setEdges(data.flow_data.edges || []);
            }
            setActiveTab("editor");
        } catch (e) {
            console.error("Load error:", e);
        }
    };

    // ── Delete playbook ───────────────────────────────────────
    const deletePlaybook = async (id: string) => {
        try {
            await fetch(`${API}/delete/${userId}/${id}`, { method: "DELETE", headers: authHeaders() });
            loadSavedPlaybooks();
        } catch (e) {
            console.error("Delete error:", e);
        }
    };

    // ── Filtered templates ────────────────────────────────────
    const categories = useMemo(() => {
        const cats = [...new Set(templates.map(t => t.category))];
        return ["all", ...cats];
    }, [templates]);

    const filteredTemplates = useMemo(() => {
        if (filterCategory === "all") return templates;
        return templates.filter(t => t.category === filterCategory);
    }, [templates, filterCategory]);

    // ── Render ────────────────────────────────────────────────
    return (
        <div className="pb-app">
            {/* Sidebar */}
            <div className="pb-sidebar">
                <div className="pb-sidebar-brand">
                    <div className="pb-brand-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="12" y1="6" x2="16" y2="6"/><line x1="12" y1="10" x2="16" y2="10"/></svg>
                    </div>
                    <div>
                        <div className="pb-brand-name">Strategic Blueprint</div>
                        <div className="pb-brand-sub">Strategic Generator</div>
                    </div>
                </div>

                <nav className="pb-sidebar-nav">
                    <button className={`pb-nav-item ${activeTab === "templates" ? "active" : ""}`} onClick={() => setActiveTab("templates")}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
                        <span>Templates</span>
                    </button>
                    <button className={`pb-nav-item ${activeTab === "editor" ? "active" : ""}`} onClick={() => setActiveTab("editor")}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                        <span>Éditeur</span>
                    </button>
                    <button className={`pb-nav-item ${activeTab === "flow" ? "active" : ""}`} onClick={() => setActiveTab("flow")}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="5" r="3"/><line x1="12" y1="8" x2="12" y2="16"/><circle cx="12" cy="19" r="3"/><line x1="5" y1="12" x2="19" y2="12"/><circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
                        <span>Schéma</span>
                    </button>
                    <button className={`pb-nav-item ${activeTab === "library" ? "active" : ""}`} onClick={() => setActiveTab("library")}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                        <span>Bibliothèque</span>
                        {savedPlaybooks.length > 0 && <span className="pb-nav-badge">{savedPlaybooks.length}</span>}
                    </button>
                </nav>

                {/* Chat in sidebar */}
                <div className="pb-sidebar-chat">
                    <div className="pb-sidebar-chat-title">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        Assistant IA
                    </div>
                    <div className="pb-sidebar-chat-messages">
                        {chatHistory.length === 0 && (
                            <div className="pb-chat-empty">
                                Posez une question ou demandez un playbook personnalisé
                            </div>
                        )}
                        {chatHistory.map((msg, i) => (
                            <div key={i} className={`pb-chat-msg pb-chat-${msg.role}`}>
                                {msg.role === "assistant" ? (
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content || "..."}</ReactMarkdown>
                                ) : (
                                    <span>{msg.content}</span>
                                )}
                            </div>
                        ))}
                        <div ref={chatEndRef} />
                    </div>
                    <div className="pb-sidebar-chat-input">
                        <input
                            type="text"
                            placeholder="Demandez un playbook..."
                            value={chatInput}
                            onChange={e => setChatInput(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && sendChat()}
                            disabled={isGenerating}
                        />
                        <button onClick={sendChat} disabled={isGenerating || !chatInput.trim()} className="pb-send-btn">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                        </button>
                    </div>
                </div>
            </div>

            {/* Main content */}
            <div className="pb-main">
                {/* ── Templates tab ─────────────────────────── */}
                {activeTab === "templates" && (
                    <div className="pb-page">
                        <div className="pb-page-header">
                            <div>
                                <h1 className="pb-page-title">Templates Blueprint</h1>
                                <p className="pb-page-subtitle">Choisissez un template et générez un playbook professionnel en quelques secondes</p>
                            </div>
                            <button className="pb-action-btn" onClick={() => { setActiveTab("editor"); setEditorContent(""); setEditorTitle(""); setChatHistory([]); }}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Blueprint vierge
                            </button>
                        </div>

                        {/* Category filters */}
                        <div className="pb-filter-tabs">
                            {categories.map(cat => (
                                <button key={cat} className={`pb-filter-tab ${filterCategory === cat ? "active" : ""}`} onClick={() => setFilterCategory(cat)}
                                    style={filterCategory === cat && cat !== "all" ? { background: CATEGORY_COLORS[cat] || "var(--brand-primary, #C43A92)", color: "white" } : {}}>
                                    {cat === "all" ? "Tous" : cat}
                                </button>
                            ))}
                        </div>

                        {/* Template grid */}
                        <div className="pb-templates-grid">
                            {filteredTemplates.map(tpl => (
                                <div key={tpl.id} className="pb-template-card" onClick={() => generateFromTemplate(tpl)}>
                                    <div className="pb-template-icon" style={{ background: `${tpl.color}15`, color: tpl.color }}>
                                        {IconMap[tpl.icon] || IconMap.target}
                                    </div>
                                    <div className="pb-template-category" style={{ color: tpl.color }}>{tpl.category}</div>
                                    <h3 className="pb-template-title">{tpl.title}</h3>
                                    <p className="pb-template-desc">{tpl.description}</p>
                                    <div className="pb-template-footer">
                                        <span className="pb-template-generate">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                                            Générer
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── Editor tab ────────────────────────────── */}
                {activeTab === "editor" && (
                    <div className="pb-page">
                        <div className="pb-page-header">
                            <div>
                                <input
                                    className="pb-title-input"
                                    value={editorTitle}
                                    onChange={e => setEditorTitle(e.target.value)}
                                    placeholder="Titre du playbook..."
                                />
                                <select className="pb-category-select" value={editorCategory} onChange={e => setEditorCategory(e.target.value)}>
                                    <option>Sales</option>
                                    <option>Marketing</option>
                                    <option>RH</option>
                                    <option>Opérations</option>
                                    <option>Startup</option>
                                </select>
                            </div>
                            <div className="pb-header-actions">
                                <button className="pb-btn-secondary" onClick={() => { setActiveTab("flow"); if (editorContent) generateFlowFromContent(editorContent, editorCategory); setTimeout(() => fitView({ padding: 0.2 }), 200); }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><circle cx="12" cy="5" r="3"/><line x1="12" y1="8" x2="12" y2="16"/><circle cx="12" cy="19" r="3"/></svg>
                                    Voir le schéma
                                </button>
                                <button className="pb-btn-secondary" onClick={savePlaybook} disabled={!editorContent}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                                    Sauvegarder
                                </button>
                                <button className="pb-action-btn" onClick={exportPDF} disabled={!editorContent}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                                    Exporter PDF
                                </button>
                            </div>
                        </div>

                        {/* Editor content */}
                        <div className="pb-editor-area">
                            {editorContent ? (
                                <div className="pb-editor-preview" ref={editorContentRef}>
                                    {isGenerating && <div className="pb-generating-badge">Génération en cours...</div>}
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            table: ({ children }) => <div className="pb-table-wrap"><table className="pb-md-table">{children}</table></div>,
                                            th: ({ children }) => <th className="pb-md-th">{children}</th>,
                                            td: ({ children }) => <td className="pb-md-td">{children}</td>,
                                        }}
                                    >
                                        {editorContent}
                                    </ReactMarkdown>
                                </div>
                            ) : (
                                <div className="pb-editor-empty">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="pb-empty-icon"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="12" y1="6" x2="16" y2="6"/><line x1="12" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="16" y2="14"/></svg>
                                    <h3>Aucun playbook en cours</h3>
                                    <p>Sélectionnez un template ou utilisez l'assistant IA pour générer votre playbook</p>
                                    <button className="pb-action-btn" onClick={() => setActiveTab("templates")}>
                                        Parcourir les templates
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ── Flow tab (ReactFlow) ──────────────────── */}
                {activeTab === "flow" && (
                    <div className="pb-page pb-flow-page">
                        <div className="pb-page-header">
                            <div>
                                <h1 className="pb-page-title">Schéma du Blueprint</h1>
                                <p className="pb-page-subtitle">Visualisation des étapes sous forme de diagramme de flux</p>
                            </div>
                            <div className="pb-header-actions">
                                <button className="pb-btn-secondary" onClick={() => setActiveTab("editor")}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                                    Retour éditeur
                                </button>
                            </div>
                        </div>
                        <div className="pb-flow-container">
                            {nodes.length === 0 ? (
                                <div className="pb-editor-empty">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="pb-empty-icon"><circle cx="12" cy="5" r="3"/><line x1="12" y1="8" x2="12" y2="16"/><circle cx="12" cy="19" r="3"/></svg>
                                    <h3>Aucun schéma</h3>
                                    <p>Générez d'abord un playbook pour voir son schéma de flux</p>
                                </div>
                            ) : (
                                <ReactFlow
                                    nodes={nodes}
                                    edges={edges}
                                    onNodesChange={onNodesChange}
                                    onEdgesChange={onEdgesChange}
                                    onConnect={onConnect}
                                    nodeTypes={nodeTypes}
                                    defaultEdgeOptions={defaultEdgeOptions}
                                    fitView
                                    fitViewOptions={{ padding: 0.3 }}
                                    className="pb-reactflow"
                                >
                                    <Controls className="pb-controls" />
                                    <MiniMap
                                        className="pb-minimap"
                                        nodeColor={() => "var(--brand-primary, #C43A92)"}
                                        maskColor="rgba(124, 58, 237, 0.05)"
                                    />
                                    <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#E5E7EB" />
                                </ReactFlow>
                            )}
                        </div>
                    </div>
                )}

                {/* ── Library tab ───────────────────────────── */}
                {activeTab === "library" && (
                    <div className="pb-page">
                        <div className="pb-page-header">
                            <div>
                                <h1 className="pb-page-title">Bibliothèque</h1>
                                <p className="pb-page-subtitle">Vos playbooks sauvegardés</p>
                            </div>
                        </div>

                        {savedPlaybooks.length === 0 ? (
                            <div className="pb-editor-empty">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="pb-empty-icon"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                <h3>Bibliothèque vide</h3>
                                <p>Vos playbooks sauvegardés apparaîtront ici</p>
                                <button className="pb-action-btn" onClick={() => setActiveTab("templates")}>
                                    Créer un playbook
                                </button>
                            </div>
                        ) : (
                            <div className="pb-library-grid">
                                {savedPlaybooks.map(pb => (
                                    <div key={pb.id} className="pb-library-card">
                                        <div className="pb-library-card-header">
                                            <span className="pb-library-category" style={{ color: CATEGORY_COLORS[pb.category] || "var(--brand-primary, #C43A92)" }}>{pb.category}</span>
                                            <span className="pb-library-date">{new Date(pb.created_at).toLocaleDateString("fr-FR")}</span>
                                        </div>
                                        <h3 className="pb-library-title">{pb.title}</h3>
                                        <div className="pb-library-actions">
                                            <button className="pb-btn-secondary" onClick={() => loadPlaybook(pb.id)}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                                Ouvrir
                                            </button>
                                            <button className="pb-btn-danger" onClick={() => deletePlaybook(pb.id)}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pb-icon-sm"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function PlaybookAgent() {
    return (
        <ReactFlowProvider>
            <PlaybookAgentInner />
        </ReactFlowProvider>
    );
}
