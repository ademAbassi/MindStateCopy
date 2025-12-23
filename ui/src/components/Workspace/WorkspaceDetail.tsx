// src/components/Workspaces/WorkspaceDetail.tsx
import React, { useEffect, useState, useRef, ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate } from "react-router-dom";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Workspace, AgentConfig } from "../../types";
import { listWorkspaces, listWorkspaceFiles, uploadWorkspaceFile, deleteWorkspaceFile, downloadWorkspaceFile, WorkspaceFile, updateWorkspace, deleteWorkspace } from "../../api/workspaces";
import { getAgentsByUser, createAgent, updateAgent, deleteAgent } from "../../api/agents";
import toast from "react-hot-toast";
import { IconX, IconPencil, IconTrash, IconDotsVertical } from "@tabler/icons-react";

interface Agent { id: string; name: string; description: string; basePrompt: string; temperature: number; clientId: string; workspaceId: string; }

const BackIcon = () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M15 18L9 12L15 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>);
const UploadIcon = () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><polyline points="17,8 12,3 7,8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><line x1="12" y1="3" x2="12" y2="15" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>);
const PDFIcon = () => (<svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect x="4" y="0" width="32" height="40" rx="2" fill="#DC2626"/><path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#FECACA" fillOpacity="0.3"/><text x="20" y="28" textAnchor="middle" fill="white" fontSize="8" fontWeight="600" fontFamily="Inter">PDF</text></svg>);
const ImageFileIcon = () => (<svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect x="4" y="0" width="32" height="40" rx="2" fill="#7C3AED"/><path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#DDD6FE" fillOpacity="0.3"/><circle cx="15" cy="18" r="3" fill="white" fillOpacity="0.8"/><path d="M10 32L16 24L20 28L26 20L30 32H10Z" fill="white" fillOpacity="0.8"/></svg>);
const DocIcon = () => (<svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect x="4" y="0" width="32" height="40" rx="2" fill="#2563EB"/><path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#BFDBFE" fillOpacity="0.3"/><rect x="10" y="18" width="20" height="2" rx="1" fill="white" fillOpacity="0.8"/><rect x="10" y="24" width="16" height="2" rx="1" fill="white" fillOpacity="0.8"/><rect x="10" y="30" width="12" height="2" rx="1" fill="white" fillOpacity="0.8"/></svg>);
const FileIcon = () => (<svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect x="4" y="0" width="32" height="40" rx="2" fill="#6B7280"/><path d="M24 0L36 12H26C24.8954 12 24 11.1046 24 10V0Z" fill="#D1D5DB" fillOpacity="0.3"/><rect x="10" y="18" width="20" height="2" rx="1" fill="white" fillOpacity="0.8"/><rect x="10" y="24" width="16" height="2" rx="1" fill="white" fillOpacity="0.8"/></svg>);

const EmptyDocIcon = () => (
    <svg 
        xmlns="http://www.w3.org/2000/svg" 
        width="50" 
        height="48" 
        viewBox="0 0 50 48" 
        fill="none"
        style={{ width: '56px', height: '56px' }} // Garder la même taille que l'ancienne
    >
        <path 
            d="M25 0C25.663 0.000141594 26.2988 0.263627 26.7675 0.7325L31.0375 5H42.5C44.413 4.99989 46.2538 5.73081 47.6456 7.04321C49.0375 8.35561 49.8753 10.1503 49.9875 12.06L50 12.5V30C50 31.9891 49.2098 33.8968 47.8033 35.3033C46.3968 36.7098 44.4891 37.5 42.5 37.5H40V40C40 41.9891 39.2098 43.8968 37.8033 45.3033C36.3968 46.7098 34.4891 47.5 32.5 47.5H7.5C5.51088 47.5 3.60322 46.7098 2.1967 45.3033C0.790177 43.8968 0 41.9891 0 40V17.5C0 15.5109 0.790177 13.6032 2.1967 12.1967C3.60322 10.7902 5.51088 10 7.5 10H10V7.5C10 5.51088 10.7902 3.60322 12.1967 2.1967C13.6032 0.790177 15.5109 0 17.5 0H25ZM10 15H7.5C6.83696 15 6.20107 15.2634 5.73223 15.7322C5.26339 16.2011 5 16.837 5 17.5V40C5 40.663 5.26339 41.2989 5.73223 41.7678C6.20107 42.2366 6.83696 42.5 7.5 42.5H32.5C33.163 42.5 33.7989 42.2366 34.2678 41.7678C34.7366 41.2989 35 40.663 35 40V37.5H17.5C15.5109 37.5 13.6032 36.7098 12.1967 35.3033C10.7902 33.8968 10 31.9891 10 30V15Z" 
            fill="#CDACFF"
        />
    </svg>
);const DownloadIcon = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>);

const getFileIcon = (contentType: string | undefined, filename: string) => {
    const type = contentType?.toLowerCase() || '';
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (type.includes('pdf') || ext === 'pdf') return <PDFIcon />;
    if (type.includes('image') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return <ImageFileIcon />;
    if (type.includes('word') || ['doc', 'docx'].includes(ext)) return <DocIcon />;
    return <FileIcon />;
};
const formatFileSize = (bytes: number | undefined): string => { if (!bytes) return '—'; if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`; return `${(bytes / (1024 * 1024)).toFixed(2)} MB`; };
const formatDate = (iso: string): string => { try { return new Date(iso).toLocaleDateString('fr-FR'); } catch { return iso; } };

interface AgentModalProps { isOpen: boolean; onClose: () => void; workspaceId: string; workspaceName: string; userId: string; onAgentCreated: (agent: Agent) => void; onAgentUpdated: (agent: Agent) => void; editingAgent: Agent | null; }

const AgentModal: React.FC<AgentModalProps> = ({ isOpen, onClose, workspaceId, workspaceName, userId, onAgentCreated, onAgentUpdated, editingAgent }) => {
    const [agent, setAgent] = useState<AgentConfig>({ name: "", description: "", basePrompt: "", temperature: 0.7, clientId: "mindstate", workspaceId });
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (editingAgent) setAgent({ name: editingAgent.name, description: editingAgent.description, basePrompt: editingAgent.basePrompt, temperature: editingAgent.temperature, clientId: editingAgent.clientId, workspaceId: editingAgent.workspaceId });
        else setAgent({ name: "", description: "", basePrompt: "", temperature: 0.7, clientId: "mindstate", workspaceId });
    }, [editingAgent, workspaceId, isOpen]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const { name, value } = e.target; setAgent(prev => ({ ...prev, [name]: name === "temperature" ? parseFloat(value) : value })); };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault(); setIsSubmitting(true);
        try {
            if (editingAgent) { const updated = await updateAgent(Number(editingAgent.id), { name: agent.name, description: agent.description, base_prompt: agent.basePrompt, temperature: agent.temperature, client_id: agent.clientId, workspace_id: agent.workspaceId }); toast.success("Agent modifié !"); onAgentUpdated({ ...editingAgent, ...updated }); }
            else { const res = await createAgent({ ...agent, userId }); toast.success("Agent créé !"); onAgentCreated(res); }
            onClose();
        } catch (err: any) { toast.error(err?.message || "Erreur"); } finally { setIsSubmitting(false); }
    };

    if (!isOpen) return null;
    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.4)' }} onClick={onClose}>
            <div style={{ width: 480, maxHeight: '90vh', overflowY: 'auto', padding: '20px 24px', background: '#fff', boxShadow: '0px 0px 20px rgba(0,0,0,0.1)', borderRadius: 16, border: '1px solid #D9D9D9' }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                    <span style={{ color: '#262626', fontSize: 24, fontWeight: 600, fontFamily: 'Inter' }}>{editingAgent ? "Modifier l'agent" : "Créer un agent"}</span>
                    <button style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 4 }} onClick={onClose}><IconX style={{ color: '#D6D3D1' }} stroke={1.5} /></button>
                </div>
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Nom de l'agent <span style={{ color: '#F87171' }}>*</span></label>
                        <input type="text" name="name" placeholder="Entrer le nom de l'agent" value={agent.name} onChange={handleChange} required style={{ width: '100%', height: 44, padding: '0 12px', background: '#fff', borderRadius: 12, border: '1px solid #D9D9D9', fontSize: 14, color: '#262626', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Description</label>
                        <textarea name="description" placeholder="Entrer la description" value={agent.description} onChange={handleChange} rows={2} style={{ width: '100%', padding: 12, background: '#fff', borderRadius: 12, border: '1px solid #D9D9D9', fontSize: 14, color: '#262626', resize: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Invite du système de base <span style={{ color: '#F87171' }}>*</span></label>
                        <textarea name="basePrompt" placeholder="Entrer l'invite" value={agent.basePrompt} onChange={handleChange} required rows={2} style={{ width: '100%', padding: 12, background: '#fff', borderRadius: 12, border: '1px solid #D9D9D9', fontSize: 14, color: '#262626', resize: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Espace de travail</label>
                        <div style={{ width: '100%', height: 44, padding: '0 12px', background: '#FAFAFA', borderRadius: 12, border: '1px solid #D9D9D9', fontSize: 14, color: '#A3A3A3', display: 'flex', alignItems: 'center', boxSizing: 'border-box' }}>{workspaceName || "Espace"}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Créativité</span><span style={{ color: '#262626', fontSize: 14, fontWeight: 500 }}>{agent.temperature.toFixed(1)}</span></div>
                        <div style={{ position: 'relative', height: 20 }}>
                            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 20, background: '#f5f5f5', borderRadius: 9999, overflow: 'hidden' }}><div style={{ height: '100%', width: `${agent.temperature * 100}%`, background: '#7C3AED', borderRadius: '9999px 0 0 9999px' }} /></div>
                            <input type="range" min="0" max="1" step="0.1" name="temperature" value={agent.temperature} onChange={handleChange} style={{ position: 'absolute', top: -6, left: 0, width: '100%', height: 32, WebkitAppearance: 'none', appearance: 'none', background: 'transparent', cursor: 'pointer' }} />
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                        <button type="button" onClick={onClose} style={{ flex: 1, padding: '12px 8px', background: '#FAFAFA', borderRadius: 12, border: '1px solid #D9D9D9', color: '#52525B', fontSize: 16, fontWeight: 500, cursor: 'pointer' }}>Annuler</button>
                        <button type="submit" disabled={isSubmitting || !agent.name.trim() || !agent.basePrompt.trim()} style={{ flex: 1, padding: '12px 16px', background: '#7C3AED', borderRadius: 12, border: 'none', color: '#fff', fontSize: 16, fontWeight: 500, cursor: 'pointer', opacity: isSubmitting ? 0.5 : 1 }}>{isSubmitting ? "En cours..." : (editingAgent ? "Modifier" : "Créer")}</button>
                    </div>
                </form>
            </div>
        </div>, document.body
    );
};

interface WorkspaceModalProps { isOpen: boolean; onClose: () => void; workspace: Workspace | null; userId: string; onWorkspaceUpdated: (w: Workspace) => void; }
const WorkspaceEditModal: React.FC<WorkspaceModalProps> = ({ isOpen, onClose, workspace, userId, onWorkspaceUpdated }) => {
    const [form, setForm] = useState({ name: "", description: "" });
    const [isSubmitting, setIsSubmitting] = useState(false);
    useEffect(() => { if (workspace) setForm({ name: workspace.name, description: workspace.description || "" }); }, [workspace, isOpen]);
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault(); if (!workspace) return; setIsSubmitting(true);
        try { const updated = await updateWorkspace(workspace.id, { name: form.name, description: form.description, user_id: userId }); toast.success("Espace modifié !"); onWorkspaceUpdated(updated); onClose(); }
        catch (err: any) { toast.error(err.message || "Erreur"); } finally { setIsSubmitting(false); }
    };
    if (!isOpen || !workspace) return null;
    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.4)' }} onClick={onClose}>
            <div style={{ width: 480, padding: '20px 24px', background: '#fff', boxShadow: '0px 0px 20px rgba(0,0,0,0.1)', borderRadius: 16, border: '1px solid #D9D9D9' }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                    <span style={{ color: '#262626', fontSize: 24, fontWeight: 600, fontFamily: 'Inter' }}>Modifier l'espace</span>
                    <button style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 4 }} onClick={onClose}><IconX style={{ color: '#D6D3D1' }} stroke={1.5} /></button>
                </div>
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Nom <span style={{ color: '#F87171' }}>*</span></label>
                        <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required style={{ width: '100%', height: 44, padding: '0 12px', background: '#fff', borderRadius: 12, border: '1px solid #D9D9D9', fontSize: 14, color: '#262626', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ color: '#52525B', fontSize: 14, fontWeight: 500 }}>Description</label>
                        <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={4} style={{ width: '100%', padding: 12, background: '#fff', borderRadius: 12, border: '1px solid #D9D9D9', fontSize: 14, color: '#262626', resize: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                        <button type="button" onClick={onClose} style={{ flex: 1, padding: '12px 8px', background: '#FAFAFA', borderRadius: 12, border: '1px solid #D9D9D9', color: '#52525B', fontSize: 16, fontWeight: 500, cursor: 'pointer' }}>Annuler</button>
                        <button type="submit" disabled={isSubmitting || !form.name.trim()} style={{ flex: 1, padding: '12px 16px', background: '#7C3AED', borderRadius: 12, border: 'none', color: '#fff', fontSize: 16, fontWeight: 500, cursor: 'pointer', opacity: isSubmitting ? 0.5 : 1 }}>{isSubmitting ? "..." : "Modifier"}</button>
                    </div>
                </form>
            </div>
        </div>, document.body
    );
};

interface DeleteModalProps { isOpen: boolean; title: string; message: string; onClose: () => void; onConfirm: () => void; }
const DeleteModal: React.FC<DeleteModalProps> = ({ isOpen, title, message, onClose, onConfirm }) => {
    if (!isOpen) return null;
    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.4)' }} onClick={onClose}>
            <div style={{ width: 400, padding: 24, background: '#a9a5a5ff', borderRadius: 16, boxShadow: '0px 0px 20px rgba(0,0,0,0.1)' }} onClick={e => e.stopPropagation()}>
                <h3 style={{ color: '#262626', fontSize: 18, fontWeight: 600, margin: '0 0 12px 0' }}>{title}</h3>
                <p style={{ color: '#52525B', fontSize: 14, margin: '0 0 24px 0' }}>{message}</p>
                <div style={{ display: 'flex', gap: 12 }}>
                    <button onClick={onClose} style={{ flex: 1, padding: 12, background: '#FAFAFA', borderRadius: 12, border: '1px solid #D9D9D9', color: '#52525B', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>Annuler</button>
                    <button onClick={onConfirm} style={{ flex: 1, padding: 12, background: '#DC2626', borderRadius: 12, border: 'none', color: '#fff', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>Supprimer</button>
                </div>
            </div>
        </div>, document.body
    );
};

const WorkspaceDetail: React.FC = () => {
    const { workspaceId } = useParams<{ workspaceId: string }>();
    const navigate = useNavigate();
    const { userId, isAuthenticated } = useKeycloakUser();
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [files, setFiles] = useState<WorkspaceFile[]>([]);
    const [agents, setAgents] = useState<Agent[]>([]);
    const [loadingWs, setLoadingWs] = useState(true);
    const [loadingFiles, setLoadingFiles] = useState(true);
    const [loadingAgents, setLoadingAgents] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [fileCount, setFileCount] = useState(0);
    const [agentCount, setAgentCount] = useState(0);
    const [openFileMenuId, setOpenFileMenuId] = useState<string | null>(null);
    const [openAgentMenuId, setOpenAgentMenuId] = useState<string | null>(null);
    const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
    const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
    const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
    const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ type: 'workspace' | 'agent'; id: string; name: string } | null>(null);

    useEffect(() => { const h = () => { setOpenFileMenuId(null); setOpenAgentMenuId(null); setWorkspaceMenuOpen(false); }; document.addEventListener("click", h); return () => document.removeEventListener("click", h); }, []);
    useEffect(() => { if (!isAuthenticated || !userId || !workspaceId) return; setLoadingWs(true); listWorkspaces(userId).then(d => { const f = (d.workspaces || []).find((w: Workspace) => w.id === workspaceId); if (!f) setError("Espace introuvable."); else setWorkspace(f); }).catch(e => setError(e.message)).finally(() => setLoadingWs(false)); }, [isAuthenticated, userId, workspaceId]);
    useEffect(() => { if (!workspaceId) return; setLoadingFiles(true); listWorkspaceFiles(workspaceId).then(r => { setFiles(r.files || []); setFileCount(r.count ?? r.files?.length ?? 0); }).catch(console.error).finally(() => setLoadingFiles(false)); }, [workspaceId]);
    useEffect(() => { if (!isAuthenticated || !userId || !workspaceId) return; setLoadingAgents(true); getAgentsByUser(userId, workspaceId).then(r => { setAgents(r.agents || []); setAgentCount(r.count ?? r.agents?.length ?? 0); }).catch(console.error).finally(() => setLoadingAgents(false)); }, [isAuthenticated, userId, workspaceId]);

    const handleTriggerUpload = () => fileInputRef.current?.click();
    const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (!file || !workspaceId) { e.target.value = ""; return; } setUploading(true); try { const nf = await uploadWorkspaceFile(workspaceId, file); setFiles(p => [nf, ...p]); setFileCount(p => p + 1); toast.success("Document ajouté !"); } catch (err: any) { toast.error(err.message || "Erreur"); } finally { setUploading(false); e.target.value = ""; } };
    const handleDeleteFile = async (fileId: string) => { if (!workspaceId) return; setDeletingFileId(fileId); try { await deleteWorkspaceFile(workspaceId, fileId); setFiles(p => p.filter(f => f.id !== fileId)); setFileCount(p => Math.max(p - 1, 0)); toast.success("Supprimé !"); } catch (err: any) { toast.error(err.message || "Erreur"); } finally { setDeletingFileId(null); } };
    const handleDownloadFile = async (file: WorkspaceFile) => { if (!workspaceId) return; try { await downloadWorkspaceFile(workspaceId, file.id, file.filename); } catch (err: any) { toast.error(err.message || "Erreur"); } };
    const handleAgentCreated = (a: Agent) => { setAgents(p => [a, ...p]); setAgentCount(p => p + 1); };
    const handleAgentUpdated = (a: Agent) => { setAgents(p => p.map(x => x.id === a.id ? a : x)); };
    const handleOpenConversation = (id: string) => { navigate("/convers", { state: { agentId: id, workspaceId, prompt: "" } }); };
    const handleEditAgent = (a: Agent) => { setEditingAgent(a); setIsAgentModalOpen(true); setOpenAgentMenuId(null); };
    const handleDeleteAgent = (id: string, name: string) => { setDeleteTarget({ type: 'agent', id, name }); setDeleteModalOpen(true); setOpenAgentMenuId(null); };
    const confirmDelete = async () => { if (!deleteTarget) return; if (deleteTarget.type === 'agent') { try { await deleteAgent(Number(deleteTarget.id)); setAgents(p => p.filter(a => a.id !== deleteTarget.id)); setAgentCount(p => Math.max(p - 1, 0)); toast.success("Agent supprimé !"); } catch { toast.error("Erreur"); } } else { try { await deleteWorkspace(deleteTarget.id); toast.success("Espace supprimé !"); navigate("/workspaces"); } catch { toast.error("Erreur"); } } setDeleteModalOpen(false); setDeleteTarget(null); };
    const handleWorkspaceUpdated = (u: Workspace) => setWorkspace(u);
    const handleDeleteWorkspace = () => { if (!workspace) return; setDeleteTarget({ type: 'workspace', id: workspace.id, name: workspace.name }); setDeleteModalOpen(true); setWorkspaceMenuOpen(false); };

    return (
        <div style={{ width: '100%', minHeight: '100vh', padding: 24, background: '#fff', fontFamily: "'Inter', sans-serif" }}>
            <div style={{ maxWidth: 1617, margin: '0 auto', background: '#fff', borderRadius: 16, border: '1px solid #f4f4f5', padding: 24, display: 'flex', flexDirection: 'column', gap: 32 }}>
                {/* Header */}
                <div style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
                    <button onClick={() => navigate("/workspaces")} style={{ padding: 8, background: '#fff', border: '1px solid #f4f4f5', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a3a3a3' }}><BackIcon /></button>
                    <h1 style={{ fontSize: 30, fontWeight: 600, color: '#000', margin: 0 }}>{loadingWs ? "Chargement..." : workspace?.name || "Projet"}</h1>
                    <div style={{ position: 'relative' }}>
                        <button onClick={e => { e.stopPropagation(); setWorkspaceMenuOpen(!workspaceMenuOpen); }} style={{ width: 32, height: 32, background: 'transparent', border: 'none', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IconDotsVertical style={{ color: '#A3A3A3' }} stroke={2} /></button>
                        {workspaceMenuOpen && <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 4, minWidth: 160, background: '#fff', borderRadius: 12, boxShadow: '0px 0px 20px rgba(0,0,0,0.1)', border: '1px solid #f0f0f0', zIndex: 9999, padding: '4px 0' }} onClick={e => e.stopPropagation()}>
                            <button onClick={() => { setIsWorkspaceModalOpen(true); setWorkspaceMenuOpen(false); }} style={{ width: '100%', padding: '10px 16px', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: '#52525B', cursor: 'pointer' }}><IconPencil size={16} stroke={1.5} /><span style={{ color: '#52525B' }}>Modifier</span></button>
                            <button onClick={handleDeleteWorkspace} style={{ width: '100%', padding: '10px 16px', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: '#DC2626', cursor: 'pointer' }}><IconTrash size={16} stroke={1.5} /><span style={{ color: '#DC2626' }}>Supprimer</span></button>
                        </div>}
                    </div>
                </div>

                {/* Agents */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div><span style={{ fontSize: 20, fontWeight: 500, color: '#262626' }}>Agents </span><span style={{ fontSize: 20, fontWeight: 500, color: '#d6d3d1' }}>({agentCount})</span></div>
                        <button onClick={() => { setEditingAgent(null); setIsAgentModalOpen(true); }} style={{ padding: '12px 16px', background: '#7C3AED', border: 'none', borderRadius: 16, color: '#fff', fontSize: 16, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>Ajouter un agent</button>
                    </div>
                    {loadingAgents ? <div style={{ padding: '24px 12px', background: '#fafafa', borderRadius: 12, border: '1px solid #f4f4f5' }}><div style={{ width: '100%', height: 60, background: 'linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)', backgroundSize: '200% 100%', animation: 'skeleton 1.5s infinite', borderRadius: 8 }} /></div> : agents.length === 0 ? (
                        <div style={{ padding: '24px 12px', background: '#fafafa', borderRadius: 12, border: '1px solid #f4f4f5', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                            <p style={{ fontSize: 18, fontWeight: 500, color: '#52525b', margin: 0 }}>Il n'y a pas d'agents à afficher !</p>
                            <p style={{ fontSize: 16, fontWeight: 500, color: '#a3a3a3', margin: 0 }}><button onClick={() => { setEditingAgent(null); setIsAgentModalOpen(true); }} style={{ background: 'none', border: 'none', padding: 0, color: '#7C3AED', fontSize: 16, fontWeight: 500, textDecoration: 'underline', cursor: 'pointer' }}>Créez votre premier Agent IA</button> et lancez une automatisation</p>
                        </div>
                    ) : (
                        <div style={{ padding: '0 12px', display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                            {agents.map(agent => (
                                <div key={agent.id} style={{ width: 384, padding: 16, background: '#fff', borderRadius: 12, border: '1px solid #f4f4f5', display: 'flex', flexDirection: 'column', gap: 16 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                                            <div style={{ color: '#3f3f46', fontSize: 16, fontWeight: 500 }}>{agent.name}</div>
                                            <div style={{ color: '#a3a3a3', fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{agent.description || "Aucune description"}</div>
                                        </div>
                                        <div style={{ position: 'relative' }}>
                                            <button onClick={e => { e.stopPropagation(); setOpenAgentMenuId(openAgentMenuId === agent.id ? null : agent.id); }} style={{ width: 24, height: 24, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6 }}>
                                                <div style={{ width: 24, height: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', transform: 'rotate(90deg)' }}><div style={{ width: 4, height: 4, borderRadius: '50%', background: '#d6d3d1' }} /><div style={{ width: 4, height: 4, borderRadius: '50%', background: '#d6d3d1' }} /><div style={{ width: 4, height: 4, borderRadius: '50%', background: '#d6d3d1' }} /></div>
                                            </button>
                                            {openAgentMenuId === agent.id && createPortal(
                                                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9998 }} onClick={() => setOpenAgentMenuId(null)}>
                                                    <div style={{ position: 'absolute', top: (document.querySelector(`[data-agent-menu="${agent.id}"]`) as HTMLElement)?.getBoundingClientRect().bottom || 0, left: (document.querySelector(`[data-agent-menu="${agent.id}"]`) as HTMLElement)?.getBoundingClientRect().left || 0, minWidth: 160, background: '#fff', borderRadius: 12, boxShadow: '0px 0px 20px rgba(0,0,0,0.1)', border: '1px solid #f0f0f0', zIndex: 9999, padding: '4px 0' }} onClick={e => e.stopPropagation()}>
                                                        <button onClick={() => handleEditAgent(agent)} style={{ width: '100%', padding: '10px 16px', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: '#52525B', cursor: 'pointer' }}><IconPencil size={16} stroke={1.5} /><span style={{ color: '#52525B' }}>Modifier</span></button>
                                                        <button onClick={() => handleDeleteAgent(agent.id, agent.name)} style={{ width: '100%', padding: '10px 16px', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: '#DC2626', cursor: 'pointer' }}><IconTrash size={16} stroke={1.5} /><span style={{ color: '#DC2626' }}>Supprimer</span></button>
                                                    </div>
                                                </div>, document.body
                                            )}
                                            <div data-agent-menu={agent.id} style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} />
                                        </div>
                                    </div>
                                    <button onClick={() => handleOpenConversation(agent.id)} style={{ padding: '8px 16px', background: '#EDE9FE', border: 'none', borderRadius: 16, color: '#7C3AED', fontSize: 16, fontWeight: 500, cursor: 'pointer' }}>Ouvrir la conversation</button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Documents */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div><span style={{ fontSize: 20, fontWeight: 500, color: '#262626' }}>Documents et médias </span><span style={{ fontSize: 20, fontWeight: 500, color: '#d6d3d1' }}>({fileCount})</span></div>
                        <button onClick={handleTriggerUpload} disabled={uploading} style={{ padding: '12px 16px', background: '#7C3AED', border: 'none', borderRadius: 16, color: '#fff', fontSize: 16, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, opacity: uploading ? 0.6 : 1 }}><UploadIcon /><span>{uploading ? "Téléversement..." : "Ajouter un document"}</span></button>
                        <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileChange} />
                    </div>
                    {loadingFiles ? <div style={{ padding: '24px 12px', background: '#fafafa', borderRadius: 12, border: '1px solid #f4f4f5' }}><div style={{ width: '100%', height: 60, background: 'linear-gradient(90deg, #f4f4f5 25%, #e4e4e7 50%, #f4f4f5 75%)', backgroundSize: '200% 100%', borderRadius: 8 }} /></div> : files.length === 0 ? (
                        <div style={{ padding: '24px 12px', background: '#fafafa', borderRadius: 12, border: '1px solid #f4f4f5', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
                            <EmptyDocIcon />
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                <p style={{ fontSize: 18, fontWeight: 500, color: '#52525b', margin: 0 }}>Il n'y a pas de documents à afficher !</p>
                                <p style={{ fontSize: 16, fontWeight: 500, color: '#a3a3a3', margin: 0 }}>Commencez et <button onClick={handleTriggerUpload} style={{ background: 'none', border: 'none', padding: 0, color: '#7C3AED', fontSize: 16, fontWeight: 500, textDecoration: 'underline', cursor: 'pointer' }}>ajouter votre premier document</button></p>
                            </div>
                        </div>
                    ) : (
                        <div style={{ padding: '0 12px', overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                                <thead><tr>
                                    <th style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #f4f4f5', borderBottom: '1px solid #f4f4f5', borderLeft: '1px solid #f4f4f5', borderTopLeftRadius: 12, fontSize: 14, fontWeight: 500, color: '#52525b', textAlign: 'left', minWidth: 384 }}>Nom</th>
                                    <th style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #f4f4f5', borderBottom: '1px solid #f4f4f5', fontSize: 14, fontWeight: 500, color: '#52525b', textAlign: 'left', width: 192 }}>Ajouté le</th>
                                    <th style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #f4f4f5', borderBottom: '1px solid #f4f4f5', fontSize: 14, fontWeight: 500, color: '#52525b', textAlign: 'left', width: 192 }}>Taille</th>
                                    <th style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #f4f4f5', borderBottom: '1px solid #f4f4f5', borderRight: '1px solid #f4f4f5', borderTopRightRadius: 12, width: 80 }}></th>
                                </tr></thead>
                                <tbody>
                                    {files.map((file, idx) => (
                                        <tr key={file.id}>
                                            <td style={{ padding: '8px 12px', background: '#fff', borderBottom: '1px solid #f4f4f5', borderLeft: '1px solid #f4f4f5', borderBottomLeftRadius: idx === files.length - 1 ? 12 : 0 }}><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{getFileIcon(file.content_type, file.filename)}<span style={{ fontSize: 14, fontWeight: 500, color: '#52525b' }}>{file.filename}</span></div></td>
                                            <td style={{ padding: '8px 12px', background: '#fff', borderBottom: '1px solid #f4f4f5' }}><span style={{ fontSize: 14, fontWeight: 500, color: '#a3a3a3' }}>{formatDate(file.created_at)}</span></td>
                                            <td style={{ padding: '8px 12px', background: '#fff', borderBottom: '1px solid #f4f4f5' }}><span style={{ fontSize: 14, fontWeight: 500, color: '#a3a3a3' }}>{formatFileSize(file.size)}</span></td>
                                            <td style={{ padding: '8px 12px', background: '#fff', borderBottom: '1px solid #f4f4f5', borderRight: '1px solid #f4f4f5', borderBottomRightRadius: idx === files.length - 1 ? 12 : 0, textAlign: 'center' }}>
                                                <div style={{ position: 'relative', display: 'inline-block' }}>
                                                    <button onClick={e => { e.stopPropagation(); setOpenFileMenuId(openFileMenuId === file.id ? null : file.id); }} style={{ width: 24, height: 24, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6 }}>
                                                        <div style={{ width: 24, height: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', transform: 'rotate(90deg)' }}><div style={{ width: 4, height: 4, borderRadius: '50%', background: '#d6d3d1' }} /><div style={{ width: 4, height: 4, borderRadius: '50%', background: '#d6d3d1' }} /><div style={{ width: 4, height: 4, borderRadius: '50%', background: '#d6d3d1' }} /></div>
                                                    </button>
                                                    <div data-file-menu={file.id} style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} />
                                                    {openFileMenuId === file.id && createPortal(
                                                        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9998 }} onClick={() => setOpenFileMenuId(null)}>
                                                            <div style={{ position: 'absolute', top: (document.querySelector(`[data-file-menu="${file.id}"]`) as HTMLElement)?.getBoundingClientRect().bottom || 0, left: ((document.querySelector(`[data-file-menu="${file.id}"]`) as HTMLElement)?.getBoundingClientRect().left || 0) - 140, minWidth: 160, background: '#fff', borderRadius: 12, boxShadow: '0px 0px 20px rgba(0,0,0,0.1)', border: '1px solid #f0f0f0', zIndex: 9999, padding: '4px 0' }} onClick={e => e.stopPropagation()}>
                                                                <button onClick={() => { handleDownloadFile(file); setOpenFileMenuId(null); }} style={{ width: '100%', padding: '10px 16px', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: '#52525B', cursor: 'pointer' }}><DownloadIcon /><span style={{ color: '#52525B' }}>Télécharger</span></button>
                                                                <button onClick={() => { handleDeleteFile(file.id); setOpenFileMenuId(null); }} disabled={deletingFileId === file.id} style={{ width: '100%', padding: '10px 16px', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: '#DC2626', cursor: 'pointer' }}><IconTrash size={16} stroke={1.5} /><span style={{ color: '#DC2626' }}>{deletingFileId === file.id ? 'Suppression...' : 'Supprimer'}</span></button>
                                                            </div>
                                                        </div>, document.body
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
                {error && <p style={{ fontSize: 14, color: '#dc2626', padding: 12 }}>{error}</p>}
            </div>
            <AgentModal isOpen={isAgentModalOpen} onClose={() => { setIsAgentModalOpen(false); setEditingAgent(null); }} workspaceId={workspaceId || ""} workspaceName={workspace?.name || ""} userId={userId || ""} onAgentCreated={handleAgentCreated} onAgentUpdated={handleAgentUpdated} editingAgent={editingAgent} />
            <WorkspaceEditModal isOpen={isWorkspaceModalOpen} onClose={() => setIsWorkspaceModalOpen(false)} workspace={workspace} userId={userId || ""} onWorkspaceUpdated={handleWorkspaceUpdated} />
            <DeleteModal isOpen={deleteModalOpen} title={deleteTarget?.type === 'workspace' ? "Supprimer l'espace" : "Supprimer l'agent"} message={`Voulez-vous vraiment supprimer "${deleteTarget?.name}" ?`} onClose={() => { setDeleteModalOpen(false); setDeleteTarget(null); }} onConfirm={confirmDelete} />
            <style>{`@keyframes skeleton { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } } input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 32px; height: 32px; background: #fff; border-radius: 50%; box-shadow: 0px 0px 4px rgba(0,0,0,0.25); cursor: pointer; } input[type="range"]::-moz-range-thumb { width: 32px; height: 32px; background: #fff; border-radius: 50%; box-shadow: 0px 0px 4px rgba(0,0,0,0.25); cursor: pointer; border: none; }`}</style>
        </div>
    );
};

export default WorkspaceDetail;