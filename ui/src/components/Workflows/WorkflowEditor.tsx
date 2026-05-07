import React, { useCallback, useState, useRef } from "react";
import {
  ReactFlow,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Node,
  Edge,
  MiniMap,
  Panel,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Plus,
  Trash2,
  Save,
  Play,
  RotateCcw,
} from "lucide-react";
import toast from "react-hot-toast";
import { nodeTypes, WorkflowNode } from "./WorkflowNodes";
import { WorkflowDefinition, updateWorkflow, runWorkflow } from "../../api/workflows";
import "./WorkflowEditor.css";

interface WorkflowEditorProps {
  workflowId: number;
  definition: WorkflowDefinition;
  onSave?: (definition: WorkflowDefinition) => void;
  onRun?: () => void;
  readOnly?: boolean;
}

export const WorkflowEditor: React.FC<WorkflowEditorProps> = ({
  workflowId,
  definition,
  onSave,
  onRun,
  readOnly = false,
}) => {
  const [nodes, setNodes, onNodesChange] = useNodesState(definition.nodes || []);
  const [edges, setEdges, onEdgesChange] = useEdgesState(definition.edges || []);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!readOnly) {
        setEdges((eds) => addEdge(connection, eds));
      }
    },
    [readOnly, setEdges]
  );

  const onNodeClick = useCallback((_: any, node: Node) => {
    setSelectedNode(node);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  const addNode = (type: "Trigger" | "Agent" | "Condition" | "End") => {
    if (readOnly) return;

    const typeCount = nodes.filter((node) => node.type === type).length + 1;
    const newNode: Node = {
      id: `${type}-${Date.now()}`,
      type,
      position: { x: 220 + nodes.length * 42, y: 120 + nodes.length * 34 },
      data: { label: typeCount > 1 ? `${type} ${typeCount}` : type },
    };
    setNodes((nds) => [...nds, newNode]);
    toast.success(`${type} node ajouté`);
  };

  const deleteSelectedNode = () => {
    if (!selectedNode || readOnly) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
    setEdges((eds) =>
      eds.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id)
    );
    setSelectedNode(null);
    toast.success("Node supprimé");
  };

  const handleSave = async () => {
    if (readOnly) return;
    setIsSaving(true);
    try {
      const newDefinition: WorkflowDefinition = { nodes, edges };
      await updateWorkflow(workflowId, { definition: newDefinition });
      onSave?.(newDefinition);
      toast.success("Workflow sauvegardé");
    } catch (error: any) {
      toast.error(error?.response?.data?.detail || "Erreur lors de la sauvegarde");
    } finally {
      setIsSaving(false);
    }
  };

  const handleRun = async () => {
    setIsRunning(true);
    try {
      const run = await runWorkflow(workflowId);
      onRun?.();
      toast.success(`Workflow lancé (Run #${run.id})`);
    } catch (error: any) {
      toast.error(error?.response?.data?.detail || "Erreur lors du lancement");
    } finally {
      setIsRunning(false);
    }
  };

  const resetView = () => {
    // Reset view to fit all nodes
    const canvas = reactFlowWrapper.current?.querySelector(".react-flow__viewport");
    if (canvas) {
      (canvas as any).style.transform = "translate(0, 0) scale(1)";
    }
  };

  return (
    <div className="workflow-editor" ref={reactFlowWrapper}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        fitView
        defaultEdgeOptions={{
          animated: true,
          style: { stroke: "#64748B", strokeWidth: 2.5 },
        }}
        connectionLineStyle={{ stroke: "var(--brand-primary, #DB2F9A)", strokeWidth: 2.5 }}
      >
        <Background color="#CBD5E1" gap={28} size={1.4} />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable />

        {/* Toolbar - Top Left */}
        <Panel position="top-left" className="workflow-toolbar">
          <div className="toolbar-group">
            <h3 className="toolbar-title">Ajouter</h3>
            <div className="toolbar-buttons">
              {!readOnly && (
                <>
                  <button
                    onClick={() => addNode("Trigger")}
                    className="toolbar-btn trigger"
                    title="Ajouter un Trigger"
                  >
                    <Plus size={16} />
                    <span>Trigger</span>
                  </button>
                  <button
                    onClick={() => addNode("Agent")}
                    className="toolbar-btn agent"
                    title="Ajouter un Agent"
                  >
                    <Plus size={16} />
                    <span>Agent</span>
                  </button>
                  <button
                    onClick={() => addNode("Condition")}
                    className="toolbar-btn condition"
                    title="Ajouter une Condition"
                  >
                    <Plus size={16} />
                    <span>Condition</span>
                  </button>
                  <button
                    onClick={() => addNode("End")}
                    className="toolbar-btn end"
                    title="Ajouter un End"
                  >
                    <Plus size={16} />
                    <span>End</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </Panel>

        {/* Toolbar - Top Right */}
        <Panel position="top-right" className="workflow-actions">
          <div className="workflow-summary" aria-label="Résumé du workflow">
            <span>{nodes.length} nodes</span>
            <span>{edges.length} liens</span>
          </div>
          <div className="action-buttons">
            {!readOnly && (
              <>
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="action-btn save"
                  title="Sauvegarder le workflow"
                >
                  <Save size={18} />
                  <span>{isSaving ? "Sauvegarde..." : "Sauvegarder"}</span>
                </button>
                <button
                  onClick={deleteSelectedNode}
                  disabled={!selectedNode}
                  className="action-btn delete"
                  title="Supprimer le node sélectionné"
                >
                  <Trash2 size={18} />
                  <span>Supprimer</span>
                </button>
              </>
            )}
            <button
              onClick={handleRun}
              disabled={isRunning}
              className="action-btn run"
              title="Lancer le workflow"
            >
              <Play size={18} />
              <span>{isRunning ? "Lancement..." : "Lancer"}</span>
            </button>
            <button
              onClick={resetView}
              className="action-btn reset"
              title="Réinitialiser la vue"
            >
              <RotateCcw size={18} />
              <span>Réinitialiser</span>
            </button>
          </div>
        </Panel>

        {/* Properties Panel - Right */}
        {selectedNode && (
          <Panel position="bottom-right" className="properties-panel">
            <div className="properties-header">
              <h4>Propriétés du Node</h4>
              <button
                onClick={() => setSelectedNode(null)}
                className="close-btn"
                title="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="properties-content">
              <div className="property-group">
                <label>ID</label>
                <input
                  type="text"
                  value={selectedNode.id}
                  disabled
                  className="property-input"
                />
              </div>
              <div className="property-group">
                <label>Type</label>
                <input
                  type="text"
                  value={selectedNode.type}
                  disabled
                  className="property-input"
                />
              </div>
              <div className="property-group">
                <label>Label</label>
                <input
                  type="text"
                  value={selectedNode.data.label || ""}
                  onChange={(e) => {
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              data: { ...n.data, label: e.target.value },
                            }
                          : n
                      )
                    );
                    setSelectedNode({
                      ...selectedNode,
                      data: { ...selectedNode.data, label: e.target.value },
                    });
                  }}
                  className="property-input"
                  disabled={readOnly}
                />
              </div>
              <div className="property-group">
                <label>Position X</label>
                <input
                  type="number"
                  value={Math.round(selectedNode.position.x)}
                  onChange={(e) => {
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              position: {
                                ...n.position,
                                x: parseInt(e.target.value),
                              },
                            }
                          : n
                      )
                    );
                  }}
                  className="property-input"
                  disabled={readOnly}
                />
              </div>
              <div className="property-group">
                <label>Position Y</label>
                <input
                  type="number"
                  value={Math.round(selectedNode.position.y)}
                  onChange={(e) => {
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              position: {
                                ...n.position,
                                y: parseInt(e.target.value),
                              },
                            }
                          : n
                      )
                    );
                  }}
                  className="property-input"
                  disabled={readOnly}
                />
              </div>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
};
