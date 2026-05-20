import React, { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { X, Crown, ArrowDown, CheckCircle2, Activity } from "lucide-react";

export interface AgentNodeData {
    agentId: number;
    label: string;
    description?: string;
    role?: string;
    isRoot?: boolean;
    onDelete?: (nodeId: string) => void;
    [key: string]: unknown;
}

const AgentNode = memo(({ id, data }: NodeProps) => {
    const d = data as AgentNodeData;
    const roleLabel = d.role && d.role.toLowerCase() !== "simple" ? d.role : d.isRoot ? "Point d'entrée" : "Étape workflow";

    return (
        <div className="agent-node">
            <Handle
                type="target"
                position={Position.Top}
                id="target"
                isConnectable={true}
                className="agent-node-handle agent-node-handle-target"
            />

            <button
                className="agent-node-delete"
                onClick={(e) => {
                    e.stopPropagation();
                    d.onDelete?.(id);
                }}
                title="Remove"
            >
                <X size={11} strokeWidth={2.5} />
            </button>

            <div className="agent-node-status-strip">
                <span className="agent-node-status-dot" />
                <span>Agent prêt</span>
            </div>

            <div className="agent-node-header">
                <span className="agent-node-icon" aria-hidden>
                    <Crown size={15} strokeWidth={2} />
                </span>
                <div className="agent-node-title-wrap">
                    <div className="agent-node-name" title={d.label}>{d.label}</div>
                    <div className="agent-node-role" title={roleLabel}>{roleLabel}</div>
                </div>
            </div>

            <div className="agent-node-badges">
                <span className="agent-node-badge"><Activity size={11} /> Simple</span>
                {d.isRoot && <span className="agent-node-badge agent-node-badge-root">Root</span>}
                <span className="agent-node-badge agent-node-badge-flow"><ArrowDown size={11} /> Relais</span>
            </div>

            <div className={`agent-node-desc ${!d.description ? "agent-node-desc-empty" : ""}`}>
                {d.description || "No description"}
            </div>

            <div className="agent-node-footer">
                <span><CheckCircle2 size={12} /> Sortie contrôlée</span>
            </div>

            <Handle
                type="source"
                position={Position.Bottom}
                id="source"
                isConnectable={true}
                className="agent-node-handle agent-node-handle-source"
            />
        </div>
    );
});

AgentNode.displayName = "AgentNode";
export default AgentNode;
