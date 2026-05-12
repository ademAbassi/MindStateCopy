import React, { memo, useMemo, useState } from "react";
import {
    ReactFlow,
    ReactFlowProvider,
    Background,
    BackgroundVariant,
    Handle,
    Position,
    MarkerType,
    type Edge,
    type Node,
    type NodeProps,
    type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Users, ChevronDown, ChevronRight, CheckCircle2, AlertCircle, Loader2, Clock } from "lucide-react";

import type {
    TeamEvent,
    TeamRunEdgeSnapshot,
    TeamRunNodeSnapshot,
} from "../../api/agents";
import "./TeamRunPanel.css";

export type NodeStatus = "pending" | "running" | "success" | "error" | "skipped";

export interface TeamRunState {
    runId: string;
    teamName: string;
    finalMemberId: number | null;
    nodes: TeamRunNodeSnapshot[];
    edges: TeamRunEdgeSnapshot[];
    nodeStatus: Record<number, NodeStatus>;
    nodeOutput: Record<number, string>;
    nodeTokens: Record<number, { input: number; output: number; latencyMs: number | null }>;
    nodeError: Record<number, string>;
    activeEdges: Set<string>;
    totalInputTokens: number;
    totalOutputTokens: number;
    durationMs: number | null;
    overallStatus: "running" | "success" | "error";
}

/** Reduce a stream of team events into a TeamRunState. */
export function reduceTeamEvent(state: TeamRunState | null, event: TeamEvent): TeamRunState | null {
    if (event.type === "team_run_started") {
        return {
            runId: event.run_id,
            teamName: event.team_name,
            finalMemberId: event.final_member_id,
            nodes: event.nodes,
            edges: event.edges,
            nodeStatus: Object.fromEntries(event.nodes.map(n => [n.member_id, "pending" as NodeStatus])),
            nodeOutput: {},
            nodeTokens: {},
            nodeError: {},
            activeEdges: new Set(),
            totalInputTokens: 0,
            totalOutputTokens: 0,
            durationMs: null,
            overallStatus: "running",
        };
    }
    if (!state) return state;

    switch (event.type) {
        case "node_started":
            return {
                ...state,
                nodeStatus: { ...state.nodeStatus, [event.member_id]: "running" },
            };
        case "node_token": {
            const prev = state.nodeOutput[event.member_id] || "";
            return {
                ...state,
                nodeOutput: { ...state.nodeOutput, [event.member_id]: prev + event.content },
            };
        }
        case "node_finished":
            return {
                ...state,
                nodeStatus: { ...state.nodeStatus, [event.member_id]: "success" },
                nodeOutput: { ...state.nodeOutput, [event.member_id]: event.output || state.nodeOutput[event.member_id] || "" },
                nodeTokens: {
                    ...state.nodeTokens,
                    [event.member_id]: {
                        input: event.input_tokens,
                        output: event.output_tokens,
                        latencyMs: event.latency_ms,
                    },
                },
            };
        case "node_error":
            return {
                ...state,
                nodeStatus: { ...state.nodeStatus, [event.member_id]: "error" },
                nodeError: { ...state.nodeError, [event.member_id]: event.message },
                overallStatus: "error",
            };
        case "edge_traversed": {
            const key = `${event.from_member_id}->${event.to_member_id}`;
            const next = new Set(state.activeEdges);
            next.add(key);
            return { ...state, activeEdges: next };
        }
        case "team_run_finished":
            return {
                ...state,
                totalInputTokens: event.total_input_tokens,
                totalOutputTokens: event.total_output_tokens,
                durationMs: event.duration_ms,
                overallStatus: "success",
            };
        case "team_run_error":
            return { ...state, overallStatus: "error" };
        default:
            return state;
    }
}

interface RunNodeData {
    label: string;
    role: string | null;
    status: NodeStatus;
    isFinal: boolean;
    [key: string]: unknown;
}

