import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Upload, Trash2, Download, FileText, AlertCircle, CheckCircle, Loader2, X, Building2, FileSpreadsheet, Link as LinkIcon } from 'lucide-react';
import {
  getAllFiscalVentes,
  deleteFiscalVente,
  downloadFiscalFile,
  FiscalAchatItem,
  CompanyIUResponse,
  getAllCompanyIU,
  uploadMultipleVentes,
} from '../../../api/govflowAgent';

const getSelectedLanguage = () => {
  return localStorage.getItem('selectedLanguage') || 'Français';
};

const getLocaleForLanguage = (language: string) => {
  switch (language) {
    case 'English':
      return 'en-US';
    case 'Espagnol':
      return 'es-ES';
    case 'Deutsch':
      return 'de-DE';
    case 'Français':
    default:
      return 'fr-FR';
  }
};

const govFlowVentesTranslations = {
  Français: {
    errorTitle: 'Erreur',
    infoTitle: 'Info',
    successTitle: 'Succès',
    companiesLoadError: 'Impossible de charger les entreprises',
    documentsLoadError: 'Impossible de charger les documents',
    noFileSelectedTitle: 'Aucun fichier sélectionné',
    noFileSelectedDescription: "Veuillez sélectionner au moins un fichier Excel avant d'importer.",
    uploadSuccessTitle: 'Import réussi',
    uploadSuccessDescription: (count: number) => `${count} fichier(s) importé(s) avec succès`,
    uploadFailedTitle: "Échec de l'import",
    uploadFailedDescription: "Aucun fichier n'a pu être importé",
    uploadErrorTitle: "Erreur d'import",
    uploadErrorFallback: "L'import a échoué. Veuillez réessayer.",
    deleteConfirm: 'Êtes-vous sûr de vouloir supprimer ce document ?',
    deleteSuccessTitle: 'Document supprimé',
    deleteSuccessDescription: 'Le document a été supprimé avec succès',
    deleteErrorDescription: 'Impossible de supprimer le document',
    downloadErrorDescription: 'Impossible de télécharger le fichier',
    pageTitle: 'Gestion des Ventes',
    pageSubtitle: "Gérez vos documents fiscaux de ventes en toute simplicité",
    statsDocuments: 'Documents',
    statsCompanies: 'Entreprises',
    uploadSectionTitle: 'Importer des Documents',
    uploadSectionSubtitle: "Téléchargez vos fichiers Excel de ventes",
    companyOptionalLabel: 'Entreprise (Optionnel)',
    autoDetectOption: 'Détection automatique depuis le nom du fichier',
    filesLabel: 'Fichiers Excel (.xlsx, .xls)',
    selectedFilesLabel: (count: number) => `Fichiers sélectionnés (${count})`,
    uploadingLabel: 'Téléchargement en cours...',
    uploadFilesLabel: 'Importer les Fichiers',
    selectFilesLabel: 'Sélectionner des Fichiers',
    uploadResultsTitle: "Résultats de l'import",
    uploadResultsCount: (count: number) => `${count} fichier(s) importé(s) avec succès`,
    uploadRowSummary: (rows?: number, id?: number) =>
      `✓ Importé avec succès • ${rows ?? 0} lignes • ID: ${id ?? '-'}`,
    listTitle: 'Liste des Documents',
    listCount: (count: number) => `${count} document(s) au total`,
    loadingDocuments: 'Chargement des documents...',
    emptyTitle: 'Aucun document trouvé',
    emptySubtitle: 'Importez votre premier document ci-dessus',
    createdLabel: 'Créé le',
    originalFileLabel: 'Fichier Original',
    normalizedFileLabel: 'Fichier Normalisé',
    deleteTooltip: 'Supprimer'
  },
  English: {
    errorTitle: 'Error',
    infoTitle: 'Info',
    successTitle: 'Success',
    companiesLoadError: 'Unable to load companies',
    documentsLoadError: 'Unable to load documents',
    noFileSelectedTitle: 'No file selected',
    noFileSelectedDescription: 'Please select at least one Excel file before importing.',
    uploadSuccessTitle: 'Import successful',
    uploadSuccessDescription: (count: number) => `${count} file(s) imported successfully`,
    uploadFailedTitle: 'Import failed',
    uploadFailedDescription: 'No files could be imported',
    uploadErrorTitle: 'Import error',
    uploadErrorFallback: 'The import failed. Please try again.',
    deleteConfirm: 'Are you sure you want to delete this document?',
    deleteSuccessTitle: 'Document deleted',
    deleteSuccessDescription: 'The document was deleted successfully',
    deleteErrorDescription: 'Unable to delete the document',
    downloadErrorDescription: 'Unable to download the file',
    pageTitle: 'Sales Management',
    pageSubtitle: 'Manage your sales tax documents with ease',
    statsDocuments: 'Documents',
    statsCompanies: 'Companies',
    uploadSectionTitle: 'Upload Documents',
    uploadSectionSubtitle: 'Upload your sales Excel files',
    companyOptionalLabel: 'Company (Optional)',
    autoDetectOption: 'Automatic detection from the file name',
    filesLabel: 'Excel files (.xlsx, .xls)',
    selectedFilesLabel: (count: number) => `Selected files (${count})`,
    uploadingLabel: 'Uploading...',
    uploadFilesLabel: 'Upload Files',
    selectFilesLabel: 'Select Files',
    uploadResultsTitle: 'Import results',
    uploadResultsCount: (count: number) => `${count} file(s) imported successfully`,
    uploadRowSummary: (rows?: number, id?: number) =>
      `✓ Imported successfully • ${rows ?? 0} rows • ID: ${id ?? '-'}`,
    listTitle: 'Documents List',
    listCount: (count: number) => `${count} document(s) total`,
    loadingDocuments: 'Loading documents...',
    emptyTitle: 'No documents found',
    emptySubtitle: 'Upload your first document above',
    createdLabel: 'Created on',
    originalFileLabel: 'Original File',
    normalizedFileLabel: 'Normalized File',
    deleteTooltip: 'Delete'
  },
  Espagnol: {
    errorTitle: 'Error',
    infoTitle: 'Info',
    successTitle: 'Éxito',
    companiesLoadError: 'No se pudieron cargar las empresas',
    documentsLoadError: 'No se pudieron cargar los documentos',
    noFileSelectedTitle: 'Ningún archivo seleccionado',
    noFileSelectedDescription: 'Seleccione al menos un archivo Excel antes de importar.',
    uploadSuccessTitle: 'Importación exitosa',
    uploadSuccessDescription: (count: number) => `${count} archivo(s) importado(s) con éxito`,
    uploadFailedTitle: 'Error de importación',
    uploadFailedDescription: 'No se pudo importar ningún archivo',
    uploadErrorTitle: 'Error de importación',
    uploadErrorFallback: 'La importación falló. Inténtelo de nuevo.',
    deleteConfirm: '¿Está seguro de que desea eliminar este documento?',
    deleteSuccessTitle: 'Documento eliminado',
    deleteSuccessDescription: 'El documento se eliminó correctamente',
    deleteErrorDescription: 'No se pudo eliminar el documento',
    downloadErrorDescription: 'No se pudo descargar el archivo',
    pageTitle: 'Gestión de ventas',
    pageSubtitle: 'Gestione sus documentos fiscales de ventas con facilidad',
    statsDocuments: 'Documentos',
    statsCompanies: 'Empresas',
    uploadSectionTitle: 'Cargar documentos',
    uploadSectionSubtitle: 'Suba sus archivos Excel de ventas',
    companyOptionalLabel: 'Empresa (opcional)',
    autoDetectOption: 'Detección automática desde el nombre del archivo',
    filesLabel: 'Archivos Excel (.xlsx, .xls)',
    selectedFilesLabel: (count: number) => `Archivos seleccionados (${count})`,
    uploadingLabel: 'Cargando...',
    uploadFilesLabel: 'Subir archivos',
    selectFilesLabel: 'Seleccionar archivos',
    uploadResultsTitle: 'Resultados de la importación',
    uploadResultsCount: (count: number) => `${count} archivo(s) importado(s) con éxito`,
    uploadRowSummary: (rows?: number, id?: number) =>
      `✓ Importado con éxito • ${rows ?? 0} filas • ID: ${id ?? '-'}`,
    listTitle: 'Lista de documentos',
    listCount: (count: number) => `${count} documento(s) en total`,
    loadingDocuments: 'Cargando documentos...',
    emptyTitle: 'No se encontraron documentos',
    emptySubtitle: 'Importe su primer documento arriba',
    createdLabel: 'Creado el',
    originalFileLabel: 'Archivo original',
    normalizedFileLabel: 'Archivo normalizado',
    deleteTooltip: 'Eliminar'
  },
  Deutsch: {
    errorTitle: 'Fehler',
    infoTitle: 'Info',
    successTitle: 'Erfolg',
    companiesLoadError: 'Unternehmen konnten nicht geladen werden',
    documentsLoadError: 'Dokumente konnten nicht geladen werden',
    noFileSelectedTitle: 'Keine Datei ausgewählt',
    noFileSelectedDescription: 'Bitte wählen Sie mindestens eine Excel-Datei vor dem Import aus.',
    uploadSuccessTitle: 'Import erfolgreich',
    uploadSuccessDescription: (count: number) => `${count} Datei(en) erfolgreich importiert`,
    uploadFailedTitle: 'Import fehlgeschlagen',
    uploadFailedDescription: 'Es konnten keine Dateien importiert werden',
    uploadErrorTitle: 'Importfehler',
    uploadErrorFallback: 'Der Import ist fehlgeschlagen. Bitte erneut versuchen.',
    deleteConfirm: 'Möchten Sie dieses Dokument wirklich löschen?',
    deleteSuccessTitle: 'Dokument gelöscht',
    deleteSuccessDescription: 'Das Dokument wurde erfolgreich gelöscht',
    deleteErrorDescription: 'Dokument konnte nicht gelöscht werden',
    downloadErrorDescription: 'Datei konnte nicht heruntergeladen werden',
    pageTitle: 'Verkaufsverwaltung',
    pageSubtitle: 'Verwalten Sie Ihre Steuerdokumente für Verkäufe einfach',
    statsDocuments: 'Dokumente',
    statsCompanies: 'Unternehmen',
    uploadSectionTitle: 'Dokumente hochladen',
    uploadSectionSubtitle: 'Laden Sie Ihre Excel-Dateien für Verkäufe hoch',
    companyOptionalLabel: 'Unternehmen (optional)',
    autoDetectOption: 'Automatische Erkennung anhand des Dateinamens',
    filesLabel: 'Excel-Dateien (.xlsx, .xls)',
    selectedFilesLabel: (count: number) => `Ausgewählte Dateien (${count})`,
    uploadingLabel: 'Wird hochgeladen...',
    uploadFilesLabel: 'Dateien hochladen',
    selectFilesLabel: 'Dateien auswählen',
    uploadResultsTitle: 'Importergebnisse',
    uploadResultsCount: (count: number) => `${count} Datei(en) erfolgreich importiert`,
    uploadRowSummary: (rows?: number, id?: number) =>
      `✓ Erfolgreich importiert • ${rows ?? 0} Zeilen • ID: ${id ?? '-'}`,
    listTitle: 'Dokumentenliste',
    listCount: (count: number) => `${count} Dokument(e) insgesamt`,
    loadingDocuments: 'Dokumente werden geladen...',
    emptyTitle: 'Keine Dokumente gefunden',
    emptySubtitle: 'Laden Sie Ihr erstes Dokument oben hoch',
    createdLabel: 'Erstellt am',
    originalFileLabel: 'Originaldatei',
    normalizedFileLabel: 'Normalisierte Datei',
    deleteTooltip: 'Löschen'
  }
};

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
  const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
  const t = useMemo(
    () =>
      govFlowVentesTranslations[currentLanguage as keyof typeof govFlowVentesTranslations] ||
      govFlowVentesTranslations.Français,
    [currentLanguage]
  );
  const locale = useMemo(() => getLocaleForLanguage(currentLanguage), [currentLanguage]);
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

  useEffect(() => {
    const syncLanguage = () => {
      const lang = getSelectedLanguage();
      if (lang !== currentLanguage) setCurrentLanguage(lang);
    };
    window.addEventListener('storage', syncLanguage);
    const intervalId = window.setInterval(syncLanguage, 500);
    return () => {
      window.removeEventListener('storage', syncLanguage);
      window.clearInterval(intervalId);
    };
  }, [currentLanguage]);
  
  const fetchCompanies = async () => {
      try {
        const data = await getAllCompanyIU();
        setCompanies(data);
      } catch (error) {
        console.error('Error fetching companies:', error);
        addToast('error', t.errorTitle, t.companiesLoadError);
      }
    };

  

  const fetchVentes = async () => {
    setLoading(true);
    try {
      const data = await getAllFiscalVentes();
      setVentes(data);
    } catch (error) {
      console.error('Error fetching ventes:', error);
      addToast('error', t.errorTitle, t.documentsLoadError);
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
      if (files.length === 0) {
        addToast('info', t.noFileSelectedTitle, t.noFileSelectedDescription);
        return;
      }
  
      setUploading(true);
      setUploadResults(null);
  
      try {
        const response = await uploadMultipleVentes(
          files,
          selectedCompanyIu || undefined
        );
        setUploadResults(response);
  
        if (response.uploaded_count > 0) {
          addToast('success', t.uploadSuccessTitle, t.uploadSuccessDescription(response.uploaded_count));
          setFiles([]);
          await fetchVentes();
        } else {
          addToast('error', t.uploadFailedTitle, t.uploadFailedDescription);
        }
      } catch (error: any) {
        console.error('Upload error:', error);
        addToast('error', t.uploadErrorTitle, error?.response?.data?.message || t.uploadErrorFallback);
      } finally {
        setUploading(false);
      }
    };


  const handleDelete = async (documentId: number) => {
    if (!confirm(t.deleteConfirm)) return;

    setDeleting(documentId);
    try {
      await deleteFiscalVente(documentId);
      setVentes(ventes.filter(v => v.document_id !== documentId));
      addToast('success', t.deleteSuccessTitle, t.deleteSuccessDescription);
    } catch (error) {
      console.error('Delete error:', error);
      addToast('error', t.errorTitle, t.deleteErrorDescription);
    } finally {
      setDeleting(null);
    }
  };

  const handleDownload = async (fileType: string, minioUrl: string, filename: string) => {
    try {
      await downloadFiscalFile(fileType, minioUrl, filename);
    } catch (error) {
      console.error('Download error:', error);
      addToast('error', t.errorTitle, t.downloadErrorDescription);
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
    return new Date(dateString).toLocaleDateString(locale, {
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
                {t.pageTitle}
              </h1>
              <p className="text-slate-600 mt-2">{t.pageSubtitle}</p>
            </div>

            <div className="flex gap-4">
              <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-4 text-white min-w-[140px]">
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-4 h-4 opacity-80" />
                  <span className="text-xs font-medium opacity-90">{t.statsDocuments}</span>
                </div>
                <p className="text-2xl font-bold">{totalStats.documents}</p>
              </div>
              <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl p-4 text-white min-w-[140px]">
                <div className="flex items-center gap-2 mb-1">
                  <Building2 className="w-4 h-4 opacity-80" />
                  <span className="text-xs font-medium opacity-90">{t.statsCompanies}</span>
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
                      <h2 className="text-xl font-bold text-slate-900">{t.uploadSectionTitle}</h2>
                      <p className="text-sm text-slate-600">{t.uploadSectionSubtitle}</p>
                    </div>
                  </div>
        
                  <div className="space-y-5">
                    {/* Company Selection */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">
                        {t.companyOptionalLabel}
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <select
                          value={selectedCompanyIu}
                          onChange={(e) => setSelectedCompanyIu(e.target.value)}
                          className="w-full pl-12 pr-4 py-3.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 font-medium transition-all"
                        >
                          <option value="">{t.autoDetectOption}</option>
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
                        {t.filesLabel}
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
                          {t.selectedFilesLabel(files.length)}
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
                          {t.uploadingLabel}
                        </>
                      ) : (
                        <>
                          <Upload className="w-5 h-5" />
                          {files.length > 0 ? t.uploadFilesLabel : t.selectFilesLabel}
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
                          <h3 className="font-bold text-slate-900">{t.uploadResultsTitle}</h3>
                          <p className="text-sm text-slate-600">
                            {t.uploadResultsCount(uploadResults.uploaded_count)}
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
                                    {t.uploadRowSummary(result.row_count, result.document_id)}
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
              <h2 className="text-xl font-bold text-slate-900">{t.listTitle}</h2>
              <p className="text-sm text-slate-600">{t.listCount(ventes.length)}</p>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="w-12 h-12 animate-spin text-blue-600 mb-4" />
              <p className="text-slate-600 font-medium">{t.loadingDocuments}</p>
            </div>
          ) : ventes.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                <FileText className="w-10 h-10 text-slate-400" />
              </div>
              <p className="text-slate-900 font-semibold text-lg mb-2">{t.emptyTitle}</p>
              <p className="text-slate-600">{t.emptySubtitle}</p>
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
                          {t.createdLabel} {formatDate(vente.created_at)}
                        </p>

                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleDownload('ventes', vente.original_url, extractFilename(vente.original_url))}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-medium transition-colors"
                          >
                            <Download className="w-4 h-4" />
                            {t.originalFileLabel}
                          </button>

                          {vente.normalized_url && (
                            <button
                              onClick={() => handleDownload('ventes_normalized', vente.normalized_url!, extractFilename(vente.normalized_url!))}
                              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium transition-colors"
                            >
                              <LinkIcon className="w-4 h-4" />
                              {t.normalizedFileLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDelete(vente.document_id)}
                      disabled={deleting === vente.document_id}
                      className="p-2.5 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50 transition-colors flex-shrink-0"
                      title={t.deleteTooltip}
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
