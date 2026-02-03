import React, { useState, useEffect, useRef } from 'react';
import { Upload, Trash2, Download, FileText, AlertCircle, CheckCircle, Loader2, X, Building2, FileSpreadsheet, Link as LinkIcon } from 'lucide-react';
import {
  getAllFiscalVentes,
  deleteFiscalVente,
  downloadFiscalFile,
  FiscalAchatItem,
  CompanyIUResponse,
  getAllCompanyIU,
  uploadMultipleVentes,
} from '../../../api/govflowAgentService';

interface UploadResult {
  file: string;
  document_id?: number;
  status: string;
  row_count?: number;
  reason?: string;
}

interface UploadResponse {
  status: string;
  uploaded_count: number;
  results: UploadResult[];
}

interface Toast {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
  description?: string;
}

const GovFlowVentes: React.FC = () => {
  const [companies, setCompanies] = useState<CompanyIUResponse[]>([]);
  const [uploadResults, setUploadResults] = useState<UploadResponse | null>(null);
  const [selectedCompanyIu, setSelectedCompanyIu] = useState<string>('');
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [ventes, setVentes] = useState<FiscalAchatItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Toast management
  const addToast = (type: Toast['type'], message: string, description?: string) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, type, message, description }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 5000);
  };

  const removeToast = (id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Fetch companies on mount
  useEffect(() => {
    fetchVentes();
    fetchCompanies();
  }, []);
  
  const fetchCompanies = async () => {
      try {
        const data = await getAllCompanyIU();
        setCompanies(data);
      } catch (error) {
        console.error('Error fetching companies:', error);
        addToast('error', 'Erreur', 'Impossible de charger les entreprises');
      }
    };

  

  const fetchVentes = async () => {
    setLoading(true);
    try {
      const data = await getAllFiscalVentes();
      setVentes(data);
    } catch (error) {
      console.error('Error fetching ventes:', error);
      addToast('error', 'Erreur', 'Impossible de charger les documents');
    } finally {
      setLoading(false);
    }
  };


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        setFiles(Array.from(e.target.files));
        setUploadResults(null);
      }
    };
  
    const removeFile = (index: number) => {
      setFiles(files.filter((_, i) => i !== index));
    };
  
    const handleUpload = async () => {
      if (files.length === 0) { addToast('info', 'Aucun fichier sélectionné', 'Veuillez sélectionner au moins un fichier Excel avant d\'importer.'); return; }
  
      setUploading(true);
      setUploadResults(null);
  
      try {
        const response = await uploadMultipleVentes(
          files,
          selectedCompanyIu || undefined
        );
        setUploadResults(response);
  
        if (response.uploaded_count > 0) {
          addToast('success', 'Import réussi', `${response.uploaded_count} fichier(s) importé(s) avec succès`);
          setFiles([]);
          await fetchVentes();
        } else {
          addToast('error', 'Échec de l\'import', 'Aucun fichier n\'a pu être importé');
        }
      } catch (error: any) {
        console.error('Upload error:', error);
        addToast('error', 'Erreur d\'import', error?.response?.data?.message || 'L\'import a échoué. Veuillez réessayer.');
      } finally {
        setUploading(false);
      }
    };


  const handleDelete = async (documentId: number) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce document ?')) return;

    setDeleting(documentId);
    try {
      await deleteFiscalVente(documentId);
      setVentes(ventes.filter(v => v.document_id !== documentId));
      addToast('success', 'Document supprimé', 'Le document a été supprimé avec succès');
    } catch (error) {
      console.error('Delete error:', error);
      addToast('error', 'Erreur', 'Impossible de supprimer le document');
    } finally {
      setDeleting(null);
    }
  };

  const handleDownload = async (fileType: string, minioUrl: string, filename: string) => {
    try {
      await downloadFiscalFile(fileType, minioUrl, filename);
    } catch (error) {
      console.error('Download error:', error);
      addToast('error', 'Erreur', 'Impossible de télécharger le fichier');
    }
  };

  const extractFilename = (url: string) => {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;
      const filename = decodeURIComponent(pathname.split('/').pop() || 'document');
      return filename;
    } catch {
      return 'document.xlsx';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const totalStats = {
    documents: ventes.length,
    companies: new Set(ventes.map(v => v.company_name).filter(Boolean)).size,
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-50 p-4 md:p-8">
      {/* Toast Container */}
      <div className="fixed top-4 right-4 z-50 space-y-3 max-w-md">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`flex items-start gap-3 p-4 rounded-xl shadow-2xl border backdrop-blur-sm animate-in slide-in-from-top-5 ${toast.type === 'success'
              ? 'bg-emerald-50/95 border-emerald-200'
              : toast.type === 'error'
                ? 'bg-red-50/95 border-red-200'
                : 'bg-blue-50/95 border-blue-200'
              }`}
          >
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${toast.type === 'success'
              ? 'bg-emerald-100'
              : toast.type === 'error'
                ? 'bg-red-100'
                : 'bg-blue-100'
              }`}>
              {toast.type === 'success' ? (
                <CheckCircle className="w-5 h-5 text-emerald-600" />
              ) : toast.type === 'error' ? (
                <AlertCircle className="w-5 h-5 text-red-600" />
              ) : (
                <AlertCircle className="w-5 h-5 text-blue-600" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`font-semibold text-sm ${toast.type === 'success'
                ? 'text-emerald-900'
                : toast.type === 'error'
                  ? 'text-red-900'
                  : 'text-blue-900'
                }`}>
                {toast.message}
              </p>
              {toast.description && (
                <p className={`text-xs mt-1 ${toast.type === 'success'
                  ? 'text-emerald-700'
                  : toast.type === 'error'
                    ? 'text-red-700'
                    : 'text-blue-700'
                  }`}>
                  {toast.description}
                </p>
              )}
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className={`flex-shrink-0 ${toast.type === 'success'
                ? 'text-emerald-400 hover:text-emerald-600'
                : toast.type === 'error'
                  ? 'text-red-400 hover:text-red-600'
                  : 'text-blue-400 hover:text-blue-600'
                }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="max-w-[1600px] mx-auto space-y-6">
        {/* Header with Stats */}
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-slate-200/50 p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-slate-900 via-blue-900 to-slate-900 bg-clip-text text-transparent">
                Gestion des Ventes
              </h1>
              <p className="text-slate-600 mt-2">Gérez vos documents fiscaux de ventes en toute simplicité</p>
            </div>

            <div className="flex gap-4">
              <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-4 text-white min-w-[140px]">
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-4 h-4 opacity-80" />
                  <span className="text-xs font-medium opacity-90">Documents</span>
                </div>
                <p className="text-2xl font-bold">{totalStats.documents}</p>
              </div>
              <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl p-4 text-white min-w-[140px]">
                <div className="flex items-center gap-2 mb-1">
                  <Building2 className="w-4 h-4 opacity-80" />
                  <span className="text-xs font-medium opacity-90">Entreprises</span>
                </div>
                <p className="text-2xl font-bold">{totalStats.companies}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Upload Section */}
                <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-slate-200/50 p-6 md:p-8">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                      <Upload className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">Importer des Documents</h2>
                      <p className="text-sm text-slate-600">Téléchargez vos fichiers Excel d'achats</p>
                    </div>
                  </div>
        
                  <div className="space-y-5">
                    {/* Company Selection */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">
                        Entreprise (Optionnel)
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <select
                          value={selectedCompanyIu}
                          onChange={(e) => setSelectedCompanyIu(e.target.value)}
                          className="w-full pl-12 pr-4 py-3.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 font-medium transition-all"
                        >
                          <option value="">Détection automatique depuis le nom du fichier</option>
                          {companies.map(company => (
                            <option key={company.id} value={company.iu}>
                              {company.company_name} (IU: {company.iu})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
        
                    {/* File Input */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">
                        Fichiers Excel (.xlsx, .xls)
                      </label>
                      <div className="relative">
                        <input
                          type="file"
                          multiple
                          accept=".xlsx,.xls"
                          onChange={handleFileChange}
                          ref={fileInputRef}
                          style={{ display: 'none' }}
                        />
                      </div>
                    </div>
        
                    {/* Selected Files */}
                    {files.length > 0 && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <p className="text-sm font-semibold text-slate-700 mb-3">
                          Fichiers sélectionnés ({files.length})
                        </p>
                        <div className="space-y-2">
                          {files.map((file, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-3 bg-white rounded-lg p-3 border border-slate-200">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                                  <FileText className="w-5 h-5 text-blue-600" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-slate-900 truncate">{file.name}</p>
                                  <p className="text-xs text-slate-500">
                                    {(file.size / 1024).toFixed(1)} KB
                                  </p>
                                </div>
                              </div>
                              <button
                                onClick={() => removeFile(idx)}
                                className="p-2 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <X className="w-4 h-4 text-red-500" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
        
                    {/* Upload Button */}
                    <button
                      onClick={files.length > 0 ? handleUpload : () => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white px-6 py-4 rounded-xl font-semibold hover:from-blue-700 hover:to-blue-800 disabled:from-slate-300 disabled:to-slate-400 disabled:cursor-not-allowed flex items-center justify-center gap-3 shadow-lg shadow-blue-500/25 transition-all"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Téléchargement en cours...
                        </>
                      ) : (
                        <>
                          <Upload className="w-5 h-5" />
                          {files.length > 0 ? 'Importer les Fichiers' : 'Sélectionner des Fichiers'}
                        </>
                      )}
                    </button>
                  </div>
        
                  {/* Upload Results */}
                  {uploadResults && (
                    <div className="mt-6 p-5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="flex items-center gap-3 mb-4">
                        {uploadResults.status === 'completed' && uploadResults.uploaded_count > 0 ? (
                          <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
                            <CheckCircle className="w-6 h-6 text-emerald-600" />
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
                            <AlertCircle className="w-6 h-6 text-red-600" />
                          </div>
                        )}
                        <div>
                          <h3 className="font-bold text-slate-900">Résultats de l'import</h3>
                          <p className="text-sm text-slate-600">
                            {uploadResults.uploaded_count} fichier(s) importé(s) avec succès
                          </p>
                        </div>
                      </div>
                      <div className="space-y-3">
                        {uploadResults.results.map((result, idx) => (
                          <div
                            key={idx}
                            className={`p-4 rounded-xl border-2 ${result.status === 'uploaded'
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-red-50 border-red-200'
                              }`}
                          >
                            <div className="flex items-start gap-3">
                              <FileText className={`w-5 h-5 mt-0.5 flex-shrink-0 ${result.status === 'uploaded' ? 'text-emerald-600' : 'text-red-600'
                                }`} />
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{result.file}</p>
                                {result.status === 'uploaded' ? (
                                  <p className="text-sm text-emerald-700 mt-1">
                                    ✓ Importé avec succès • {result.row_count} lignes • ID: {result.document_id}
                                  </p>
                                ) : (
                                  <p className="text-sm text-red-700 mt-1">{result.reason}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>


        {/* Ventes List */}
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-slate-200/50 p-6 md:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Liste des Documents</h2>
              <p className="text-sm text-slate-600">{ventes.length} document(s) au total</p>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="w-12 h-12 animate-spin text-blue-600 mb-4" />
              <p className="text-slate-600 font-medium">Chargement des documents...</p>
            </div>
          ) : ventes.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                <FileText className="w-10 h-10 text-slate-400" />
              </div>
              <p className="text-slate-900 font-semibold text-lg mb-2">Aucun document trouvé</p>
              <p className="text-slate-600">Importez votre premier document ci-dessus</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {ventes.map((vente) => (
                <div
                  key={vente.document_id}
                  className="bg-white border-2 border-slate-200 rounded-xl p-5 hover:border-blue-300 hover:shadow-lg transition-all"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center flex-shrink-0">
                        <FileSpreadsheet className="w-6 h-6 text-white" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="inline-flex items-center px-3 py-1 rounded-lg bg-blue-100 text-blue-800 text-xs font-bold">
                            #{vente.document_id}
                          </span>
                          {vente.company_name && (
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-slate-500" />
                              <span className="text-sm font-semibold text-slate-900">{vente.company_name}</span>
                            </div>
                          )}
                          {vente.iu && (
                            <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-1 rounded">
                              IU: {vente.iu}
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-slate-600 mb-3">
                          Créé le {formatDate(vente.created_at)}
                        </p>

                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleDownload('ventes', vente.original_url, extractFilename(vente.original_url))}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-medium transition-colors"
                          >
                            <Download className="w-4 h-4" />
                            Fichier Original
                          </button>

                          {vente.normalized_url && (
                            <button
                              onClick={() => handleDownload('ventes_normalized', vente.normalized_url!, extractFilename(vente.normalized_url!))}
                              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium transition-colors"
                            >
                              <LinkIcon className="w-4 h-4" />
                              Fichier Normalisé
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDelete(vente.document_id)}
                      disabled={deleting === vente.document_id}
                      className="p-2.5 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50 transition-colors flex-shrink-0"
                      title="Supprimer"
                    >
                      {deleting === vente.document_id ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Trash2 className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GovFlowVentes;