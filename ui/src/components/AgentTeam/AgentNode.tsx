import React, { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { X, Crown } from "lucide-react";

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

            {/* Header — icon + name */}
            <div className="agent-node-header">
                <span className="agent-node-icon" aria-hidden>
                    <Crown size={15} strokeWidth={2} />
                </span>
                <div className="agent-node-name" title={d.label}>{d.label}</div>
            </div>

            {/* Badges row */}
            <div className="agent-node-badges">
                <span className="agent-node-badge">Simple</span>
                {d.isRoot && <span className="agent-node-badge agent-node-badge-root">Root</span>}
                {d.role && d.role.toLowerCase() !== "simple" && (
                    <span className="agent-node-badge">{d.role}</span>
                )}
            </div>

            {/* Description */}
            <div className={`agent-node-desc ${!d.description ? "agent-node-desc-empty" : ""}`}>
                {d.description || "No description"}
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
