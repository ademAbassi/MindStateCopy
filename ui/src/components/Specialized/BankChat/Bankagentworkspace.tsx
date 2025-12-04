import React, { useEffect, useState } from "react";
import {
    FileText,
    Upload,
    Trash2,
    Loader2,
    FolderOpen,
    CheckCircle,
    AlertCircle,
    X
} from "lucide-react";
import {
    listRagDocuments,
    uploadRagDocument,
    deleteRagDocument
} from "../../../api/bankAgent/bankAgentRagApi";

interface DocInfo {
    filename: string;
    size_kb: number;
}

const BankAgentWorkspace: React.FC = () => {
    const [documents, setDocuments] = useState<DocInfo[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<string>("");
    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const fileInputRef = React.useRef<HTMLInputElement>(null);

    useEffect(() => {
        loadDocuments();
    }, []);

    const loadDocuments = async () => {
        setLoading(true);
        try {
            const docs = await listRagDocuments();
            setDocuments(docs);
        } catch (error: any) {
            console.error("Erreur chargement documents:", error);
            showNotification("error", "Impossible de charger les documents");
        } finally {
            setLoading(false);
        }
    };

    const showNotification = (type: "success" | "error", message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 5000);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.type !== "application/pdf") {
            showNotification("error", "Seuls les fichiers PDF sont acceptés");
            e.target.value = "";
            return;
        }

        setUploading(true);
        setUploadProgress(`Upload de ${file.name}...`);

        try {
            await uploadRagDocument(file);
            showNotification("success", `${file.name} uploadé avec succès`);
            await loadDocuments();
        } catch (error: any) {
            showNotification("error", error.message || "Erreur lors de l'upload");
        } finally {
            setUploading(false);
            setUploadProgress("");
            e.target.value = "";
        }
    };

    const handleDeleteDocument = async (filename: string) => {
        if (!confirm(`Voulez-vous vraiment supprimer "${filename}" ?\n\nCette action supprimera également tous les vecteurs associés.`)) {
            return;
        }

        try {
            const response = await deleteRagDocument(filename);
            showNotification(
                "success",
                `${filename} supprimé (${response.deleted_vectors || 0} vecteurs supprimés)`
            );
            await loadDocuments();
        } catch (error: any) {
            showNotification("error", error.message || "Erreur lors de la suppression");
        }
    };

    const formatFileSize = (sizeKb: number) => {
        if (sizeKb < 1024) {
            return `${sizeKb.toFixed(1)} KB`;
        }
        return `${(sizeKb / 1024).toFixed(2)} MB`;
    };

    return (
        <div className="h-[calc(100vh-80px)] bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/30 overflow-hidden">
            <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
                
                {/* NOTIFICATION */}
                {notification && (
                    <div className={`fixed top-24 right-6 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-xl border-2 animate-in slide-in-from-top-4 duration-300 ${
                        notification.type === "success"
                            ? "bg-emerald-50/95 border-emerald-300 text-emerald-800"
                            : "bg-red-50/95 border-red-300 text-red-800"
                    }`}>
                        {notification.type === "success" ? (
                            <CheckCircle className="w-5 h-5 flex-shrink-0" />
                        ) : (
                            <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        )}
                        <span className="font-medium text-sm">{notification.message}</span>
                        <button
                            onClick={() => setNotification(null)}
                            className="ml-2 hover:opacity-70 transition-opacity"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* HEADER */}
                <div className="bg-white/95 backdrop-blur-xl rounded-2xl border border-gray-200/30 shadow-xl p-6">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex items-start gap-4">
                            <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                                <FolderOpen className="w-7 h-7 text-white" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900 mb-2">
                                    Espace de travail RAG
                                </h1>
                                <p className="text-gray-600 text-sm leading-relaxed max-w-2xl">
                                    Gérez les documents PDF utilisés par l'agent bancaire pour enrichir ses réponses.
                                    Tous les documents sont vectorisés et indexés automatiquement.
                                </p>
                                <div className="flex items-center gap-4 mt-3 text-sm">
                                    <div className="flex items-center gap-2 text-gray-700">
                                        <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                                        <span className="font-medium">{documents.length} document{documents.length !== 1 ? "s" : ""}</span>
                                    </div>
                                    <div className="text-gray-500">
                                        {documents.reduce((sum, doc) => sum + doc.size_kb, 0).toFixed(1)} KB total
                                    </div>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                        >
                            {uploading ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>Upload en cours...</span>
                                </>
                            ) : (
                                <>
                                    <Upload className="w-5 h-5" />
                                    <span>Ajouter un PDF</span>
                                </>
                            )}
                        </button>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf"
                            className="hidden"
                            onChange={handleFileUpload}
                        />
                    </div>

                    {uploadProgress && (
                        <div className="mt-4 p-3 bg-blue-50 rounded-xl border border-blue-200/50 flex items-center gap-3">
                            <Loader2 className="w-4 h-4 text-blue-600 animate-spin flex-shrink-0" />
                            <span className="text-sm text-blue-800 font-medium">{uploadProgress}</span>
                        </div>
                    )}
                </div>

                {/* DOCUMENTS LIST */}
                <div className="flex-1 bg-white/95 backdrop-blur-xl rounded-2xl border border-gray-200/30 shadow-xl overflow-hidden flex flex-col">
                    <div className="p-6 border-b border-gray-200/30 bg-gradient-to-r from-slate-50 to-gray-50/80">
                        <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-blue-600" />
                            Documents disponibles
                        </h2>
                        <p className="text-sm text-gray-600 mt-1">
                            Liste des fichiers PDF indexés dans la base de connaissances
                        </p>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6">
                        {loading ? (
                            <div className="flex flex-col items-center justify-center h-full text-gray-500">
                                <Loader2 className="w-12 h-12 animate-spin text-blue-600 mb-4" />
                                <p className="text-sm font-medium">Chargement des documents...</p>
                            </div>
                        ) : documents.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-gray-500">
                                <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                                    <FolderOpen className="w-10 h-10 text-gray-400" />
                                </div>
                                <p className="text-lg font-semibold text-gray-700 mb-2">Aucun document</p>
                                <p className="text-sm text-gray-500 text-center max-w-md">
                                    Commencez par uploader un fichier PDF pour enrichir la base de connaissances de l'agent bancaire
                                </p>
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="mt-6 px-6 py-3 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105"
                                >
                                    Ajouter votre premier PDF
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {documents.map((doc) => (
                                    <div
                                        key={doc.filename}
                                        className="group relative bg-gradient-to-br from-white to-gray-50/50 border-2 border-gray-200/30 rounded-2xl p-5 hover:border-blue-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
                                    >
                                        {/* Delete Button */}
                                        <button
                                            onClick={() => handleDeleteDocument(doc.filename)}
                                            className="absolute top-3 right-3 p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-110"
                                            title="Supprimer ce document"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>

                                        {/* File Icon */}
                                        <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center mb-4 shadow-md group-hover:scale-110 transition-transform duration-300">
                                            <FileText className="w-6 h-6 text-white" />
                                        </div>

                                        {/* File Info */}
                                        <div className="space-y-2">
                                            <h3 className="font-semibold text-gray-900 text-sm leading-tight break-words pr-8">
                                                {doc.filename}
                                            </h3>
                                            
                                            <div className="flex items-center justify-between pt-2 border-t border-gray-200/30">
                                                <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">
                                                    PDF
                                                </span>
                                                <span className="text-xs font-semibold text-blue-600">
                                                    {formatFileSize(doc.size_kb)}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Hover Effect Overlay */}
                                        <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-blue-500/5 to-indigo-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* FOOTER INFO */}
                <div className="bg-blue-50/50 backdrop-blur-xl rounded-2xl border border-blue-200/30 p-4">
                    <div className="flex items-start gap-3">
                        <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                            <AlertCircle className="w-4 h-4 text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-semibold text-blue-900 mb-1">
                                À propos de l'indexation RAG
                            </h4>
                            <p className="text-xs text-blue-700 leading-relaxed">
                                Les documents PDF sont automatiquement découpés en chunks et vectorisés. 
                                L'agent bancaire utilise ces vecteurs pour trouver les informations pertinentes 
                                et fournir des réponses contextualisées basées sur vos documents.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BankAgentWorkspace;