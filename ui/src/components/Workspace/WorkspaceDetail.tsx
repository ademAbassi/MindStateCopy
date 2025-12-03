// src/components/Workspaces/WorkspaceDetail.tsx
import React, {
    useEffect,
    useState,
    useRef,
    ChangeEvent,
} from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { Workspace } from "../../types";
import {
    listWorkspaces,
} from "../../api/workspaces";
import {
    listWorkspaceFiles,
    uploadWorkspaceFile,
    deleteWorkspaceFile,
    downloadWorkspaceFile,
    WorkspaceFile,
}from "../../api/workspaces";
import { ArrowLeft, Trash2, UploadCloud } from "lucide-react";

const WorkspaceDetail: React.FC = () => {
    const { workspaceId } = useParams<{ workspaceId: string }>();
    const navigate = useNavigate();
    const { userId, isAuthenticated } = useKeycloakUser();

    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [files, setFiles] = useState<WorkspaceFile[]>([]);
    const [loadingWs, setLoadingWs] = useState(true);
    const [loadingFiles, setLoadingFiles] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [fileCount, setFileCount] = useState(0);

    // Load workspace info
    useEffect(() => {
        const fetchWorkspace = async () => {
            if (!isAuthenticated || !userId || !workspaceId) return;

            setLoadingWs(true);
            setError(null);
            try {
                const data = await listWorkspaces(userId);
                const found = (data.workspaces || []).find(
                    (w: Workspace) => w.id === workspaceId
                );
                if (!found) {
                    setError("Espace introuvable.");
                } else {
                    setWorkspace(found);
                }
            } catch (err: any) {
                setError(
                    err.message || "Erreur lors du chargement de l’espace."
                );
            } finally {
                setLoadingWs(false);
            }
        };

        fetchWorkspace();
    }, [isAuthenticated, userId, workspaceId]);

    // Load files
    useEffect(() => {
    const fetchFiles = async () => {
        if (!workspaceId) return;
        setLoadingFiles(true);
        try {
            const res = await listWorkspaceFiles(workspaceId);
            setFiles(res.files || []);
            setFileCount(res.count ?? (res.files?.length || 0)); // 🔹 here
        } catch (err: any) {
            console.error(err);
        } finally {
            setLoadingFiles(false);
        }
    };

    fetchFiles();
}, [workspaceId]);

    const handleTriggerUpload = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = async (
        e: ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];
        if (!file || !workspaceId) {
            e.target.value = "";
            return;
        }

        setUploading(true);
        try {
            const newFile = await uploadWorkspaceFile(workspaceId, file);
            setFiles((prev) => [newFile, ...prev]);
            setFileCount((prev) => prev + 1);
        } catch (err: any) {
            alert(
                err.message ||
                    "Erreur lors du téléversement du fichier."
            );
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    };

    const handleDeleteFile = async (fileId: string) => {
        if (!workspaceId) return;
        if (
            !window.confirm(
                "Voulez-vous vraiment supprimer ce fichier ?"
            )
        ) {
            return;
        }

        setDeletingId(fileId);
        try {
            await deleteWorkspaceFile(workspaceId, fileId);
            setFiles((prev) => prev.filter((f) => f.id !== fileId));
            setFileCount((prev) => Math.max(prev - 1, 0)); // 🔹 decrement
        } catch (err: any) {
            alert(
                err.message ||
                    "Erreur lors de la suppression du fichier."
            );
        } finally {
            setDeletingId(null);
        }
    };

    const formattedDate = (iso: string) => {
        try {
            return new Date(iso).toLocaleString();
        } catch {
            return iso;
        }
    };

    const showMainSkeleton = loadingWs;
    const handleDownloadFile = async (file: WorkspaceFile) => {
    if (!workspaceId) return;
    try {
        await downloadWorkspaceFile(workspaceId, file.id, file.filename);
    } catch (err: any) {
        console.error(err);
        alert(
            err.message ||
                "Erreur lors du téléchargement du fichier."
        );
    }
};
    return (
        <div className="min-h-[calc(100vh-var(--header-height)-var(--footer-height))] bg-gray-100">
            <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
                {/* Back button */}
                <button
                    onClick={() => navigate("/workspaces")}
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Retour aux espaces
                </button>

                {/* Workspace header card */}
                <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-md border border-slate-100 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    {showMainSkeleton ? (
                        <div className="w-full animate-pulse space-y-3">
                            <div className="h-6 bg-slate-200 rounded w-1/3" />
                            <div className="h-4 bg-slate-100 rounded w-2/3" />
                            <div className="h-4 bg-slate-100 rounded w-1/2" />
                        </div>
                    ) : workspace ? (
                        <>
                            <div className="space-y-2">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white text-xl">
                                        {workspace.icon || "🏢"}
                                    </div>
                                    <div>
                                        <h1 className="text-2xl font-semibold text-slate-900">
                                            {workspace.name}
                                        </h1>
                                        <p className="text-sm text-slate-500">
                                            Espace de travail dédié à vos
                                            documents et agents.
                                        </p>
                                    </div>
                                </div>

                                <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                                    {workspace.description ||
                                        "Aucune description fournie pour cet espace."}
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <span className="font-semibold text-slate-900">
    {fileCount}
</span>{" "}
documents
                                </div>
                                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <span className="font-semibold text-slate-900">
                                        {workspace.tasks || 0}
                                    </span>{" "}
                                    tâches
                                </div>
                                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <span className="font-semibold text-slate-900">
                                        {workspace.agents || 0}
                                    </span>{" "}
                                    agents
                                </div>
                            </div>
                        </>
                    ) : (
                        <p className="text-red-500 text-sm">
                            {error || "Espace introuvable."}
                        </p>
                    )}
                </div>

                {/* Upload + files list */}
                <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-md border border-slate-100 p-6">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                        <div>
                            <h2 className="text-lg font-semibold text-slate-900">
                                Documents de l’espace
                            </h2>
                            <p className="text-sm text-slate-500">
                                Gérez les fichiers associés à cet espace de
                                travail.
                            </p>
                        </div>

                        <div className="flex items-center gap-3">
                            {/* Hidden file input */}
                            <input
                                type="file"
                                ref={fileInputRef}
                                style={{ display: "none" }}
                                onChange={handleFileChange}
                            />

                            <button
                                onClick={handleTriggerUpload}
                                disabled={uploading || !workspaceId}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium shadow-sm hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                            >
                                <UploadCloud className="w-4 h-4" />
                                {uploading
                                    ? "Téléversement..."
                                    : "Ajouter un document"}
                            </button>
                        </div>
                    </div>

                    {loadingFiles ? (
                        <div className="space-y-2">
                            <div className="h-10 bg-slate-100 rounded animate-pulse" />
                            <div className="h-10 bg-slate-100 rounded animate-pulse" />
                            <div className="h-10 bg-slate-100 rounded animate-pulse" />
                        </div>
                    ) : files.length === 0 ? (
                        <p className="text-sm text-slate-500">
                            Aucun fichier pour le moment. Utilisez le bouton
                            ci-dessus pour ajouter votre premier document.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                                        <th className="py-2 pr-4">
                                            Nom du fichier
                                        </th>
                                        <th className="py-2 pr-4 hidden md:table-cell">
                                            Type
                                        </th>
                                        <th className="py-2 pr-4 hidden md:table-cell">
                                            Ajouté le
                                        </th>
                                        <th className="py-2 text-right">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {files.map((file) => (
                                        <tr
                                            key={file.id}
                                            className="border-b border-slate-50 hover:bg-slate-50/80 transition-colors"
                                        >
                                            <td className="py-3 pr-4">
    <div className="flex flex-col">
        <button
            type="button"
            onClick={() => handleDownloadFile(file)}
            className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline text-left"
        >
            {file.filename}
        </button>
        <span className="text-xs text-slate-500 md:hidden">
            {file.content_type || "Type inconnu"}
            {" • "}
            {formattedDate(file.created_at)}
        </span>
    </div>
</td>

                                            <td className="py-3 pr-4 text-slate-600 hidden md:table-cell">
                                                {file.content_type ||
                                                    "Type inconnu"}
                                            </td>
                                            <td className="py-3 pr-4 text-slate-600 hidden md:table-cell">
                                                {formattedDate(
                                                    file.created_at
                                                )}
                                            </td>
                                            <td className="py-3 text-right">
                                                <button
                                                    onClick={() =>
                                                        handleDeleteFile(
                                                            file.id
                                                        )
                                                    }
                                                    disabled={
                                                        deletingId === file.id
                                                    }
                                                    className="inline-flex items-center justify-center rounded-full p-2 hover:bg-red-50 text-red-500 hover:text-red-600 transition-colors disabled:opacity-50"
                                                    title="Supprimer le fichier"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {error && (
                    <p className="text-sm text-red-500">{error}</p>
                )}
            </div>
        </div>
    );
};

export default WorkspaceDetail;
