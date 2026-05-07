import React from "react";
import { Handle, Position, NodeProps } from "@xyflow/react";
import { Zap, Cpu, GitBranch, Flag } from "lucide-react";
import "./WorkflowNodes.css";

/**
 * Composants des nodes personnalisés pour le canvas React Flow
 * Types : Trigger, Agent, Condition, End
 */

const nodeStyles = {
  trigger: {
    background: "#10B981",
    border: "2px solid #059669",
    color: "#fff",
  },
  agent: {
    background: "#3B82F6",
    border: "2px solid #1D4ED8",
    color: "#fff",
  },
  condition: {
    background: "#F59E0B",
    border: "2px solid #D97706",
    color: "#fff",
  },
  end: {
    background: "#EF4444",
    border: "2px solid #DC2626",
    color: "#fff",
  },
};

interface TriggerNodeData {
  label?: string;
  triggerType?: string;
}

export const TriggerNode: React.FC<NodeProps<TriggerNodeData>> = ({
  data,
  selected,
}) => {
  return (
    <div
      className={`workflow-node trigger-node ${selected ? "selected" : ""}`}
      style={nodeStyles.trigger}
    >
      <Handle type="output" position={Position.Bottom} />
      <div className="node-icon">
        <Zap size={20} />
      </div>
      <div className="node-content">
        <div className="node-label">{data.label || "Trigger"}</div>
        {data.triggerType && (
          <div className="node-meta">{data.triggerType}</div>
        )}
      </div>
    </div>
  );
};

interface AgentNodeData {
  label?: string;
  agentId?: number;
  agentName?: string;
  prompt?: string;
}

export const AgentNode: React.FC<NodeProps<AgentNodeData>> = ({
  data,
  selected,
}) => {
  return (
    <div
      className={`workflow-node agent-node ${selected ? "selected" : ""}`}
      style={nodeStyles.agent}
    >
      <Handle type="input" position={Position.Top} />
      <Handle type="output" position={Position.Bottom} />
      <div className="node-icon">
        <Cpu size={20} />
      </div>
      <div className="node-content">
        <div className="node-label">{data.label || "Agent"}</div>
        {data.agentName && <div className="node-meta">{data.agentName}</div>}
      </div>
    </div>
  );
};

interface ConditionNodeData {
  label?: string;
  condition?: string;
  operator?: string;
  value?: string;
}

export const ConditionNode: React.FC<NodeProps<ConditionNodeData>> = ({
  data,
  selected,
}) => {
  return (
    <div
      className={`workflow-node condition-node ${selected ? "selected" : ""}`}
      style={nodeStyles.condition}
    >
      <Handle type="input" position={Position.Top} />
      <Handle type="output" position={Position.Bottom} id="true" />
      <Handle type="output" position={Position.Right} id="false" />
      <div className="node-icon">
        <GitBranch size={20} />
      </div>
      <div className="node-content">
        <div className="node-label">{data.label || "Condition"}</div>
        {data.operator && (
          <div className="node-meta">
            {data.operator} {data.value && `"${data.value}"`}
          </div>
        )}
      </div>
    </div>
  );
};

interface EndNodeData {
  label?: string;
  actionType?: string;
}

export const EndNode: React.FC<NodeProps<EndNodeData>> = ({
  data,
  selected,
}) => {
  return (
    <div
      className={`workflow-node end-node ${selected ? "selected" : ""}`}
      style={nodeStyles.end}
    >
      <Handle type="input" position={Position.Top} />
      <div className="node-icon">
        <Flag size={20} />
      </div>
      <div className="node-content">
        <div className="node-label">{data.label || "End"}</div>
        {data.actionType && <div className="node-meta">{data.actionType}</div>}
      </div>
    </div>
  );
};

/**
 * Registre des types de nodes pour React Flow
 */
export const nodeTypes = {
  Trigger: TriggerNode,
  Agent: AgentNode,
  Condition: ConditionNode,
  End: EndNode,
};
