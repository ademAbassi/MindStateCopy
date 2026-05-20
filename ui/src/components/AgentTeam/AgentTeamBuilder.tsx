import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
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
    ConnectionMode,
    type DefaultEdgeOptions,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Plus, Save, Trash2, Bot, Network, GripVertical, Search, ArrowLeft, LayoutGrid, RotateCcw, Sparkles, Loader2, Share2, X, Check, Copy, AlertTriangle, History, ChevronRight, PlayCircle, FileText, ShieldCheck, Radio, PanelRightClose, PanelRightOpen } from "lucide-react";
import toast from "react-hot-toast";

import AgentNode, { type AgentNodeData } from "./AgentNode";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { getAgentShareTargets, getAgentsByUser, type AgentShareTarget } from "../../api/agents";
import {
    getTeamsByUser,
    getTeam,
    createTeam,
    updateTeam,
    deleteTeam,
    getTeamShares,
    replaceTeamShares,
    saveTeamLayout,
    suggestTeam,
    listTeamRuns,
    type TeamSuggestion,
    type TeamRunSummary,
} from "../../api/agentTeams";
import type { AgentConfig, AgentTeam, AgentTeamFull } from "../../types";
import "./AgentTeamBuilder.css";

const nodeTypes: NodeTypes = { agentNode: AgentNode as any };

const defaultEdgeOptions: DefaultEdgeOptions = {
    type: "smoothstep",
    animated: false,
    style: { stroke: "rgba(196, 58, 146, 0.72)", strokeWidth: 2 },
    markerEnd: { type: MarkerType.ArrowClosed, color: "rgba(196, 58, 146, 0.72)", width: 16, height: 16 },
};

type MissionAgent = {
    id: string;
    name: string;
    role: string;
    output: string;
};

const getLanguageName = (): string => {
    const stored = localStorage.getItem("selectedLanguage");
    return stored || "Français";
};

const translations: Record<string, Record<string, any>> = {
    Français: {
        title: "Équipes d'agents",
        subtitle: "Créez des équipes d'agents qui collaborent ensemble",
        newTeam: "Nouvelle équipe",
        save: "Sauvegarder",
        delete: "Supprimer",
        agents: "Agents disponibles",
        searchAgents: "Rechercher un agent...",
        teamName: "Nom de l'équipe",
        teamDesc: "Description",
        noTeams: "Aucune équipe créée",
        noAgents: "Aucun agent personnalisé trouvé",
        dragHint: "Glissez un agent sur le canvas",
        selectTeam: "Sélectionnez ou créez une équipe",
        saved: "Équipe sauvegardée !",
        deleted: "Équipe supprimée",
        created: "Équipe créée !",
        createTeamName: "Nom de la nouvelle équipe",
        cancel: "Annuler",
        create: "Créer",
        autoLayout: "Mise en page auto",
        addAgent: "Ajouter un agent",
        revert: "Rétablir",
        emptyCanvasTitle: "Construisez votre workflow",
        emptyCanvasSubtitle: "Ajoutez vos agents, reliez-les dans l'ordre d'exécution, puis sauvegardez l'équipe.",
        emptyCanvasStepOne: "Ajoutez un agent",
        emptyCanvasStepTwo: "Reliez les rôles",
        emptyCanvasStepThree: "Lancez depuis le chat",
        valInvalidConnection: "Connexion invalide détectée",
        valNoConnections: "Aucune connexion entre les agents",
        valIsolated: (n: number) => `${n} agent${n > 1 ? "s" : ""} isolé${n > 1 ? "s" : ""}`,
        valNoEntry: "Aucun agent d'entrée détecté",
        valNoFinal: "Aucun agent final détecté",
        valMultipleFinal: (n: number) => `${n} agents finaux possibles`,
        valCycle: "Cycle détecté dans le workflow",
        valMissingRoles: (n: number) => `${n} rôle${n > 1 ? "s" : ""} à préciser`,
        errorSave: "Erreur lors de la sauvegarde",
        errorDelete: "Erreur lors de la suppression",
        errorCreatePrefix: "Erreur lors de la création : ",
        revertSuccess: "Modifications annulées",
        revertError: "Impossible d'annuler",
        duplicated: "Équipe dupliquée",
        duplicateError: "Impossible de dupliquer l'équipe",
        suggestNoAgents: "Aucun agent personnalisé disponible — créez d'abord des agents.",
        suggestLoading: "L'IA assemble votre équipe…",
        suggestNoMatch: "L'IA n'a trouvé aucun agent adapté.",
        aiGenerated: "Équipe générée par l'IA",
        suggestErrorPrefix: "Échec de la suggestion : ",
        unknownError: "Inconnu",
        saveConfirmTitle: "Sauvegarder malgré les avertissements ?",
        saveConfirmSubtitle: "Votre workflow présente les problèmes suivants. Vous pouvez sauvegarder quand même.",
        saveAnyway: "Sauvegarder quand même",
        copySuffix: " - copie",
        loadingTeam: "Chargement…",
    },
    English: {
        title: "Agent Teams",
        subtitle: "Create teams of agents that collaborate together",
        newTeam: "New Team",
        save: "Save",
        delete: "Delete",
        agents: "Available Agents",
        searchAgents: "Search agents...",
        teamName: "Team name",
        teamDesc: "Description",
        noTeams: "No teams created",
        noAgents: "No custom agents found",
        dragHint: "Drag an agent onto the canvas",
        selectTeam: "Select or create a team",
        saved: "Team saved!",
        deleted: "Team deleted",
        created: "Team created!",
        createTeamName: "New team name",
        cancel: "Cancel",
        create: "Create",
        autoLayout: "Auto Layout",
        addAgent: "Add Agent",
        revert: "Revert",
        emptyCanvasTitle: "Build your workflow",
        emptyCanvasSubtitle: "Add agents, connect them in execution order, then save the team.",
        emptyCanvasStepOne: "Add an agent",
        emptyCanvasStepTwo: "Connect roles",
        emptyCanvasStepThree: "Run from chat",
        valInvalidConnection: "Invalid connection detected",
        valNoConnections: "No connections between agents",
        valIsolated: (n: number) => `${n} isolated agent${n > 1 ? "s" : ""}`,
        valNoEntry: "No entry agent detected",
        valNoFinal: "No final agent detected",
        valMultipleFinal: (n: number) => `${n} possible final agents`,
        valCycle: "Cycle detected in workflow",
        valMissingRoles: (n: number) => `${n} role${n > 1 ? "s" : ""} to specify`,
        errorSave: "Error saving team",
        errorDelete: "Error deleting team",
        errorCreatePrefix: "Error creating team: ",
        revertSuccess: "Reverted to last saved state",
        revertError: "Could not revert",
        duplicated: "Team duplicated",
        duplicateError: "Could not duplicate team",
        suggestNoAgents: "No custom agent available — create agents first.",
        suggestLoading: "AI is assembling your team…",
        suggestNoMatch: "AI found no suitable agent.",
        aiGenerated: "Team generated by AI",
        suggestErrorPrefix: "Suggestion failed: ",
        unknownError: "Unknown",
        saveConfirmTitle: "Save despite warnings?",
        saveConfirmSubtitle: "Your workflow has the following issues. You can still save it.",
        saveAnyway: "Save anyway",
        copySuffix: " - copy",
        loadingTeam: "Loading…",
    },
    Español: {
        title: "Teams de Agentes",
        subtitle: "Crea equipos de agentes que colaboren juntos",
        newTeam: "Nuevo Team",
        save: "Guardar",
        delete: "Eliminar",
        agents: "Agentes disponibles",
        searchAgents: "Buscar un agente...",
        teamName: "Nombre del team",
        teamDesc: "Descripción",
        noTeams: "Ningún team creado",
        noAgents: "Ningún agente custom encontrado",
        dragHint: "Arrastra un agente al canvas",
        selectTeam: "Selecciona o crea un team",
        saved: "Team guardado!",
        deleted: "Team eliminado",
        created: "Team creado!",
        createTeamName: "Nombre del nuevo team",
        cancel: "Cancelar",
        create: "Crear",
        autoLayout: "Diseño auto",
        addAgent: "Añadir agente",
        revert: "Revertir",
        emptyCanvasTitle: "Construye tu workflow",
        emptyCanvasSubtitle: "Añade agentes, conéctalos en orden de ejecución y guarda el team.",
        emptyCanvasStepOne: "Añadir agente",
        emptyCanvasStepTwo: "Conectar roles",
        emptyCanvasStepThree: "Ejecutar desde el chat",
        valInvalidConnection: "Conexión inválida detectada",
        valNoConnections: "Sin conexiones entre los agentes",
        valIsolated: (n: number) => `${n} agente${n > 1 ? "s" : ""} aislado${n > 1 ? "s" : ""}`,
        valNoEntry: "Ningún agente de entrada detectado",
        valNoFinal: "Ningún agente final detectado",
        valMultipleFinal: (n: number) => `${n} agentes finales posibles`,
        valCycle: "Ciclo detectado en el workflow",
        valMissingRoles: (n: number) => `${n} rol${n > 1 ? "es" : ""} por definir`,
        errorSave: "Error al guardar el team",
        errorDelete: "Error al eliminar el team",
        errorCreatePrefix: "Error al crear el team: ",
        revertSuccess: "Cambios revertidos",
        revertError: "No se pudo revertir",
        duplicated: "Team duplicado",
        duplicateError: "No se pudo duplicar el team",
        suggestNoAgents: "Ningún agente custom disponible — crea agentes primero.",
        suggestLoading: "La IA está ensamblando tu team…",
        suggestNoMatch: "La IA no encontró ningún agente adecuado.",
        aiGenerated: "Team generado por la IA",
        suggestErrorPrefix: "Sugerencia fallida: ",
        unknownError: "Desconocido",
        saveConfirmTitle: "¿Guardar a pesar de las advertencias?",
        saveConfirmSubtitle: "Tu workflow tiene los siguientes problemas. Puedes guardarlo de todos modos.",
        saveAnyway: "Guardar igualmente",
        copySuffix: " - copia",
        loadingTeam: "Cargando…",
    },
    Deutsch: {
        title: "Agenten-Teams",
        subtitle: "Erstellen Sie Teams von Agenten, die zusammenarbeiten",
        newTeam: "Neues Team",
        save: "Speichern",
        delete: "Löschen",
        agents: "Verfügbare Agenten",
        searchAgents: "Agent suchen...",
        teamName: "Teamname",
        teamDesc: "Beschreibung",
        noTeams: "Keine Teams erstellt",
        noAgents: "Keine benutzerdefinierten Agenten gefunden",
        dragHint: "Ziehen Sie einen Agenten auf die Leinwand",
        selectTeam: "Wählen oder erstellen Sie ein Team",
        saved: "Team gespeichert!",
        deleted: "Team gelöscht",
        created: "Team erstellt!",
        createTeamName: "Neuer Teamname",
        cancel: "Abbrechen",
        create: "Erstellen",
        autoLayout: "Auto-Layout",
        addAgent: "Agent hinzufügen",
        revert: "Rückgängig",
        emptyCanvasTitle: "Workflow erstellen",
        emptyCanvasSubtitle: "Fügen Sie Agenten hinzu, verbinden Sie sie in Ausführungsreihenfolge und speichern Sie das Team.",
        emptyCanvasStepOne: "Agent hinzufügen",
        emptyCanvasStepTwo: "Rollen verbinden",
        emptyCanvasStepThree: "Im Chat starten",
        valInvalidConnection: "Ungültige Verbindung erkannt",
        valNoConnections: "Keine Verbindungen zwischen den Agenten",
        valIsolated: (n: number) => `${n} isolierte${n === 1 ? "r" : ""} Agent${n > 1 ? "en" : ""}`,
        valNoEntry: "Kein Eingangs-Agent erkannt",
        valNoFinal: "Kein End-Agent erkannt",
        valMultipleFinal: (n: number) => `${n} mögliche End-Agenten`,
        valCycle: "Zyklus im Workflow erkannt",
        valMissingRoles: (n: number) => `${n} Rolle${n > 1 ? "n" : ""} zu definieren`,
        errorSave: "Fehler beim Speichern des Teams",
        errorDelete: "Fehler beim Löschen des Teams",
        errorCreatePrefix: "Fehler beim Erstellen des Teams: ",
        revertSuccess: "Auf zuletzt gespeicherten Stand zurückgesetzt",
        revertError: "Zurücksetzen nicht möglich",
        duplicated: "Team dupliziert",
        duplicateError: "Team konnte nicht dupliziert werden",
        suggestNoAgents: "Keine benutzerdefinierten Agenten verfügbar — erstellen Sie zuerst Agenten.",
        suggestLoading: "Die KI stellt Ihr Team zusammen…",
        suggestNoMatch: "Die KI hat keinen passenden Agenten gefunden.",
        aiGenerated: "Team von der KI generiert",
        suggestErrorPrefix: "Vorschlag fehlgeschlagen: ",
        unknownError: "Unbekannt",
        saveConfirmTitle: "Trotz Warnungen speichern?",
        saveConfirmSubtitle: "Ihr Workflow weist folgende Probleme auf. Sie können trotzdem speichern.",
        saveAnyway: "Trotzdem speichern",
        copySuffix: " - Kopie",
        loadingTeam: "Laden…",
    },
};

