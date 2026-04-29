// 🔥 VERSION CLEAN - SIDEBAR GAUCHE FIXE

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
import { Plus, Save, Trash2, Bot, Network, GripVertical, Search, ArrowLeft, LayoutGrid, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";

import AgentNode, { type AgentNodeData } from "./AgentNode";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { getAgentsByUser } from "../../api/agents";
import {
    getTeamsByUser,
    getTeam,
    createTeam,
    updateTeam,
    deleteTeam,
    saveTeamLayout,
} from "../../api/agentTeams";
import type { AgentConfig, AgentTeam, AgentTeamFull } from "../../types";
import "./AgentTeamBuilder.css";

const nodeTypes: NodeTypes = { agentNode: AgentNode as any };

const defaultEdgeOptions: DefaultEdgeOptions = {
    type: "smoothstep",
    animated: true,
    style: { stroke: "#C43A92", strokeWidth: 1.5 },
    markerEnd: { type: MarkerType.ArrowClosed, color: "#C43A92", width: 18, height: 18 },
};

const getLanguageName = (): string => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const translations = {
    Français: {
        title: "Teams d'Agents",
        newTeam: "Nouvelle Team",
        save: "Sauvegarder",
        delete: "Supprimer",
        agents: "Agents disponibles",
        searchAgents: "Rechercher un agent...",
        teamName: "Nom de la team",
        teamDesc: "Description",
        noTeams: "Aucune team créée",
        noAgents: "Aucun agent custom trouvé",
        dragHint: "Glissez un agent sur le canvas",
        selectTeam: "Sélectionnez ou créez une team",
        saved: "Team sauvegardée !",
        deleted: "Team supprimée",
        created: "Team créée !",
        createTeamName: "Nom de la nouvelle team",
        cancel: "Annuler",
        create: "Créer",
    },
};

const AgentTeamBuilderInner: React.FC = () => {
    const { userId } = useKeycloakUser();
    const t = translations[getLanguageName()] || translations.Français;
    const { screenToFlowPosition } = useReactFlow();

    const [teams, setTeams] = useState<AgentTeam[]>([]);
    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
    const [selectedTeam, setSelectedTeam] = useState<AgentTeamFull | null>(null);
    const [customAgents, setCustomAgents] = useState<AgentConfig[]>([]);
    const [agentSearch, setAgentSearch] = useState("");
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newTeamName, setNewTeamName] = useState("");
    const [newTeamDesc, setNewTeamDesc] = useState("");

    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const reactFlowWrapper = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!userId) return;
        getTeamsByUser(userId).then((data) => setTeams(data.teams || data || []));
    }, [userId]);

    useEffect(() => {
        if (!userId) return;
        getAgentsByUser(userId).then((raw: any) => {
            const agents = Array.isArray(raw?.agents) ? raw.agents : raw || [];
            setCustomAgents(agents.filter((a: AgentConfig) => !a.agentKey));
        });
    }, [userId]);

    const handleDeleteNode = useCallback((nodeId: string) => {
        setNodes((nds) => nds.filter((n) => n.id !== nodeId));
        setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
    }, []);

    useEffect(() => {
        if (!selectedTeamId) {
            setNodes([]);
            setEdges([]);
            return;
        }
        getTeam(selectedTeamId).then((team) => {
            const flowNodes = (team.members || []).map((m, idx) => ({
                id: `member-${m.id}`,
                type: "agentNode",
                position: { x: m.position_x, y: m.position_y },
                data: {
                    agentId: m.agent_id,
                    label: m.agent_name,
                    role: m.role,
                    isRoot: idx === 0,
                    onDelete: handleDeleteNode,
                },
            }));
            const flowEdges = (team.connections || []).map((c) => ({
                id: `edge-${c.id}`,
                source: `member-${c.from_member_id}`,
                target: `member-${c.to_member_id}`,
            }));
            setNodes(flowNodes);
            setEdges(flowEdges);
            setSelectedTeam(team);
        });
    }, [selectedTeamId]);

    const onConnect = useCallback((params: Connection) => {
        setEdges((eds) => addEdge(params, eds));
    }, []);

    const onDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        const agent = JSON.parse(e.dataTransfer.getData("application/agent"));
        const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });

        setNodes((nds) => [
            ...nds,
            {
                id: `new-${Date.now()}`,
                type: "agentNode",
                position,
                data: {
                    agentId: agent.id,
                    label: agent.name,
                    isRoot: nds.length === 0,
                    onDelete: handleDeleteNode,
                },
            },
        ]);
    }, []);

    const handleSave = async () => {
        if (!selectedTeamId) return;
        await saveTeamLayout(selectedTeamId, {
            members: nodes.map((n, i) => ({
                agentId: n.data.agentId,
                positionX: n.position.x,
                positionY: n.position.y,
                executionOrder: i,
            })),
        });
        toast.success(t.saved);
    };

    const filteredAgents = useMemo(() => {
        return customAgents.filter(a =>
            a.name?.toLowerCase().includes(agentSearch.toLowerCase())
        );
    }, [customAgents, agentSearch]);

    return (
        <div className="team-builder">

            {/* LEFT SIDEBAR FIXE */}
            <div className="team-builder-sidebar">
                <div className="team-builder-sidebar-header">
                    <Network size={20} />
                    <span>{t.title}</span>
                </div>

                <button onClick={() => setShowCreateModal(true)}>
                    <Plus /> {t.newTeam}
                </button>

                {teams.map((team) => (
                    <div key={team.id} onClick={() => setSelectedTeamId(team.id)}>
                        {team.name}
                    </div>
                ))}
            </div>

            {/* CANVAS */}
            <div className="team-builder-canvas" ref={reactFlowWrapper}>
                {selectedTeamId ? (
                    <>
                        <button onClick={handleSave}>
                            <Save /> {t.save}
                        </button>

                        <ReactFlow
                            nodes={nodes}
                            edges={edges}
                            onNodesChange={onNodesChange}
                            onEdgesChange={onEdgesChange}
                            onConnect={onConnect}
                            onDrop={onDrop}
                            onDragOver={(e) => e.preventDefault()}
                            nodeTypes={nodeTypes}
                            defaultEdgeOptions={defaultEdgeOptions}
                            connectionMode={ConnectionMode.Loose}
                            fitView
                        >
                            <Controls />
                            <MiniMap />
                            <Background variant={BackgroundVariant.Dots} />
                        </ReactFlow>
                    </>
                ) : (
                    <div>{t.selectTeam}</div>
                )}
            </div>

            {/* RIGHT SIDEBAR */}
            <div className="team-builder-agents">
                <input
                    placeholder={t.searchAgents}
                    value={agentSearch}
                    onChange={(e) => setAgentSearch(e.target.value)}
                />

                {filteredAgents.map((agent) => (
                    <div
                        key={agent.id}
                        draggable
                        onDragStart={(e) =>
                            e.dataTransfer.setData("application/agent", JSON.stringify(agent))
                        }
                    >
                        {agent.name}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default () => (
    <ReactFlowProvider>
        <AgentTeamBuilderInner />
    </ReactFlowProvider>
);