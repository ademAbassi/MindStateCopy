import React, { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { X } from "lucide-react";

export interface AgentNodeData {
    agentId: number;
    label: string;
    description?: string;
    role?: string;
    onDelete?: (nodeId: string) => void;
    [key: string]: unknown;
}

const AgentNode = memo(({ id, data }: NodeProps) => {
    const d = data as AgentNodeData;
    const initial = (d.label || "A")[0].toUpperCase();

    return (
        <div className="agent-node">
            <Handle
                type="target"
                position={Position.Left}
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
                <X size={12} />
            </button>

            <div className="agent-node-avatar">{initial}</div>
            <div className="agent-node-info">
                <div className="agent-node-name">{d.label}</div>
                {d.role && <div className="agent-node-role">{d.role}</div>}
                {d.description && !d.role && (
                    <div className="agent-node-desc">{d.description}</div>
                )}
            </div>

            <Handle
                type="source"
                position={Position.Right}
                id="source"
                isConnectable={true}
                className="agent-node-handle agent-node-handle-source"
            />
        </div>
    );
});

AgentNode.displayName = "AgentNode";
export default AgentNode;