/* ── Inner component that uses useReactFlow (must be inside ReactFlowProvider) ── */
const AgentTeamBuilderInner: React.FC = () => {
    const { userId, roles } = useKeycloakUser();
    const lang = getLanguageName();
    const t = translations[lang] || translations.Français;
    const shareText = {
        title: lang === "English" ? "Share team" : "Partager l'équipe",
        subtitle: lang === "English"
            ? "Selected users will receive this team and access to all its agents."
            : "Les utilisateurs sélectionnés recevront cette équipe et l'accès à tous ses agents.",
        button: lang === "English" ? "Share" : "Partager",
        readOnly: lang === "English" ? "Shared team" : "Équipe partagée",
        sharedBy: lang === "English" ? "Shared by" : "Partagée par",
        search: lang === "English" ? "Search users..." : "Rechercher des utilisateurs...",
        noUsers: lang === "English" ? "No users found." : "Aucun utilisateur trouvé.",
        save: lang === "English" ? "Save sharing" : "Enregistrer le partage",
        saving: lang === "English" ? "Saving..." : "Enregistrement...",
        saved: lang === "English" ? "Team sharing updated." : "Partage de l'équipe mis à jour.",
        error: lang === "English" ? "Unable to update team sharing." : "Impossible de mettre à jour le partage.",
        cancel: lang === "English" ? "Cancel" : "Annuler",
    };
    const { screenToFlowPosition, fitView } = useReactFlow();
    const isTeamShareAdmin = roles.includes("super_admin") || roles.includes("admin");

    // State
    const [teams, setTeams] = useState<AgentTeam[]>([]);
    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
    const [selectedTeam, setSelectedTeam] = useState<AgentTeamFull | null>(null);
    const [customAgents, setCustomAgents] = useState<AgentConfig[]>([]);
    const [agentSearch, setAgentSearch] = useState("");
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newTeamName, setNewTeamName] = useState("");
    const [newTeamDesc, setNewTeamDesc] = useState("");
    const [createMode, setCreateMode] = useState<"manual" | "ai">("manual");
    const [aiInstructions, setAiInstructions] = useState("");
    const [isSuggesting, setIsSuggesting] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [agentsPanelCollapsed, setAgentsPanelCollapsed] = useState(true);
    const [tooltip, setTooltip] = useState<{text: string; top: number; left: number} | null>(null);
    const [agentMenuAnchor, setAgentMenuAnchor] = useState<"toolbar" | "canvas" | null>(null);
    const [agentSelectionSearch, setAgentSelectionSearch] = useState("");
    const [shareTeam, setShareTeam] = useState<AgentTeam | null>(null);
    const [shareTargets, setShareTargets] = useState<AgentShareTarget[]>([]);
    const [selectedShareTargetIds, setSelectedShareTargetIds] = useState<Set<string>>(new Set());
    const [shareSearch, setShareSearch] = useState("");
    const [isShareLoading, setIsShareLoading] = useState(false);
    const [isShareSaving, setIsShareSaving] = useState(false);
    const [teamRuns, setTeamRuns] = useState<TeamRunSummary[]>([]);
    const [runsLoading, setRunsLoading] = useState(false);
    const [isDuplicating, setIsDuplicating] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [isDeletingTeam, setIsDeletingTeam] = useState(false);
    const [isLoadingTeam, setIsLoadingTeam] = useState(false);
    const [showSaveConfirm, setShowSaveConfirm] = useState(false);
    const [isSavingTeam, setIsSavingTeam] = useState(false);
    const [missionPrompt, setMissionPrompt] = useState("Préparer une synthèse exécutable sur l'opportunité, les risques et le plan d'action.");
    const [missionProgress, setMissionProgress] = useState(0);
    const [missionRunning, setMissionRunning] = useState(false);
    const [missionPanelCollapsed, setMissionPanelCollapsed] = useState(false);
    const agentSelectionRef = useRef<HTMLDivElement>(null);
    const canvasMenuRef = useRef<HTMLDivElement>(null);

    // Close agent selection when clicking outside either anchor
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target instanceof window.Node ? event.target : null;
            const inToolbar = agentSelectionRef.current?.contains(target) ?? false;
            const inCanvas = canvasMenuRef.current?.contains(target) ?? false;
            if (!inToolbar && !inCanvas) {
                setAgentMenuAnchor(null);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // React Flow state
    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const reactFlowWrapper = useRef<HTMLDivElement>(null);

    const getCanvasColumnX = useCallback(() => {
        const width = reactFlowWrapper.current?.clientWidth || window.innerWidth;
        if (width < 760) return 260;
        if (width < 1180) return 420;
        return missionPanelCollapsed ? 620 : 500;
    }, [missionPanelCollapsed]);

    const fitCanvasToScreen = useCallback((duration = 520) => {
        if (!nodes.length) return;
        window.requestAnimationFrame(() => {
            fitView({
                padding: window.innerWidth < 1100 ? 0.34 : 0.28,
                minZoom: 0.34,
                maxZoom: window.innerWidth < 900 ? 0.82 : 1,
                duration,
            });
        });
    }, [fitView, nodes.length]);

    useEffect(() => {
        fitCanvasToScreen(620);
    }, [selectedTeamId, nodes.length, missionPanelCollapsed, agentsPanelCollapsed, sidebarCollapsed, fitCanvasToScreen]);

    useEffect(() => {
        const handleResize = () => fitCanvasToScreen(260);
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [fitCanvasToScreen]);

    const missionAgents = useMemo<MissionAgent[]>(() => {
        if (nodes.length > 0) {
            return [...nodes]
                .sort((a, b) => (a.position.y - b.position.y) || (a.position.x - b.position.x))
                .map((node, index) => {
                    const data = node.data as AgentNodeData;
                    const role = data.role?.trim() || [
                        "Cadrage de la demande",
                        "Recherche et collecte",
                        "Analyse critique",
                        "Synthèse livrable",
                    ][index % 4];
                    const shortPrompt = missionPrompt.trim() || "la mission";
                    return {
                        id: node.id,
                        name: data.label || `Agent ${index + 1}`,
                        role,
                        output: `${role} terminé pour "${shortPrompt.slice(0, 54)}${shortPrompt.length > 54 ? "..." : ""}".`,
                    };
                });
        }

        return [
            {
                id: "demo-research",
                name: "Agent Recherche",
                role: "Collecte sources et contexte",
                output: "Sources, faits et angles de lecture consolidés.",
            },
            {
                id: "demo-analysis",
                name: "Agent Analyse",
                role: "Évalue opportunités, risques et arbitrages",
                output: "Risques priorisés, hypothèses et scénarios comparés.",
            },
            {
                id: "demo-draft",
                name: "Agent Rédaction",
                role: "Produit la note de synthèse",
                output: "Plan, résumé exécutif et recommandations rédigés.",
            },
            {
                id: "demo-review",
                name: "Agent Vérification",
                role: "Contrôle cohérence, ton et décision finale",
                output: "Contrôle qualité terminé, livrable prêt à partager.",
            },
        ];
    }, [nodes]);

    const missionIsComplete = missionProgress > missionAgents.length;
    const completedMissionSteps = missionIsComplete
        ? missionAgents.length
        : Math.max(0, Math.min(missionProgress - 1, missionAgents.length));
    const missionProgressPercent = missionAgents.length
        ? Math.round((completedMissionSteps / missionAgents.length) * 100)
        : 0;
    const activeMissionAgent = missionProgress > 0 && missionProgress <= missionAgents.length
        ? missionAgents[missionProgress - 1]
        : null;

    const missionDisplayNodes = useMemo(
        () =>
            nodes.map((node) => {
                const missionIndex = missionAgents.findIndex((agent) => agent.id === node.id);
                if (missionIndex < 0 || missionProgress === 0) return node;
                const step = missionIndex + 1;
                const missionClass =
                    missionProgress === step
                        ? "team-node-running"
                        : missionProgress > step
                            ? "team-node-done"
                            : "";
                return {
                    ...node,
                    className: [node.className, missionClass].filter(Boolean).join(" "),
                };
            }),
        [nodes, missionAgents, missionProgress]
    );

    useEffect(() => {
        if (!missionRunning) return;
        const timer = window.setInterval(() => {
            setMissionProgress((progress) => {
                if (progress >= missionAgents.length + 1) {
                    window.clearInterval(timer);
                    setMissionRunning(false);
                    return progress;
                }
                return progress + 1;
            });
        }, 950);
        return () => window.clearInterval(timer);
    }, [missionRunning, missionAgents.length]);

    const startMissionPreview = () => {
        if (!missionPrompt.trim()) return;
        setMissionPanelCollapsed(false);
        setMissionProgress(1);
        setMissionRunning(true);
    };

    const copyMissionDeliverable = async () => {
        const content = [
            `Mission: ${missionPrompt.trim()}`,
            "",
            "Sorties agents:",
            ...missionAgents.map((agent, index) => `${index + 1}. ${agent.name} - ${agent.role}: ${agent.output}`),
            "",
            "Livrable final:",
            "1. Décision recommandée: poursuivre avec validation des hypothèses critiques.",
            "2. Risques à suivre: données incomplètes, dépendances opérationnelles, délai de décision.",
            "3. Prochaines actions: valider les sources, assigner un owner, préparer une note partageable.",
        ].join("\n");
        try {
            await navigator.clipboard.writeText(content);
            toast.success("Livrable copié");
        } catch {
            toast.error("Impossible de copier le livrable");
        }
    };

    // Load teams
    useEffect(() => {
        if (!userId) return;
        getTeamsByUser(userId).then((data) => {
            setTeams(data.teams || data || []);
        }).catch(() => {});
    }, [userId]);

    // Load custom agents (only user-created, no static)
    useEffect(() => {
        if (!userId) return;
        getAgentsByUser(userId).then((raw: any) => {
            const agents = Array.isArray(raw?.agents) ? raw.agents : Array.isArray(raw) ? raw : [];
            setCustomAgents(agents.filter((a: AgentConfig) => !a.agentKey));
        }).catch(() => {});
    }, [userId]);

    const selectedTeamSummary = useMemo(
        () => teams.find((team) => team.id === selectedTeamId) || null,
        [teams, selectedTeamId]
    );
    const selectedTeamIsShared = Boolean(selectedTeamSummary?.isShared || selectedTeamSummary?.is_shared);
    const canEditSelectedTeam = Boolean(selectedTeamId && !selectedTeamIsShared && (selectedTeamSummary?.canEdit ?? selectedTeamSummary?.can_edit ?? true));
    const canShareSelectedTeam = Boolean(selectedTeamId && isTeamShareAdmin && !selectedTeamIsShared);

    const workflowValidation = useMemo(() => {
        const warnings: string[] = [];
        if (!selectedTeamId) return warnings;
        if (nodes.length === 0) {
            return warnings;
        }
        const nodeIds = new Set(nodes.map(node => node.id));
        const incoming = new Map<string, number>();
        const outgoing = new Map<string, number>();
        nodes.forEach(node => {
            incoming.set(node.id, 0);
            outgoing.set(node.id, 0);
        });
        edges.forEach(edge => {
            if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
                warnings.push(t.valInvalidConnection);
                return;
            }
            outgoing.set(edge.source, (outgoing.get(edge.source) || 0) + 1);
            incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1);
        });
        if (nodes.length > 1 && edges.length === 0) warnings.push(t.valNoConnections);
        const isolated = nodes.filter(node => (incoming.get(node.id) || 0) === 0 && (outgoing.get(node.id) || 0) === 0);
        if (nodes.length > 1 && isolated.length > 0) warnings.push(t.valIsolated(isolated.length));
        const entryNodes = nodes.filter(node => (incoming.get(node.id) || 0) === 0);
        const finalNodes = nodes.filter(node => (outgoing.get(node.id) || 0) === 0);
        if (nodes.length > 1 && entryNodes.length === 0) warnings.push(t.valNoEntry);
        if (nodes.length > 1 && finalNodes.length === 0) warnings.push(t.valNoFinal);
        if (finalNodes.length > 1) warnings.push(t.valMultipleFinal(finalNodes.length));
        const visiting = new Set<string>();
        const visited = new Set<string>();
        const adjacency = new Map<string, string[]>();
        nodes.forEach(node => adjacency.set(node.id, []));
        edges.forEach(edge => {
            if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
                adjacency.get(edge.source)?.push(edge.target);
            }
        });
        const hasCycle = (nodeId: string): boolean => {
            if (visiting.has(nodeId)) return true;
            if (visited.has(nodeId)) return false;
            visiting.add(nodeId);
            for (const next of adjacency.get(nodeId) || []) {
                if (hasCycle(next)) return true;
            }
            visiting.delete(nodeId);
            visited.add(nodeId);
            return false;
        };
        if (nodes.some(node => hasCycle(node.id))) warnings.push(t.valCycle);
        const missingRoles = nodes.filter(node => !((node.data as AgentNodeData).role || "").trim());
        if (missingRoles.length > 0) warnings.push(t.valMissingRoles(missingRoles.length));
        return [...new Set(warnings)];
    }, [selectedTeamId, nodes, edges, t]);

    const refreshTeamRuns = useCallback(async () => {
        if (!selectedTeamId) {
            setTeamRuns([]);
            return;
        }
        setRunsLoading(true);
        try {
            const runs = await listTeamRuns(selectedTeamId, { limit: 5 });
            setTeamRuns(runs);
        } catch {
            setTeamRuns([]);
        } finally {
            setRunsLoading(false);
        }
    }, [selectedTeamId]);

    useEffect(() => {
        refreshTeamRuns();
    }, [refreshTeamRuns]);

    const filteredShareTargets = shareTargets.filter(target => {
        const query = shareSearch.trim().toLowerCase();
        if (!query) return true;
        const label = `${target.first_name || ""} ${target.last_name || ""} ${target.email || ""} ${target.role || ""}`.toLowerCase();
        return label.includes(query);
    });

    const openShareModal = async () => {
        if (!selectedTeamSummary || !canShareSelectedTeam) return;
        setShareTeam(selectedTeamSummary);
        setShareSearch("");
        setIsShareLoading(true);
        try {
            const [targets, shares] = await Promise.all([
                getAgentShareTargets(),
                getTeamShares(selectedTeamSummary.id),
            ]);
            setShareTargets(targets);
            setSelectedShareTargetIds(new Set(shares.map((share) => share.targetUserId)));
        } catch {
            toast.error(shareText.error);
            setShareTargets([]);
            setSelectedShareTargetIds(new Set());
        } finally {
            setIsShareLoading(false);
        }
    };

    const toggleShareTarget = (targetUserId: string) => {
        setSelectedShareTargetIds(prev => {
            const next = new Set(prev);
            if (next.has(targetUserId)) {
                next.delete(targetUserId);
            } else {
                next.add(targetUserId);
            }
            return next;
        });
    };

    const saveTeamShares = async () => {
        if (!shareTeam) return;
        setIsShareSaving(true);
        try {
            await replaceTeamShares(shareTeam.id, Array.from(selectedShareTargetIds));
            toast.success(shareText.saved);
            setShareTeam(null);
        } catch {
            toast.error(shareText.error);
        } finally {
            setIsShareSaving(false);
        }
    };

    // Delete node
    const handleDeleteNode = useCallback(
        (nodeId: string) => {
            setNodes((nds) => nds.filter((n) => n.id !== nodeId));
            setEdges((eds) =>
                eds.filter((e) => e.source !== nodeId && e.target !== nodeId)
            );
        },
        [setNodes, setEdges]
    );

    // Load selected team details
    useEffect(() => {
        if (!selectedTeamId) {
            setSelectedTeam(null);
            setNodes([]);
            setEdges([]);
            setIsLoadingTeam(false);
            return;
        }
        setIsLoadingTeam(true);
        getTeam(selectedTeamId).then((team: AgentTeamFull) => {
            const decoratedTeam = selectedTeamSummary ? { ...team, ...selectedTeamSummary } : team;
            const teamIsShared = Boolean(decoratedTeam.isShared || decoratedTeam.is_shared);
            setSelectedTeam(decoratedTeam);
            // Convert members to nodes
            const flowNodes: Node[] = (team.members || []).map((m, idx) => ({
                id: `member-${m.id}`,
                type: "agentNode",
                position: { x: m.position_x, y: m.position_y },
                data: {
                    agentId: m.agent_id,
                    label: m.agent_name || `Agent ${m.agent_id}`,
                    description: m.agent_description || "",
                    role: m.role || "",
                    isRoot: idx === 0,
                    onDelete: teamIsShared ? undefined : handleDeleteNode,
                } as AgentNodeData,
            }));
            // Convert connections to edges
            const flowEdges: Edge[] = (team.connections || []).map((c) => ({
                id: `edge-${c.id}`,
                source: `member-${c.from_member_id}`,
                target: `member-${c.to_member_id}`,
                sourceHandle: "source",
                targetHandle: "target",
                animated: false,
                markerEnd: { type: MarkerType.ArrowClosed, color: "rgba(196, 58, 146, 0.72)" },
                style: { stroke: "rgba(196, 58, 146, 0.72)", strokeWidth: 2 },
            }));
            setNodes(flowNodes);
            setEdges(flowEdges);
        }).catch(() => {}).finally(() => setIsLoadingTeam(false));
    }, [selectedTeamId, selectedTeamSummary, handleDeleteNode]);

    // Connect edges
    const onConnect = useCallback(
        (params: Connection) => {
            console.log("🔗 onConnect triggered:", params);
            setEdges((eds) => addEdge(params, eds));
        },
        [setEdges]
    );

    // Drag & drop agent onto canvas
    const onDragOver = useCallback((e: React.DragEvent) => {
        if (!canEditSelectedTeam) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
    }, [canEditSelectedTeam]);

    const onDrop = useCallback(
        (e: React.DragEvent) => {
            if (!canEditSelectedTeam) return;
            e.preventDefault();
            const agentData = e.dataTransfer.getData("application/agent");
            if (!agentData) return;

            const agent: AgentConfig = JSON.parse(agentData);

            // Use screenToFlowPosition to convert screen coords → flow coords (accounts for zoom/pan)
            const position = screenToFlowPosition({
                x: e.clientX,
                y: e.clientY,
            });

            const newNode: Node = {
                id: `new-${agent.id}-${Date.now()}`,
                type: "agentNode",
                position,
                data: {
                    agentId: Number(agent.id),
                    label: agent.name || `Agent ${agent.id}`,
                    description: agent.description || "",
                    role: "",
                    isRoot: nodes.length === 0,
                    onDelete: handleDeleteNode,
                } as AgentNodeData,
            };

            setNodes((nds) => [...nds, newNode]);
        },
        [canEditSelectedTeam, setNodes, handleDeleteNode, screenToFlowPosition, nodes.length]
    );

    // Auto Layout — arranges nodes top-down in a single column.
    // For more complex DAGs we'd use dagre; this clean vertical pass
    // matches the canvas pattern used for chained agent teams.
    const handleAutoLayout = useCallback(() => {
        if (!canEditSelectedTeam) return;
        if (!nodes.length) return;
        const colX = getCanvasColumnX();        // responsive horizontal anchor
        const startY = 80;       // top padding
        const stepY = 220;       // vertical gap between cards
        const updated = nodes.map((n, i) => ({
            ...n,
            position: { x: colX, y: startY + i * stepY },
        }));
        setNodes(updated);
    }, [canEditSelectedTeam, nodes, setNodes, getCanvasColumnX]);

    // Revert — reload the team from the backend, dropping unsaved changes.
    const handleRevert = useCallback(() => {
        if (!selectedTeamId || !canEditSelectedTeam) return;
        setIsLoadingTeam(true);
        // Re-trigger the same loader path the useEffect uses on team selection.
        getTeam(selectedTeamId).then((team: AgentTeamFull) => {
            const decoratedTeam = selectedTeamSummary ? { ...team, ...selectedTeamSummary } : team;
            setSelectedTeam(decoratedTeam);
            const flowNodes: Node[] = (team.members || []).map((m, idx) => ({
                id: `member-${m.id}`,
                type: "agentNode",
                position: { x: m.position_x, y: m.position_y },
                data: {
                    agentId: m.agent_id,
                    label: m.agent_name || `Agent ${m.agent_id}`,
                    description: m.agent_description || "",
                    role: m.role || "",
                    isRoot: idx === 0,
                    onDelete: handleDeleteNode,
                } as AgentNodeData,
            }));
            const flowEdges: Edge[] = (team.connections || []).map((c) => ({
                id: `edge-${c.id}`,
                source: `member-${c.from_member_id}`,
                target: `member-${c.to_member_id}`,
                sourceHandle: "source",
                targetHandle: "target",
                animated: false,
                markerEnd: { type: MarkerType.ArrowClosed, color: "rgba(196, 58, 146, 0.72)" },
                style: { stroke: "rgba(196, 58, 146, 0.72)", strokeWidth: 2 },
            }));
            setNodes(flowNodes);
            setEdges(flowEdges);
            toast.success(t.revertSuccess);
        }).catch(() => toast.error(t.revertError)).finally(() => setIsLoadingTeam(false));
    }, [selectedTeamId, selectedTeamSummary, canEditSelectedTeam, handleDeleteNode, setNodes, setEdges]);

    // Add Agent — picks the first available custom agent and drops it
    // at the next vertical slot. For a richer UX users can still drag
    // from the right panel.
    const handleAddAgentInline = useCallback((agent: AgentConfig) => {
        if (!canEditSelectedTeam) return;
        const lastY = nodes.reduce((max, n) => Math.max(max, n.position.y), 0);
        const newNode: Node = {
            id: `new-${agent.id}-${Date.now()}`,
            type: "agentNode",
            position: { x: getCanvasColumnX(), y: lastY ? lastY + 220 : 80 },
            data: {
                agentId: Number(agent.id),
                label: agent.name || `Agent ${agent.id}`,
                description: agent.description || "",
                role: "",
                isRoot: nodes.length === 0,
                onDelete: handleDeleteNode,
            } as AgentNodeData,
        };
        setNodes((nds) => [...nds, newNode]);
        setAgentMenuAnchor(null);
        setAgentSelectionSearch("");
    }, [canEditSelectedTeam, nodes, setNodes, handleDeleteNode, getCanvasColumnX]);

    const filteredSelectionAgents = useMemo(() => {
        if (!agentSelectionSearch.trim()) return customAgents;
        const q = agentSelectionSearch.toLowerCase();
        return customAgents.filter(
            (a) =>
                a.name?.toLowerCase().includes(q) ||
                a.description?.toLowerCase().includes(q)
        );
    }, [customAgents, agentSelectionSearch]);

    // Save layout
    const buildCurrentLayoutPayload = useCallback(() => {
        const members = nodes.map((n, i) => ({
            agentId: (n.data as AgentNodeData).agentId,
            positionX: n.position.x,
            positionY: n.position.y,
            role: (n.data as AgentNodeData).role || null,
            executionOrder: i,
        }));

        const connections = edges.map((e) => {
            const fromNode = nodes.find((n) => n.id === e.source);
            const toNode = nodes.find((n) => n.id === e.target);
            return {
                fromAgentId: (fromNode?.data as AgentNodeData)?.agentId || 0,
                toAgentId: (toNode?.data as AgentNodeData)?.agentId || 0,
            };
        }).filter((c) => c.fromAgentId && c.toAgentId);

        return { members, connections };
    }, [nodes, edges]);

    const doSave = async () => {
        if (!selectedTeamId || !canEditSelectedTeam) return;
        setIsSavingTeam(true);
        try {
            await saveTeamLayout(selectedTeamId, buildCurrentLayoutPayload());
            toast.success(t.saved);
            setShowSaveConfirm(false);
        } catch {
            toast.error(t.errorSave);
        } finally {
            setIsSavingTeam(false);
        }
    };

    const handleSave = async () => {
        if (!selectedTeamId || !canEditSelectedTeam) return;
        if (workflowValidation.length > 0) {
            setShowSaveConfirm(true);
            return;
        }
        await doSave();
    };

    const handleDuplicateTeam = async () => {
        if (!selectedTeam || !userId || isDuplicating) return;
        setIsDuplicating(true);
        try {
            const team = await createTeam({
                name: `${selectedTeam.name || "Team"}${t.copySuffix}`,
                description: selectedTeam.description || undefined,
                userId,
                workspaceId: selectedTeam.workspace_id || selectedTeam.workspaceId,
            });
            await saveTeamLayout(team.id, buildCurrentLayoutPayload());
            setTeams((prev) => [{ ...team, member_count: nodes.length }, ...prev]);
            setSelectedTeamId(team.id);
            toast.success(t.duplicated);
        } catch (err: any) {
            toast.error(t.duplicateError);
        } finally {
            setIsDuplicating(false);
        }
    };

    // Create team
    const handleCreateTeam = async () => {
        if (!newTeamName.trim() || !userId) return;
        try {
            const team = await createTeam({
                name: newTeamName.trim(),
                description: newTeamDesc.trim() || undefined,
                userId,
            });
            setTeams((prev) => [team, ...prev]);
            setSelectedTeamId(team.id);
            setShowCreateModal(false);
            setNewTeamName("");
            setNewTeamDesc("");
            toast.success(t.created);
        } catch (err: any) {
            console.error("❌ Create team error:", err?.response?.data || err);
            toast.error(t.errorCreatePrefix + (err?.response?.data?.detail || err?.message || t.unknownError));
        }
    };

    // AI-suggest team: ask the LLM to assemble a team from user's available
    // agents based on free-form instructions, then create the team and
    // pre-populate the canvas with the suggested members + linear flow.
    const handleSuggestTeam = async () => {
        if (!aiInstructions.trim() || !userId) return;
        if (!customAgents.length) {
            toast.error(t.suggestNoAgents);
            return;
        }
        setIsSuggesting(true);
        const toastId = toast.loading(t.suggestLoading);
        try {
            const suggestion: TeamSuggestion = await suggestTeam({
                userId,
                instructions: aiInstructions.trim(),
            });
            if (!suggestion.members?.length) {
                toast.error(t.suggestNoMatch, { id: toastId });
                setIsSuggesting(false);
                return;
            }

            // 1) Create the team with suggested name/description
            const team = await createTeam({
                name: suggestion.name,
                description: suggestion.description || undefined,
                userId,
            });

            // 2) Build nodes + linear connections from suggestion
            const sorted = [...suggestion.members].sort(
                (a, b) => a.execution_order - b.execution_order
            );
            const aiNodes: Node[] = sorted.map((m, idx) => ({
                id: `agent-${m.agent_id}`,
                type: "agentNode",
                position: { x: 120 + idx * 260, y: 200 },
                data: {
                    agentId: m.agent_id,
                    label: m.agent_name,
                    description: customAgents.find((a) => Number((a as any).id) === m.agent_id)?.description || "",
                    role: m.role,
                    isRoot: idx === 0,
                    onDelete: handleDeleteNode,
                } as AgentNodeData,
            }));
            const aiEdges: Edge[] = sorted.slice(0, -1).map((m, idx) => ({
                id: `e-${m.agent_id}-${sorted[idx + 1].agent_id}`,
                source: `agent-${m.agent_id}`,
                target: `agent-${sorted[idx + 1].agent_id}`,
                ...defaultEdgeOptions,
            }));

            // 3) Persist layout immediately so user sees the assembled team
            await saveTeamLayout(team.id, {
                members: sorted.map((m, idx) => ({
                    agent_id: m.agent_id,
                    position_x: 120 + idx * 260,
                    position_y: 200,
                    role: m.role,
                    execution_order: m.execution_order,
                })),
                connections: sorted.slice(0, -1).map((m, idx) => ({
                    from_agent_id: m.agent_id,
                    to_agent_id: sorted[idx + 1].agent_id,
                })),
            });

            setTeams((prev) => [team, ...prev]);
            setSelectedTeamId(team.id);
            setNodes(aiNodes as any);
            setEdges(aiEdges as any);

            setShowCreateModal(false);
            setAiInstructions("");
            setCreateMode("manual");
            toast.success(
                suggestion.rationale || t.aiGenerated,
                { id: toastId, duration: 5000 }
            );
        } catch (err: any) {
            console.error("❌ Suggest team error:", err?.response?.data || err);
            toast.error(
                t.suggestErrorPrefix +
                    (err?.response?.data?.detail || err?.message || t.unknownError),
                { id: toastId }
            );
        } finally {
            setIsSuggesting(false);
        }
    };

    // Delete team
    const openDeleteTeamModal = () => {
        if (!selectedTeamId || !canEditSelectedTeam) return;
        setShowDeleteModal(true);
    };

    const confirmDeleteTeam = async () => {
        if (!selectedTeamId || !canEditSelectedTeam || isDeletingTeam) return;
        setIsDeletingTeam(true);
        try {
            await deleteTeam(selectedTeamId);
            setTeams((prev) => prev.filter((team) => team.id !== selectedTeamId));
            setSelectedTeamId(null);
            setShowDeleteModal(false);
            toast.success(t.deleted);
        } catch {
            toast.error(t.errorDelete);
        } finally {
            setIsDeletingTeam(false);
        }
    };

    // Filtered agents
    const filteredAgents = useMemo(() => {
        if (!agentSearch.trim()) return customAgents;
        const q = agentSearch.toLowerCase();
        return customAgents.filter(
            (a) =>
                a.name?.toLowerCase().includes(q) ||
                a.description?.toLowerCase().includes(q)
        );
    }, [customAgents, agentSearch]);

    const formatRunDate = (value: string | null) => {
        if (!value) return "";
        return new Date(value).toLocaleString("fr-FR", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const formatRunDuration = (run: TeamRunSummary) => {
        if (run.duration_ms != null) return `${(run.duration_ms / 1000).toFixed(1)}s`;
        if (!run.startedAt || !run.finishedAt) return "";
        return `${((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000).toFixed(1)}s`;
    };

    // Tooltip handlers
    const handleTooltipEnter = (e: React.MouseEvent, text: string) => {
        if (!sidebarCollapsed) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setTooltip({ text, top: rect.top + rect.height / 2, left: rect.right + 12 });
    };

    const handleTooltipLeave = () => setTooltip(null);

    const renderAgentSelectionMenu = () => (
        <div className="agent-selection-menu">
            <div className="agent-selection-search">
                <Search size={14} />
                <input
                    type="text"
                    placeholder={t.searchAgents}
                    value={agentSelectionSearch}
                    onChange={(e) => setAgentSelectionSearch(e.target.value)}
                    autoFocus
                />
            </div>
            <div className="agent-selection-list">
                {filteredSelectionAgents.length === 0 ? (
                    <div className="agent-selection-empty">{t.noAgents}</div>
                ) : (
                    filteredSelectionAgents.map((agent) => (
                        <button
                            type="button"
                            key={String(agent.id)}
                            className="agent-selection-item"
                            onClick={() => handleAddAgentInline(agent)}
                            aria-label={`${t.addAgent}: ${agent.name || ""}`}
                        >
                            <div className="agent-selection-avatar">
                                {(agent.name || "A")[0].toUpperCase()}
                            </div>
                            <div className="agent-selection-info">
                                <div className="agent-selection-name">{agent.name}</div>
                                {agent.description && (
                                    <div className="agent-selection-desc">{agent.description}</div>
                                )}
                            </div>
                        </button>
                    ))
                )}
            </div>
        </div>
    );

    const renderMissionCockpit = () => (
        <section className={`team-mission-cockpit ${missionPanelCollapsed ? "is-collapsed" : ""}`} aria-label="Mission cockpit">
            <button
                type="button"
                className="team-mission-collapse"
                onClick={() => setMissionPanelCollapsed((value) => !value)}
                aria-label={missionPanelCollapsed ? "Ouvrir Mission Control" : "Réduire Mission Control"}
                title={missionPanelCollapsed ? "Ouvrir Mission Control" : "Réduire Mission Control"}
            >
                {missionPanelCollapsed ? <PanelRightOpen size={16} /> : <PanelRightClose size={16} />}
            </button>
            {missionPanelCollapsed ? (
                <button
                    type="button"
                    className="team-mission-rail"
                    onClick={() => setMissionPanelCollapsed(false)}
                    aria-label="Ouvrir Mission Control"
                >
                    <Radio size={16} />
                    <span>{missionRunning ? "Active" : missionIsComplete ? "Prêt" : "Mission"}</span>
                    <strong>{missionProgressPercent}%</strong>
                </button>
            ) : (
            <>
            <div className="team-mission-main">
                <div className="team-mission-kicker">
                    <Radio size={14} />
                    <span>Mission Control</span>
                </div>
                <div className="team-mission-heading">
                    <div>
                        <h2>Cockpit de mission</h2>
                        <p>{activeMissionAgent ? `${activeMissionAgent.name} travaille sur ${activeMissionAgent.role.toLowerCase()}.` : "Préparez une mission, lancez l'équipe, puis suivez le passage de relais."}</p>
                    </div>
                    <button
                        type="button"
                        className="team-mission-run"
                        onClick={startMissionPreview}
                        disabled={missionRunning || !missionPrompt.trim()}
                    >
                        {missionRunning ? <Loader2 size={16} className="team-spin" /> : <PlayCircle size={16} />}
                        <span>{missionRunning ? "Mission en cours" : missionIsComplete ? "Relancer" : "Lancer la mission"}</span>
                    </button>
                </div>
                <div className="team-mission-progress" aria-label={`Progression mission ${missionProgressPercent}%`}>
                    <div className="team-mission-progress-top">
                        <span>{missionIsComplete ? "Terminé" : missionRunning ? "En cours" : "Prêt"}</span>
                        <strong>{completedMissionSteps}/{missionAgents.length}</strong>
                    </div>
                    <div className="team-mission-progress-track">
                        <span style={{ width: `${missionProgressPercent}%` }} />
                    </div>
                </div>
                <div className="team-mission-composer">
                    <textarea
                        value={missionPrompt}
                        onChange={(e) => setMissionPrompt(e.target.value)}
                        placeholder="Décrivez la mission à confier à l'équipe..."
                        rows={2}
                    />
                    <div className="team-mission-meta">
                        <span>{missionAgents.length} agents mobilisés</span>
                        <span>{edges.length || Math.max(0, missionAgents.length - 1)} relais prévus</span>
                        <span>{missionIsComplete ? "Livrable prêt" : missionRunning ? "Orchestration active" : "Prêt au décollage"}</span>
                    </div>
                </div>
            </div>
            <div className="team-mission-board">
                {missionAgents.map((agent, index) => {
                    const stepNumber = index + 1;
                    const status = missionProgress > stepNumber ? "done" : missionProgress === stepNumber ? "running" : "queued";
                    const statusLabel = status === "done" ? "Validé" : status === "running" ? "En cours" : "En attente";
                    return (
                        <div key={agent.id} className={`team-mission-card ${status}`}>
                            <div className="team-mission-card-top">
                                <span className="team-mission-step">{stepNumber}</span>
                            </div>
                            <div className="team-mission-card-body">
                                <div className="team-mission-card-headline">
                                    <strong>{agent.name}</strong>
                                    <span className="team-mission-status">{statusLabel}</span>
                                </div>
                                <p>{agent.role}</p>
                                <small>{status === "queued" ? "Attend le relais précédent." : status === "running" ? "Analyse en cours, sortie en préparation..." : agent.output}</small>
                            </div>
                        </div>
                    );
                })}
            </div>
            <div className={`team-mission-deliverable ${missionIsComplete ? "ready" : ""}`}>
                <div className="team-mission-deliverable-icon">
                    {missionIsComplete ? <ShieldCheck size={18} /> : <FileText size={18} />}
                </div>
                <div>
                    <strong>{missionIsComplete ? "Livrable final prêt" : "Livrable en construction"}</strong>
                    <p>
                        {missionIsComplete
                            ? "Décision recommandée, risques prioritaires et prochaines actions consolidés pour partage."
                            : "Le cockpit agrège les sorties de chaque agent pour préparer une réponse finale exploitable."}
                    </p>
                    {missionIsComplete && (
                        <ul className="team-mission-deliverable-list">
                            <li>Décision proposée : poursuivre avec validation ciblée.</li>
                            <li>Risques : données, dépendances, délai de décision.</li>
                            <li>Action suivante : assigner un owner et partager la note.</li>
                        </ul>
                    )}
                    {missionIsComplete && (
                        <button type="button" className="team-mission-copy" onClick={copyMissionDeliverable}>
                            <Copy size={13} />
                            <span>Copier le livrable</span>
                        </button>
                    )}
                </div>
            </div>
            </>
            )}
        </section>
    );

    return (
        <div className="team-builder">
            {/* LEFT: Team list */}
            <div className={`team-builder-sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
                <div className="team-builder-sidebar-header">
                    <div className="team-builder-sidebar-title">
                        <Network size={20} />
                        {!sidebarCollapsed && (
                            <div className="team-panel-title-copy">
                                <span>{t.title}</span>
                                <small>{teams.length} équipe{teams.length > 1 ? "s" : ""}</small>
                            </div>
                        )}
                    </div>
                    <button
                        className={`team-builder-new-btn ${sidebarCollapsed ? "collapsed" : ""}`}
                        onClick={() => setShowCreateModal(true)}
                        onMouseEnter={(e) => handleTooltipEnter(e, t.newTeam)}
                        onMouseLeave={handleTooltipLeave}
                    >
                        <Plus size={16} />
                        {!sidebarCollapsed && <span>{t.newTeam}</span>}
                    </button>
                </div>

                <div className="team-builder-team-list">
                    {teams.length === 0 && !sidebarCollapsed && (
                        <div className="team-builder-empty">{t.noTeams}</div>
                    )}
                    {teams.map((team) => (
                        <div
                            key={team.id}
                            className={`team-builder-team-item ${selectedTeamId === team.id ? "active" : ""}`}
                            onClick={() => setSelectedTeamId(team.id)}
                            onMouseEnter={(e) => handleTooltipEnter(e, team.name)}
                            onMouseLeave={handleTooltipLeave}
                        >
                            <div className="team-item-icon">
                                <Network size={16} />
                            </div>
                            {!sidebarCollapsed && (
                                <div className="team-item-info">
                                    <div className="team-item-name">{team.name}</div>
                                    {team.member_count !== undefined && (
                                        <div className="team-item-count">
                                            {team.member_count} agent{team.member_count !== 1 ? "s" : ""}
                                            {(team.isShared || team.is_shared) && (
                                                <span className="team-shared-chip">{shareText.readOnly}</span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* Bouton collapse/expand de la sidebar */}
                <div className="sidebar-collapse-btn" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        style={{ transform: sidebarCollapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
                    >
                        <path d="M11 7L6 12L11 17" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M17 7L12 12L17 17" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                </div>
            </div>

            {/* CENTER: Canvas */}
            <div className="team-builder-canvas" ref={reactFlowWrapper}>
                {selectedTeamId ? (
                    <>
                        <div className="team-builder-toolbar">
                            <button
                                type="button"
                                className="team-toolbar-back"
                                onClick={() => setSelectedTeamId(null)}
                                title="Back"
                            >
                                <ArrowLeft size={18} strokeWidth={2} />
                            </button>
                            <input
                                className="team-builder-name-input"
                                value={selectedTeam?.name || ""}
                                disabled={!canEditSelectedTeam}
                                onChange={(e) =>
                                    setSelectedTeam((prev) =>
                                        prev ? { ...prev, name: e.target.value } : null
                                    )
                                }
                                onBlur={() => {
                                    if (selectedTeam && selectedTeamId) {
                                        updateTeam(selectedTeamId, { name: selectedTeam.name });
                                    }
                                }}
                                placeholder={t.teamName}
                            />
                            <div className="team-toolbar-summary" aria-label="Résumé workflow">
                                <span>{nodes.length} agent{nodes.length > 1 ? "s" : ""}</span>
                                <span>{edges.length} liaison{edges.length > 1 ? "s" : ""}</span>
                                <span className={workflowValidation.length ? "warn" : "ready"}>
                                    {workflowValidation.length ? `${workflowValidation.length} alerte${workflowValidation.length > 1 ? "s" : ""}` : "Prêt"}
                                </span>
                            </div>
                            <div className="team-builder-toolbar-actions">
                                {selectedTeamIsShared && (
                                    <div className="team-toolbar-shared-badge">
                                        <Share2 size={14} />
                                        <span>{shareText.readOnly}{selectedTeamSummary?.ownerName || selectedTeamSummary?.owner_name ? ` · ${shareText.sharedBy} ${selectedTeamSummary.ownerName || selectedTeamSummary.owner_name}` : ""}</span>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    className="team-toolbar-btn ghost"
                                    onClick={handleDuplicateTeam}
                                    disabled={isDuplicating}
                                    title="Dupliquer cette équipe"
                                >
                                    {isDuplicating ? <Loader2 size={15} className="team-spin" /> : <Copy size={15} strokeWidth={2} />}
                                    <span>Dupliquer</span>
                                </button>
                                {canShareSelectedTeam && (
                                    <button
                                        type="button"
                                        className="team-toolbar-btn ghost"
                                        onClick={openShareModal}
                                        title={shareText.button}
                                    >
                                        <Share2 size={15} strokeWidth={2} />
                                        <span>{shareText.button}</span>
                                    </button>
                                )}
                                {canEditSelectedTeam && (
                                    <>
                                    <button
                                        type="button"
                                        className="team-toolbar-btn ghost"
                                        onClick={handleAutoLayout}
                                        title={t.autoLayout}
                                    >
                                        <LayoutGrid size={15} strokeWidth={2} />
                                        <span>{t.autoLayout}</span>
                                    </button>
                                <div className="relative" ref={agentSelectionRef}>
                                    <button
                                        type="button"
                                        className="team-toolbar-btn ghost"
                                        onClick={() => setAgentMenuAnchor((prev) => (prev === "toolbar" ? null : "toolbar"))}
                                        title={t.addAgent}
                                    >
                                        <Plus size={15} strokeWidth={2} />
                                        <span>{t.addAgent}</span>
                                    </button>

                                    {agentMenuAnchor === "toolbar" && renderAgentSelectionMenu()}
                                </div>
                                    <button
                                        type="button"
                                        className="team-toolbar-btn ghost"
                                        onClick={handleRevert}
                                        title={t.revert}
                                    >
                                        <RotateCcw size={15} strokeWidth={2} />
                                        <span>{t.revert}</span>
                                    </button>
                                <button
                                    type="button"
                                    className="team-toolbar-btn save"
                                    onClick={handleSave}
                                >
                                    <Save size={15} strokeWidth={2} />
                                    <span>{t.save}</span>
                                </button>
                                <button
                                    type="button"
                                    className="team-toolbar-btn delete"
                                    onClick={openDeleteTeamModal}
                                    title="Delete team"
                                >
                                    <Trash2 size={15} strokeWidth={2} />
                                </button>
                                    </>
                                )}
                            </div>
                        </div>
                        {(nodes.length > 0 || runsLoading || teamRuns.length > 0) && (
                            <div className="team-builder-insights">
                                {nodes.length > 0 && (
                                    <div className={`team-workflow-health ${workflowValidation.length ? "has-warnings" : "is-clean"}`}>
                                        <div className="team-insight-title">
                                            {workflowValidation.length ? <AlertTriangle size={15} /> : <Check size={15} />}
                                            <span>{workflowValidation.length ? "À compléter" : "Workflow validé"}</span>
                                        </div>
                                        <div className="team-validation-list">
                                            {workflowValidation.length ? (
                                                workflowValidation.slice(0, 4).map((warning) => (
                                                    <span key={warning} className="team-validation-chip">{warning}</span>
                                                ))
                                            ) : (
                                                <span className="team-validation-chip clean">Prêt à exécuter</span>
                                            )}
                                            {workflowValidation.length > 4 && (
                                                <span className="team-validation-chip">+{workflowValidation.length - 4}</span>
                                            )}
                                        </div>
                                    </div>
                                )}
                                {(runsLoading || teamRuns.length > 0) && (
                                    <div className="team-run-history-strip">
                                        <button type="button" className="team-run-history-title" onClick={refreshTeamRuns} title="Rafraîchir les exécutions">
                                            {runsLoading ? <Loader2 size={15} className="team-spin" /> : <History size={15} />}
                                            <span>Dernières exécutions</span>
                                        </button>
                                        <div className="team-run-history-list">
                                            {runsLoading && teamRuns.length === 0 ? (
                                                <span className="team-run-empty">Chargement...</span>
                                            ) : teamRuns.slice(0, 3).map((run) => (
                                                <div key={run.id} className={`team-run-chip status-${run.status}`}>
                                                    <span className="team-run-status-dot" />
                                                    <span>{run.status}</span>
                                                    {formatRunDuration(run) && <small>{formatRunDuration(run)}</small>}
                                                    <small>{run.totalInputTokens + run.totalOutputTokens} tok</small>
                                                    {formatRunDate(run.startedAt) && <small>{formatRunDate(run.startedAt)}</small>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        <div className={`team-canvas-stage ${missionPanelCollapsed ? "mission-collapsed" : ""}`}>
                            <ReactFlow
                                nodes={missionDisplayNodes}
                                edges={edges}
                                onNodesChange={onNodesChange}
                                onEdgesChange={onEdgesChange}
                                onConnect={onConnect}
                                onDrop={onDrop}
                                onDragOver={onDragOver}
                                nodesDraggable={canEditSelectedTeam}
                                nodesConnectable={canEditSelectedTeam}
                                elementsSelectable={canEditSelectedTeam}
                                nodeTypes={nodeTypes}
                                defaultEdgeOptions={defaultEdgeOptions}
                                connectionMode={ConnectionMode.Loose}
                                connectionLineStyle={{ stroke: "var(--brand-primary, #C43A92)", strokeWidth: 2 }}
                                fitView
                                fitViewOptions={{ padding: 0.28, minZoom: 0.34, maxZoom: 1 }}
                                onInit={() => fitCanvasToScreen(480)}
                                deleteKeyCode={canEditSelectedTeam ? "Delete" : null}
                                className="team-flow"
                                proOptions={{ hideAttribution: true }}
                            >
                                <Controls />

                                <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#e5e7eb" />
                                {nodes.length === 0 && (
                                    <div className="team-empty-canvas">
                                    <div className="team-empty-visual" aria-hidden="true">
                                        <span className="team-empty-glow" />
                                        <div className="team-empty-node primary">
                                            <Bot size={18} />
                                        </div>
                                        <div className="team-empty-line" />
                                        <div className="team-empty-node placeholder">
                                            <Plus size={14} />
                                        </div>
                                        <div className="team-empty-line" />
                                        <div className="team-empty-node">
                                            <Network size={18} />
                                        </div>
                                    </div>
                                    <div className="team-empty-copy">
                                        <p className="team-empty-kicker">{selectedTeam?.name || selectedTeamSummary?.name}</p>
                                        <h2>{t.emptyCanvasTitle}</h2>
                                        <p>{t.emptyCanvasSubtitle}</p>
                                    </div>
                                    <div className="team-empty-steps" role="list">
                                        <div className="team-empty-step active" role="listitem">
                                            <span className="team-empty-step-num">1</span>
                                            <span>{t.emptyCanvasStepOne}</span>
                                        </div>
                                        <ChevronRight size={14} className="team-empty-step-sep" aria-hidden="true" />
                                        <div className="team-empty-step" role="listitem">
                                            <span className="team-empty-step-num">2</span>
                                            <span>{t.emptyCanvasStepTwo}</span>
                                        </div>
                                        <ChevronRight size={14} className="team-empty-step-sep" aria-hidden="true" />
                                        <div className="team-empty-step" role="listitem">
                                            <span className="team-empty-step-num">3</span>
                                            <span>{t.emptyCanvasStepThree}</span>
                                        </div>
                                    </div>
                                    {canEditSelectedTeam && (
                                        <div className="team-empty-action-wrap" ref={canvasMenuRef}>
                                            <button
                                                type="button"
                                                className="team-empty-action"
                                                onClick={() => setAgentMenuAnchor((prev) => (prev === "canvas" ? null : "canvas"))}
                                            >
                                                <Plus size={16} />
                                                <span>{t.addAgent}</span>
                                            </button>
                                            {agentMenuAnchor === "canvas" && renderAgentSelectionMenu()}
                                        </div>
                                    )}
                                    </div>
                                )}
                            </ReactFlow>
                            <aside className={`team-mission-dock ${missionPanelCollapsed ? "is-collapsed" : ""}`} aria-label="Mission Control">
                                {renderMissionCockpit()}
                            </aside>
                        </div>
                        {isLoadingTeam && (
                            <div className="team-canvas-loading" aria-live="polite">
                                <Loader2 size={28} className="team-spin" />
                                <span>{t.loadingTeam}</span>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="team-builder-placeholder">
                        <Network size={48} strokeWidth={1} />
                        <p>{t.selectTeam}</p>
                    </div>
                )}
            </div>

            {/* RIGHT: Agent panel */}
            <div className={`team-builder-agents ${agentsPanelCollapsed ? "collapsed" : ""}`}>
                <div className="team-builder-agents-header">
                    <Bot size={18} />
                    {!agentsPanelCollapsed && (
                        <div className="team-panel-title-copy">
                            <span>{t.agents}</span>
                            <small>{filteredAgents.length} agent{filteredAgents.length > 1 ? "s" : ""}</small>
                        </div>
                    )}
                </div>
                {!agentsPanelCollapsed && (
                    <>
                        <div className="team-builder-agents-search">
                            <Search size={14} />
                            <input
                                type="text"
                                placeholder={t.searchAgents}
                                value={agentSearch}
                                onChange={(e) => setAgentSearch(e.target.value)}
                            />
                        </div>
                        <div className="team-builder-agents-list">
                            {filteredAgents.length === 0 && (
                                <div className="team-builder-empty">{t.noAgents}</div>
                            )}
                            {filteredAgents.map((agent) => (
                                <div
                                    key={String(agent.id)}
                                    className="team-agent-card"
                                    draggable={canEditSelectedTeam}
                                    role={canEditSelectedTeam ? "button" : undefined}
                                    tabIndex={canEditSelectedTeam ? 0 : -1}
                                    aria-label={canEditSelectedTeam ? `${t.addAgent}: ${agent.name || ""}` : undefined}
                                    onDragStart={(e) => {
                                        if (!canEditSelectedTeam) return;
                                        e.dataTransfer.setData(
                                            "application/agent",
                                            JSON.stringify(agent)
                                        );
                                        e.dataTransfer.effectAllowed = "move";
                                    }}
                                    onClick={() => {
                                        if (!canEditSelectedTeam) return;
                                        handleAddAgentInline(agent);
                                    }}
                                    onKeyDown={(e) => {
                                        if (!canEditSelectedTeam) return;
                                        if (e.key === "Enter" || e.key === " ") {
                                            e.preventDefault();
                                            handleAddAgentInline(agent);
                                        }
                                    }}
                                >
                                    <GripVertical size={14} className="team-agent-grip" />
                                    <div className="team-agent-avatar">
                                        {(agent.name || "A")[0].toUpperCase()}
                                    </div>
                                    <div className="team-agent-info">
                                        <div className="team-agent-name">{agent.name}</div>
                                        {agent.description && (
                                            <div className="team-agent-desc">{agent.description}</div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {filteredAgents.length > 0 && (
                            <div className="team-builder-drag-hint">
                                {canEditSelectedTeam ? t.dragHint : shareText.readOnly}
                            </div>
                        )}
                    </>
                )}

                {/* Bouton collapse/expand de la barre des agents */}
                <div
                    className="agents-collapse-btn"
                    onClick={() => setAgentsPanelCollapsed(!agentsPanelCollapsed)}
                    title={agentsPanelCollapsed ? t.agents : ""}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        style={{ transform: agentsPanelCollapsed ? 'rotate(0deg)' : 'rotate(180deg)' }}
                    >
                        <path d="M11 7L6 12L11 17" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M17 7L12 12L17 17" stroke="var(--brand-primary, #C43A92)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                </div>
            </div>

            {/* Tooltip pour mode collapsed */}
            {tooltip && (
                <div style={{
                    position: 'fixed',
                    top: tooltip.top,
                    left: tooltip.left,
                    transform: 'translateY(-50%)',
                    background: '#fff',
                    color: 'var(--brand-primary, #C43A92)',
                    fontSize: '13px',
                    fontWeight: 500,
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: '1px solid #F0F0F0',
                    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.08)',
                    whiteSpace: 'nowrap' as const,
                    zIndex: 9999,
                    pointerEvents: 'none' as const,
                }}>
                    {tooltip.text}
                </div>
            )}

            {showSaveConfirm && (
                <div
                    className="team-modal-overlay"
                    onClick={() => {
                        if (!isSavingTeam) setShowSaveConfirm(false);
                    }}
                >
                    <div className="team-modal team-save-confirm-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="team-save-confirm-icon">
                            <AlertTriangle size={24} strokeWidth={2.2} />
                        </div>
                        <div className="team-save-confirm-copy">
                            <h3>{t.saveConfirmTitle}</h3>
                            <p>{t.saveConfirmSubtitle}</p>
                        </div>
                        <div className="team-save-confirm-warnings">
                            {workflowValidation.map((warning) => (
                                <span key={warning} className="team-validation-chip">{warning}</span>
                            ))}
                        </div>
                        <div className="team-modal-actions">
                            <button
                                type="button"
                                className="team-modal-cancel"
                                onClick={() => setShowSaveConfirm(false)}
                                disabled={isSavingTeam}
                            >
                                {t.cancel}
                            </button>
                            <button
                                type="button"
                                className="team-modal-create"
                                onClick={doSave}
                                disabled={isSavingTeam}
                            >
                                {isSavingTeam ? <Loader2 size={15} className="team-spin" /> : <Save size={15} />}
                                {t.saveAnyway}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showDeleteModal && selectedTeam && (
                <div
                    className="team-modal-overlay"
                    onClick={() => {
                        if (!isDeletingTeam) setShowDeleteModal(false);
                    }}
                >
                    <div className="team-modal team-delete-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="team-delete-icon">
                            <Trash2 size={24} strokeWidth={2.2} />
                        </div>
                        <div className="team-delete-copy">
                            <h3>Supprimer cette équipe ?</h3>
                            <p>
                                L'équipe <strong>{selectedTeam.name}</strong> sera supprimée définitivement.
                                Les agents eux-mêmes ne seront pas supprimés.
                            </p>
                        </div>
                        <div className="team-delete-summary">
                            <Network size={18} />
                            <div>
                                <strong>{selectedTeam.name}</strong>
                                <span>{nodes.length} agent{nodes.length > 1 ? "s" : ""} · {edges.length} connexion{edges.length > 1 ? "s" : ""}</span>
                            </div>
                        </div>
                        <div className="team-modal-actions team-delete-actions">
                            <button
                                type="button"
                                className="team-modal-cancel"
                                onClick={() => setShowDeleteModal(false)}
                                disabled={isDeletingTeam}
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                className="team-modal-delete"
                                onClick={confirmDeleteTeam}
                                disabled={isDeletingTeam}
                            >
                                {isDeletingTeam ? <Loader2 size={15} className="team-spin" /> : <Trash2 size={15} />}
                                {isDeletingTeam ? "Suppression..." : "Supprimer l'équipe"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {shareTeam && (
                <div className="team-modal-overlay" onClick={() => setShareTeam(null)}>
                    <div className="team-modal team-share-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="team-share-header">
                            <div>
                                <div className="team-share-kicker">
                                    <Share2 size={14} />
                                    {shareText.button}
                                </div>
                                <h3>{shareText.title}</h3>
                                <p>{shareText.subtitle}</p>
                            </div>
                            <button type="button" className="team-share-close" onClick={() => setShareTeam(null)} aria-label={shareText.cancel}>
                                <X size={18} />
                            </button>
                        </div>
                        <div className="team-share-summary">
                            <Network size={18} />
                            <div>
                                <strong>{shareTeam.name}</strong>
                                <span>{shareTeam.member_count || selectedTeam?.members?.length || 0} agents</span>
                            </div>
                        </div>
                        <div className="team-share-search">
                            <Search size={15} />
                            <input
                                value={shareSearch}
                                onChange={(e) => setShareSearch(e.target.value)}
                                placeholder={shareText.search}
                            />
                        </div>
                        <div className="team-share-list">
                            {isShareLoading ? (
                                <div className="team-share-empty">
                                    <Loader2 size={18} className="team-spin" />
                                    {t.noTeams === "No teams created" ? "Loading..." : "Chargement..."}
                                </div>
                            ) : filteredShareTargets.length === 0 ? (
                                <div className="team-share-empty">{shareText.noUsers}</div>
                            ) : filteredShareTargets.map(target => {
                                const checked = selectedShareTargetIds.has(target.id);
                                const name = `${target.first_name || ""} ${target.last_name || ""}`.trim() || target.email || target.id;
                                const initials = name.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
                                return (
                                    <button
                                        type="button"
                                        key={target.id}
                                        className={`team-share-user ${checked ? "selected" : ""}`}
                                        onClick={() => toggleShareTarget(target.id)}
                                    >
                                        <span className="team-share-avatar">{initials}</span>
                                        <span className="team-share-user-info">
                                            <strong>{name}</strong>
                                            <small>{target.email || target.role || target.id}</small>
                                        </span>
                                        <span className="team-share-check">
                                            {checked && <Check size={13} strokeWidth={3} />}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="team-modal-actions">
                            <button type="button" className="team-modal-cancel" onClick={() => setShareTeam(null)}>
                                {shareText.cancel}
                            </button>
                            <button type="button" className="team-modal-create" onClick={saveTeamShares} disabled={isShareSaving}>
                                {isShareSaving ? <Loader2 size={15} className="team-spin" /> : <Check size={15} />}
                                {isShareSaving ? shareText.saving : shareText.save}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Create Modal */}
            {showCreateModal && (
                <div
                    className="team-modal-overlay"
                    onClick={() => {
                        if (isSuggesting) return;
                        setShowCreateModal(false);
                    }}
                >
                    <div className="team-modal" onClick={(e) => e.stopPropagation()}>
                        <h3>{t.newTeam}</h3>

                        {/* Mode tabs: manual vs AI suggestion */}
                        <div
                            style={{
                                display: "flex",
                                gap: 6,
                                background: "#F1F5F9",
                                padding: 4,
                                borderRadius: 10,
                                marginBottom: 14,
                            }}
                        >
                            <button
                                onClick={() => setCreateMode("manual")}
                                style={{
                                    flex: 1,
                                    padding: "8px 12px",
                                    border: "none",
                                    borderRadius: 8,
                                    background: createMode === "manual" ? "white" : "transparent",
                                    color: createMode === "manual" ? "#0F172A" : "#64748B",
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: "pointer",
                                    boxShadow: createMode === "manual" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                                    transition: "all 0.15s ease",
                                }}
                            >
                                Manuel
                            </button>
                            <button
                                onClick={() => setCreateMode("ai")}
                                style={{
                                    flex: 1,
                                    padding: "8px 12px",
                                    border: "none",
                                    borderRadius: 8,
                                    background: createMode === "ai"
                                        ? "linear-gradient(100deg, var(--brand-gradient-from, #F5822E) 0%, var(--brand-accent, #EF4D7A) 55%, var(--brand-gradient-to, var(--brand-primary, #C43A92)) 100%)"
                                        : "transparent",
                                    color: createMode === "ai" ? "white" : "#64748B",
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: 6,
                                    transition: "all 0.15s ease",
                                }}
                            >
                                <Sparkles size={14} />
                                Suggestion IA
                            </button>
                        </div>

                        {createMode === "manual" ? (
                            <>
                                <input
                                    className="team-modal-input"
                                    placeholder={t.createTeamName}
                                    value={newTeamName}
                                    onChange={(e) => setNewTeamName(e.target.value)}
                                    autoFocus
                                />
                                <textarea
                                    className="team-modal-textarea"
                                    placeholder={t.teamDesc}
                                    value={newTeamDesc}
                                    onChange={(e) => setNewTeamDesc(e.target.value)}
                                    rows={3}
                                />
                            </>
                        ) : (
                            <>
                                <p style={{ fontSize: 12, color: "#64748B", margin: "0 0 8px", lineHeight: 1.5 }}>
                                    Décrivez l'objectif de votre équipe. L'IA choisira les agents les plus pertinents
                                    parmi vos {customAgents.length} agent{customAgents.length > 1 ? "s" : ""} disponible
                                    {customAgents.length > 1 ? "s" : ""} et les assemblera.
                                </p>
                                <textarea
                                    className="team-modal-textarea"
                                    placeholder="Ex : « Préparer un dossier de crédit PME : analyse financière, score de risque, génération du rapport, validation conformité. »"
                                    value={aiInstructions}
                                    onChange={(e) => setAiInstructions(e.target.value)}
                                    rows={5}
                                    autoFocus
                                    disabled={isSuggesting}
                                />
                            </>
                        )}

                        <div className="team-modal-actions">
                            <button
                                className="team-modal-cancel"
                                onClick={() => setShowCreateModal(false)}
                                disabled={isSuggesting}
                            >
                                {t.cancel}
                            </button>
                            {createMode === "manual" ? (
                                <button
                                    className="team-modal-create"
                                    onClick={handleCreateTeam}
                                    disabled={!newTeamName.trim()}
                                >
                                    {t.create}
                                </button>
                            ) : (
                                <button
                                    className="team-modal-create"
                                    onClick={handleSuggestTeam}
                                    disabled={!aiInstructions.trim() || isSuggesting}
                                    style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 6,
                                    }}
                                >
                                    {isSuggesting ? (
                                        <>
                                            <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} />
                                            Génération…
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles size={14} />
                                            Générer avec l'IA
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
                    </div>
                </div>
            )}
        </div>
    );
};

/* ── Wrapper with ReactFlowProvider ── */
const AgentTeamBuilder: React.FC = () => {
    return (
        <ReactFlowProvider>
            <AgentTeamBuilderInner />
        </ReactFlowProvider>
    );
};

export default AgentTeamBuilder;