const RunNode = memo(({ data }: NodeProps) => {
    const d = data as RunNodeData;
    const statusIcon = d.status === "running"
        ? <Loader2 size={12} className="team-run-node-spin" />
        : d.status === "success"
        ? <CheckCircle2 size={12} />
        : d.status === "error"
        ? <AlertCircle size={12} />
        : <Clock size={12} />;
    return (
        <div className={`team-run-node team-run-node-${d.status} ${d.isFinal ? "team-run-node-final" : ""}`}>
            <Handle type="target" position={Position.Top} isConnectable={false} className="team-run-node-handle" />
            <div className="team-run-node-header">
                <span className="team-run-node-status">{statusIcon}</span>
                <span className="team-run-node-name" title={d.label}>{d.label}</span>
            </div>
            {d.role && <div className="team-run-node-role">{d.role}</div>}
            <Handle type="source" position={Position.Bottom} isConnectable={false} className="team-run-node-handle" />
        </div>
    );
});
RunNode.displayName = "RunNode";

const nodeTypes: NodeTypes = { runNode: RunNode as any };

/**
 * Layout the team's nodes for the read-only trace panel.
 *
 * The builder's positions are tuned for a fullscreen ReactFlow canvas;
 * reusing them inside the chat results in a sparse, off-center graph.
 * Instead we always re-layout by execution_order — first level on top,
 * last level (containing the final agent) at the bottom — and center
 * members within each level. Pure presentation.
 */
function autoLayout(snapshot: TeamRunNodeSnapshot[]): {
    positions: Map<number, { x: number; y: number }>;
    levelCount: number;
    maxPerLevel: number;
} {
    const positions = new Map<number, { x: number; y: number }>();
    const levels: Record<number, TeamRunNodeSnapshot[]> = {};
    for (const n of snapshot) {
        const k = n.execution_order ?? 0;
        if (!levels[k]) levels[k] = [];
        levels[k].push(n);
    }
    const orders = Object.keys(levels).map(Number).sort((a, b) => a - b);
    const COL_W = 230;
    const ROW_H = 130;
    let maxPerLevel = 0;
    orders.forEach((order, lvlIdx) => {
        const members = levels[order];
        maxPerLevel = Math.max(maxPerLevel, members.length);
        members.forEach((m, i) => {
            positions.set(m.member_id, {
                x: i * COL_W - (members.length - 1) * (COL_W / 2),
                y: lvlIdx * ROW_H,
            });
        });
    });
    return { positions, levelCount: orders.length, maxPerLevel };
}

interface TeamRunPanelProps {
    run: TeamRunState;
    /** Default collapsed. Header click toggles. */
    defaultExpanded?: boolean;
}

