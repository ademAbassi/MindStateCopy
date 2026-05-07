import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Plus,
  Edit2,
  Trash2,
  Play,
  Eye,
  Clock,
  CheckCircle,
  AlertCircle,
  Loader,
} from "lucide-react";
import {
  listWorkflows,
  deleteWorkflow,
  createWorkflow,
  AutomationWorkflow,
  listWorkflowRuns,
  WorkflowRun,
} from "../../api/workflows";
import { WorkflowEditor } from "./WorkflowEditor";
import "./WorkflowsPage.css";

type Tab = "list" | "editor" | "runs";

interface WorkflowsPageProps {
  onNavigate?: (path: string) => void;
}

export const WorkflowsPage: React.FC<WorkflowsPageProps> = ({ onNavigate }) => {
  const [tab, setTab] = useState<Tab>("list");
  const [selectedWorkflow, setSelectedWorkflow] = useState<AutomationWorkflow | null>(null);
  const [selectedWorkflowRuns, setSelectedWorkflowRuns] = useState<WorkflowRun[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [newWorkflowName, setNewWorkflowName] = useState("");
  const queryClient = useQueryClient();

  // Fetch workflows
  const { data: workflows = [], isLoading } = useQuery({
    queryKey: ["workflows"],
    queryFn: listWorkflows,
  });

  // Fetch runs for selected workflow
  useEffect(() => {
    if (selectedWorkflow && tab === "runs") {
      listWorkflowRuns(selectedWorkflow.id, 25)
        .then(setSelectedWorkflowRuns)
        .catch((err) => toast.error("Erreur lors du chargement des runs"));
    }
  }, [selectedWorkflow, tab]);

  // Delete workflow mutation
  const deleteWorkflowMutation = useMutation({
    mutationFn: deleteWorkflow,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
      toast.success("Workflow supprimé");
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || "Erreur lors de la suppression");
    },
  });

  // Create workflow mutation
  const createWorkflowMutation = useMutation({
    mutationFn: createWorkflow,
    onSuccess: (newWorkflow) => {
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
      setSelectedWorkflow(newWorkflow);
      setTab("editor");
      setIsCreating(false);
      setNewWorkflowName("");
      toast.success("Workflow créé");
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || "Erreur lors de la création");
    },
  });

  const handleCreateWorkflow = () => {
    if (!newWorkflowName.trim()) {
      toast.error("Veuillez entrer un nom");
      return;
    }
    createWorkflowMutation.mutate({
      name: newWorkflowName,
      description: "",
      definition: { nodes: [], edges: [] },
    });
  };

  const handleDeleteWorkflow = (id: number) => {
    if (confirm("Êtes-vous sûr de vouloir supprimer ce workflow ?")) {
      deleteWorkflowMutation.mutate(id);
    }
  };

  const handleEditWorkflow = (workflow: AutomationWorkflow) => {
    setSelectedWorkflow(workflow);
    setTab("editor");
  };

  const handleViewRuns = (workflow: AutomationWorkflow) => {
    setSelectedWorkflow(workflow);
    setTab("runs");
  };

  return (
    <div className="workflows-page">
      {/* Header */}
      <div className="workflows-header">
        <div className="header-content">
          <h1>Workflows</h1>
          <p className="subtitle">Créez et gérez vos workflows d'automatisation visuels</p>
        </div>
        {tab === "list" && (
          <button
            onClick={() => setIsCreating(true)}
            className="btn btn-primary"
          >
            <Plus size={18} />
            <span>Nouveau Workflow</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="workflows-tabs">
        <button
          onClick={() => setTab("list")}
          className={`tab ${tab === "list" ? "active" : ""}`}
        >
          Liste des Workflows
        </button>
        {selectedWorkflow && (
          <>
            <button
              onClick={() => setTab("editor")}
              className={`tab ${tab === "editor" ? "active" : ""}`}
            >
              Éditeur : {selectedWorkflow.name}
            </button>
            <button
              onClick={() => setTab("runs")}
              className={`tab ${tab === "runs" ? "active" : ""}`}
            >
              Runs : {selectedWorkflow.name}
            </button>
          </>
        )}
      </div>

      {/* Content */}
      <div className="workflows-content">
        {/* List Tab */}
        {tab === "list" && (
          <div className="list-container">
            {/* Create Dialog */}
            {isCreating && (
              <div className="modal-overlay" onClick={() => setIsCreating(false)}>
                <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                  <h3>Créer un nouveau workflow</h3>
                  <input
                    type="text"
                    placeholder="Nom du workflow"
                    value={newWorkflowName}
                    onChange={(e) => setNewWorkflowName(e.target.value)}
                    className="modal-input"
                    autoFocus
                  />
                  <div className="modal-actions">
                    <button
                      onClick={() => setIsCreating(false)}
                      className="btn btn-secondary"
                    >
                      Annuler
                    </button>
                    <button
                      onClick={handleCreateWorkflow}
                      disabled={createWorkflowMutation.isPending}
                      className="btn btn-primary"
                    >
                      {createWorkflowMutation.isPending ? "Création..." : "Créer"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Workflows List */}
            {isLoading ? (
              <div className="loading-state">
                <Loader size={32} className="spinner" />
                <p>Chargement des workflows...</p>
              </div>
            ) : workflows.length === 0 ? (
              <div className="empty-state">
                <p>Aucun workflow créé</p>
                <button
                  onClick={() => setIsCreating(true)}
                  className="btn btn-primary"
                >
                  <Plus size={18} />
                  <span>Créer le premier workflow</span>
                </button>
              </div>
            ) : (
              <div className="workflows-grid">
                {workflows.map((workflow) => (
                  <div key={workflow.id} className="workflow-card">
                    <div className="card-header">
                      <h3>{workflow.name}</h3>
                      <div className="card-badge">
                        {workflow.enabled ? (
                          <span className="badge enabled">Activé</span>
                        ) : (
                          <span className="badge disabled">Désactivé</span>
                        )}
                      </div>
                    </div>

                    {workflow.description && (
                      <p className="card-description">{workflow.description}</p>
                    )}

                    <div className="card-stats">
                      <div className="stat">
                        <span className="stat-label">Runs</span>
                        <span className="stat-value">{workflow.run_count}</span>
                      </div>
                      {workflow.last_run_at && (
                        <div className="stat">
                          <span className="stat-label">Dernier run</span>
                          <span className="stat-value">
                            {new Date(workflow.last_run_at).toLocaleDateString("fr-FR")}
                          </span>
                        </div>
                      )}
                      {workflow.last_status && (
                        <div className="stat">
                          <span className="stat-label">Statut</span>
                          <span className={`stat-value ${workflow.last_status}`}>
                            {workflow.last_status === "success" ? "✓ Succès" : "✗ Erreur"}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="card-actions">
                      <button
                        onClick={() => handleEditWorkflow(workflow)}
                        className="action-btn edit"
                        title="Éditer le workflow"
                      >
                        <Edit2 size={16} />
                        <span>Éditer</span>
                      </button>
                      <button
                        onClick={() => handleViewRuns(workflow)}
                        className="action-btn runs"
                        title="Voir les runs"
                      >
                        <Clock size={16} />
                        <span>Runs</span>
                      </button>
                      <button
                        onClick={() => handleDeleteWorkflow(workflow.id)}
                        disabled={deleteWorkflowMutation.isPending}
                        className="action-btn delete"
                        title="Supprimer le workflow"
                      >
                        <Trash2 size={16} />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Editor Tab */}
        {tab === "editor" && selectedWorkflow && (
          <div className="editor-container">
            <WorkflowEditor
              workflowId={selectedWorkflow.id}
              definition={selectedWorkflow.definition}
              onSave={() => {
                queryClient.invalidateQueries({ queryKey: ["workflows"] });
              }}
              onRun={() => {
                queryClient.invalidateQueries({ queryKey: ["workflows"] });
              }}
            />
          </div>
        )}

        {/* Runs Tab */}
        {tab === "runs" && selectedWorkflow && (
          <div className="runs-container">
            <div className="runs-header">
              <h3>Historique des runs : {selectedWorkflow.name}</h3>
              <span className="runs-count">
                {selectedWorkflowRuns.length} run(s) affichés
              </span>
            </div>

            {selectedWorkflowRuns.length === 0 ? (
              <div className="empty-state">
                <p>Aucun run pour ce workflow</p>
              </div>
            ) : (
              <div className="runs-list">
                {selectedWorkflowRuns.map((run) => (
                  <div key={run.id} className={`run-item ${run.status}`}>
                    <div className="run-header">
                      <div className="run-status">
                        {run.status === "success" && (
                          <CheckCircle size={20} className="icon success" />
                        )}
                        {run.status === "error" && (
                          <AlertCircle size={20} className="icon error" />
                        )}
                        {run.status === "running" && (
                          <Loader size={20} className="icon running spinner" />
                        )}
                        <span className="status-text">{run.status}</span>
                      </div>
                      <span className="run-time">
                        {new Date(run.started_at).toLocaleString("fr-FR")}
                      </span>
                    </div>

                    {run.error && (
                      <div className="run-error">
                        <strong>Erreur :</strong> {run.error}
                      </div>
                    )}

                    {run.trace && run.trace.length > 0 && (
                      <div className="run-trace">
                        <div className="trace-title">Trace d'exécution</div>
                        <div className="trace-nodes">
                          {run.trace.map((node, idx) => (
                            <div key={idx} className={`trace-node ${node.status}`}>
                              <span className="node-label">{node.label}</span>
                              <span className="node-status">{node.status}</span>
                              {node.ms && <span className="node-time">{node.ms}ms</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {run.finished_at && (
                      <div className="run-duration">
                        Durée :{" "}
                        {Math.round(
                          (new Date(run.finished_at).getTime() -
                            new Date(run.started_at).getTime()) /
                            1000
                        )}
                        s
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
