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
import { ChevronDown, ChevronRight, CheckCircle2, AlertCircle, Loader2, Clock, Check } from "lucide-react";
import mindstateIcon from "../../assets/lastfav.png";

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

type NodeRank = "entry" | "intermediate" | "final";

interface RunNodeData {
    label: string;
    role: string | null;
    status: NodeStatus;
    isFinal: boolean;
    rank: NodeRank;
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
        <div className={`team-run-node team-run-node-${d.status} team-run-rank-${d.rank} ${d.isFinal ? "team-run-node-final" : ""}`}>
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
 * Three layouts depending on shape:
 *  - **Pipeline** (every level has exactly 1 node and >= 5 levels):
 *    the builder forces a column of N stacked nodes which looks dead.
 *    We auto-wrap into a near-square grid (3 cols max) so 6 nodes
 *    become a tidy 2x3 instead of a long 1x6 column.
 *  - **Branched** (any level with >1 node): one row per execution_order,
 *    members centered within their row.
 *  - **Trivial** (1-2 nodes): single line/row.
 *
 * Edges follow the snapshot's real connections — we only move nodes,
 * not the wiring, so animated edges still target the right members.
 */
function autoLayout(snapshot: TeamRunNodeSnapshot[]): {
    positions: Map<number, { x: number; y: number }>;
    levelCount: number;
    maxPerLevel: number;
    isWrappedPipeline: boolean;
} {
    const positions = new Map<number, { x: number; y: number }>();
    const levels: Record<number, TeamRunNodeSnapshot[]> = {};
    for (const n of snapshot) {
        const k = n.execution_order ?? 0;
        if (!levels[k]) levels[k] = [];
        levels[k].push(n);
    }
    const orders = Object.keys(levels).map(Number).sort((a, b) => a - b);
    const levelCount = orders.length;
    const maxPerLevel = orders.reduce((m, o) => Math.max(m, levels[o].length), 0);

    const COL_W = 230;
    const ROW_H = 115;

    const isPurePipeline = maxPerLevel === 1 && levelCount >= 5;
    if (isPurePipeline) {
        // Wrap into 2 columns by default (panel is narrower than 3-col grid in
        // a typical chat bubble; 3-col causes horizontal overflow). Switch to
        // 3 cols only when there are 9+ nodes, where 2-col grows too tall.
        const cols = levelCount >= 9 ? 3 : 2;
        const rows = Math.ceil(levelCount / cols);
        const ordered = orders.map(o => levels[o][0]);
        ordered.forEach((node, idx) => {
            const row = Math.floor(idx / cols);
            const col = idx % cols;
            // center horizontally per row (last row may be partial)
            const rowSize = Math.min(cols, ordered.length - row * cols);
            positions.set(node.member_id, {
                x: col * COL_W - (rowSize - 1) * (COL_W / 2),
                y: row * ROW_H,
            });
        });
        return { positions, levelCount: rows, maxPerLevel: cols, isWrappedPipeline: true };
    }

    orders.forEach((order, lvlIdx) => {
        const members = levels[order];
        members.forEach((m, i) => {
            positions.set(m.member_id, {
                x: i * COL_W - (members.length - 1) * (COL_W / 2),
                y: lvlIdx * ROW_H,
            });
        });
    });
    return { positions, levelCount, maxPerLevel, isWrappedPipeline: false };
}

interface TeamRunPanelProps {
    run: TeamRunState;
    /** Default collapsed. Header click toggles. */
    defaultExpanded?: boolean;
}

const TeamRunPanel: React.FC<TeamRunPanelProps> = ({ run, defaultExpanded = false }) => {
    const [expanded, setExpanded] = useState(defaultExpanded);
    const [traceOpen, setTraceOpen] = useState<number | null>(null);

    const { positions, levelCount, maxPerLevel, isWrappedPipeline } = useMemo(
        () => autoLayout(run.nodes),
        [run.nodes],
    );
    // Tag each node by its position in the flow so the visual can
    // differentiate entry / intermediate / final at a glance.
    const minOrder = useMemo(
        () => run.nodes.reduce((m, n) => Math.min(m, n.execution_order ?? 0), Infinity),
        [run.nodes],
    );
    // Adapt the graph viewport to the team shape so a 6-agent team
    // doesn't get crammed into the same 220px box as a 2-agent team.
    // Tight viewport: just enough for rows + small breathing room. Avoids
    // the "huge cadre, tiny content" look when fitView shrinks a wide
    // graph into a narrow panel.
    const graphHeight = Math.min(
        460,
        Math.max(200, levelCount * 110 + 60),
    );

    const flowNodes: Node<RunNodeData>[] = useMemo(() => run.nodes.map(n => {
        const pos = positions.get(n.member_id) || { x: 0, y: 0 };
        const rank: NodeRank = n.is_final
            ? "final"
            : (n.execution_order ?? 0) === minOrder
                ? "entry"
                : "intermediate";
        return {
            id: String(n.member_id),
            type: "runNode",
            position: pos,
            data: {
                label: n.agent_name || `Agent #${n.agent_id ?? "?"}`,
                role: n.role,
                status: run.nodeStatus[n.member_id] || "pending",
                isFinal: n.is_final,
                rank,
            },
            draggable: false,
            selectable: true,
        };
    }), [run.nodes, run.nodeStatus, positions, minOrder]);

    // When the team has no explicit connections in the builder, infer them
    // from `execution_order` so the panel always shows a meaningful flow
    // (pipeline-by-default). Each level N points to every node at level N+1.
    const effectiveEdges = useMemo(() => {
        if (run.edges.length > 0) {
            return run.edges.map(e => ({ from: e.from_member_id, to: e.to_member_id, real: true }));
        }
        const levels: Record<number, number[]> = {};
        for (const n of run.nodes) {
            const k = n.execution_order ?? 0;
            (levels[k] ||= []).push(n.member_id);
        }
        const orders = Object.keys(levels).map(Number).sort((a, b) => a - b);
        const inferred: { from: number; to: number; real: boolean }[] = [];
        for (let i = 0; i < orders.length - 1; i++) {
            for (const a of levels[orders[i]]) {
                for (const b of levels[orders[i + 1]]) {
                    inferred.push({ from: a, to: b, real: false });
                }
            }
        }
        return inferred;
    }, [run.nodes, run.edges]);

    const flowEdges: Edge[] = useMemo(() => effectiveEdges.map((e, idx) => {
        const key = `${e.from}->${e.to}`;
        const fromStatus = run.nodeStatus[e.from] || "pending";
        const toStatus = run.nodeStatus[e.to] || "pending";
        const explicitlyActive = run.activeEdges.has(key);
        const isCompleted = fromStatus === "success" && toStatus === "success";
        const isActive = explicitlyActive || (fromStatus === "success" && toStatus === "running");
        const isFailed = toStatus === "error" || fromStatus === "error";
        const isPending = !isCompleted && !isActive && !isFailed;

        const color = isFailed ? "#dc2626"
            : isActive ? "var(--brand-primary, #C43A92)"
            : isCompleted ? "#16a34a"
            : "#d1d5db";
        const width = isActive ? 2.4 : isCompleted || isFailed ? 1.8 : 1.4;
        return {
            id: `e-${idx}-${key}`,
            source: String(e.from),
            target: String(e.to),
            animated: isActive,
            type: "smoothstep",
            style: {
                stroke: color,
                strokeWidth: width,
                strokeDasharray: isPending ? "4 4" : undefined,
                opacity: isPending ? 0.7 : 1,
            },
            markerEnd: {
                type: MarkerType.ArrowClosed,
                color,
                width: 18,
                height: 18,
            },
        };
    }), [effectiveEdges, run.nodeStatus, run.activeEdges]);

    const doneCount = Object.values(run.nodeStatus).filter(s => s === "success").length;
    const totalCount = run.nodes.length;
    const progressPct = Math.max(
        run.overallStatus === "running" ? 12 : 0,
        Math.round((doneCount / Math.max(totalCount, 1)) * 100),
    );

    // Dynamic subtitle: name the agent currently working, fall back to a
    // generic copy when the run is idle/done. Mirrors the ThinkingSteps
    // "Compréhension de votre demande…" treatment so the team panel feels
    // native to the rest of the chat UI.
    const runningNode = run.nodes.find(n => run.nodeStatus[n.member_id] === "running");
    const subtitle = run.overallStatus === "error"
        ? "Erreur pendant l'exécution"
        : run.overallStatus === "success"
        ? `${totalCount} agent${totalCount > 1 ? "s" : ""} coordonné${totalCount > 1 ? "s" : ""}`
        : runningNode
        ? `${runningNode.agent_name || "Agent"} travaille…`
        : "Coordination de l'équipe…";

    const statusBadgeClass = `team-run-panel-count team-run-panel-count-${run.overallStatus}`;

    return (
        <div className={`team-run-panel team-run-${run.overallStatus}`}>
            <button
                type="button"
                className="team-run-panel-header"
                onClick={() => setExpanded(v => !v)}
                aria-expanded={expanded}
            >
                <div className="team-run-panel-orb" aria-hidden="true">
                    <img src={mindstateIcon} alt="" className="team-run-panel-brand-icon" />
                </div>
                <div className="team-run-panel-copy">
                    <span className="team-run-panel-title">{run.teamName}</span>
                    <div className="team-run-panel-live-line" aria-live="polite">
                        {run.overallStatus === "running" && (
                            <span className="team-run-panel-live-pulse" aria-hidden="true" />
                        )}
                        <span className="team-run-panel-subtitle">{subtitle}</span>
                    </div>
                </div>
                <span className={statusBadgeClass}>
                    {doneCount}/{totalCount}
                </span>
                {run.overallStatus !== "running" && (run.durationMs != null || run.totalInputTokens + run.totalOutputTokens > 0) && (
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

            <div className="team-run-panel-progress" aria-hidden="true">
                <span style={{ width: `${progressPct}%` }} />
            </div>

            {expanded && (
                <>
                    <div className="team-run-panel-graph" style={{ height: graphHeight }}>
                        <ReactFlowProvider>
                            <ReactFlow
                                nodes={flowNodes}
                                edges={flowEdges}
                                nodeTypes={nodeTypes}
                                fitView
                                fitViewOptions={{ padding: 0.08, minZoom: 0.55, maxZoom: 1.0 }}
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
                            const stepIcon = status === "running"
                                ? <Loader2 size={14} className="team-run-node-spin" />
                                : status === "success"
                                ? <Check size={14} />
                                : status === "error"
                                ? <AlertCircle size={14} />
                                : <Clock size={14} />;
                            return (
                                <div key={n.member_id} className={`team-run-step team-run-step-${status} ${open ? "team-run-step-open" : ""}`}>
                                    <button
                                        type="button"
                                        className="team-run-step-header"
                                        onClick={() => setTraceOpen(open ? null : n.member_id)}
                                    >
                                        <span className="team-run-step-icon">{stepIcon}</span>
                                        <div className="team-run-step-body-line">
                                            <span className="team-run-step-name">
                                                {n.agent_name || `Agent #${n.agent_id ?? "?"}`}
                                                {n.is_final && <span className="team-run-step-final-tag">FINAL</span>}
                                            </span>
                                            {n.role && <span className="team-run-step-role">{n.role}</span>}
                                        </div>
                                        {tokens && status === "success" && (
                                            <span className="team-run-step-duration">
                                                {tokens.latencyMs != null && <>{(tokens.latencyMs / 1000).toFixed(1)}s</>}
                                            </span>
                                        )}
                                        <span className="team-run-step-toggle">
                                            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                        </span>
                                    </button>
                                    {open && (
                                        <div className="team-run-step-detail">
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