const TeamRunPanel: React.FC<TeamRunPanelProps> = ({ run, defaultExpanded = false }) => {
    const [expanded, setExpanded] = useState(defaultExpanded);
    const [traceOpen, setTraceOpen] = useState<number | null>(null);

    const { positions, levelCount, maxPerLevel } = useMemo(() => autoLayout(run.nodes), [run.nodes]);
    // Adapt the graph viewport to the team shape so a 6-agent team
    // doesn't get crammed into the same 220px box as a 2-agent team.
    const graphHeight = Math.min(
        520,
        Math.max(220, levelCount * 130 + 100),
    );

    const flowNodes: Node<RunNodeData>[] = useMemo(() => run.nodes.map(n => {
        const pos = positions.get(n.member_id) || { x: 0, y: 0 };
        return {
            id: String(n.member_id),
            type: "runNode",
            position: pos,
            data: {
                label: n.agent_name || `Agent #${n.agent_id ?? "?"}`,
                role: n.role,
                status: run.nodeStatus[n.member_id] || "pending",
                isFinal: n.is_final,
            },
            draggable: false,
            selectable: true,
        };
    }), [run.nodes, run.nodeStatus, positions]);

    const flowEdges: Edge[] = useMemo(() => run.edges.map((e, idx) => {
        const key = `${e.from_member_id}->${e.to_member_id}`;
        const active = run.activeEdges.has(key);
        return {
            id: `e-${idx}-${key}`,
            source: String(e.from_member_id),
            target: String(e.to_member_id),
            animated: active,
            type: "smoothstep",
            style: {
                stroke: active ? "var(--brand-primary, #C43A92)" : "#cbd5e1",
                strokeWidth: active ? 2 : 1.5,
            },
            markerEnd: {
                type: MarkerType.ArrowClosed,
                color: active ? "var(--brand-primary, #C43A92)" : "#cbd5e1",
                width: 16,
                height: 16,
            },
        };
    }), [run.edges, run.activeEdges]);

    const runningCount = Object.values(run.nodeStatus).filter(s => s === "running").length;
    const doneCount = Object.values(run.nodeStatus).filter(s => s === "success").length;
    const totalCount = run.nodes.length;
    const overallLabel = run.overallStatus === "running"
        ? `Team en cours — ${doneCount}/${totalCount}`
        : run.overallStatus === "error"
        ? "Team interrompue"
        : `Team terminée — ${totalCount} agents`;

    return (
        <div className={`team-run-panel team-run-${run.overallStatus}`}>
            <button
                type="button"
                className="team-run-panel-header"
                onClick={() => setExpanded(v => !v)}
                aria-expanded={expanded}
            >
                <span className="team-run-panel-icon">
                    {run.overallStatus === "running" ? <Loader2 size={14} className="team-run-node-spin" /> : <Users size={14} />}
                </span>
                <span className="team-run-panel-title">{run.teamName}</span>
                <span className="team-run-panel-status">{overallLabel}</span>
                {run.overallStatus !== "running" && (
                    <span className="team-run-panel-meta">
                        {run.totalInputTokens + run.totalOutputTokens > 0 && (
                            <span>{run.totalInputTokens + run.totalOutputTokens} tok</span>
                        )}
                        {run.durationMs != null && <span>{(run.durationMs / 1000).toFixed(1)}s</span>}
                    </span>
                )}
                <span className="team-run-panel-toggle">
                    {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </span>
            </button>

            {expanded && (
                <>
                    <div className="team-run-panel-graph" style={{ height: graphHeight }}>
                        <ReactFlowProvider>
                            <ReactFlow
                                nodes={flowNodes}
                                edges={flowEdges}
                                nodeTypes={nodeTypes}
                                fitView
                                fitViewOptions={{ padding: 0.35, minZoom: 0.4, maxZoom: 1.0 }}
                                nodesDraggable={false}
                                nodesConnectable={false}
                                edgesFocusable={false}
                                panOnDrag={maxPerLevel > 3}
                                zoomOnScroll={false}
                                zoomOnPinch={false}
                                zoomOnDoubleClick={false}
                                proOptions={{ hideAttribution: true }}
                            >
                                <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#eef2f7" />
                            </ReactFlow>
                        </ReactFlowProvider>
                    </div>

                    <div className="team-run-panel-trace">
                        {run.nodes.map(n => {
                            const status = run.nodeStatus[n.member_id] || "pending";
                            const tokens = run.nodeTokens[n.member_id];
                            const error = run.nodeError[n.member_id];
                            const output = run.nodeOutput[n.member_id];
                            const open = traceOpen === n.member_id;
                            return (
                                <div key={n.member_id} className={`team-run-step team-run-step-${status}`}>
                                    <button
                                        type="button"
                                        className="team-run-step-header"
                                        onClick={() => setTraceOpen(open ? null : n.member_id)}
                                    >
                                        <span className="team-run-step-toggle">
                                            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                        </span>
                                        <span className="team-run-step-name">
                                            {n.agent_name || `Agent #${n.agent_id ?? "?"}`}
                                            {n.is_final && <span className="team-run-step-final-tag"> · final</span>}
                                        </span>
                                        {n.role && <span className="team-run-step-role">{n.role}</span>}
                                        {tokens && (
                                            <span className="team-run-step-meta">
                                                {tokens.input + tokens.output} tok
                                                {tokens.latencyMs != null && <> · {(tokens.latencyMs / 1000).toFixed(1)}s</>}
                                            </span>
                                        )}
                                    </button>
                                    {open && (
                                        <div className="team-run-step-body">
                                            {error && <div className="team-run-step-error">{error}</div>}
                                            {output ? (
                                                <div className="team-run-step-output">
                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                        {output}
                                                    </ReactMarkdown>
                                                </div>
                                            ) : (
                                                <div className="team-run-step-empty">Aucune sortie.</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
};

export default TeamRunPanel;
