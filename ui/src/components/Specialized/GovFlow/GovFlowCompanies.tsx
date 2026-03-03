import React, { useEffect, useMemo, useState } from "react";
import {createPortal} from "react-dom";
import {AlertCircle, Building2, Check, Edit2, Plus, Trash2, Upload, X,} from "lucide-react";

import {
    CompanyIUCreate,
    CompanyIUResponse,
    createCompanyIU,
    deleteCompanyIU,
    getAllCompanyIU,
    updateCompanyIU,
    uploadCompanyIU,
} from "../../../api/govflowAgent";

const getSelectedLanguage = () => {
    return localStorage.getItem("selectedLanguage") || "Français";
};

const getLocaleForLanguage = (language: string) => {
    switch (language) {
        case "English":
            return "en-US";
        case "Espagnol":
            return "es-ES";
        case "Deutsch":
            return "de-DE";
        case "Français":
        default:
            return "fr-FR";
    }
};

const govFlowCompaniesTranslations = {
    Français: {
        title: "Gestion des entreprises",
        subtitle: "Gérez vos entreprises GovFlow et les affectations IU",
        fetchError: "Impossible de charger les entreprises",
        fillFields: "Veuillez remplir tous les champs",
        createSuccess: (name: string) => `Entreprise "${name}" créée`,
        createError: "Échec de la création de l'entreprise",
        updateSuccess: "Entreprise mise à jour",
        updateError: "Échec de la mise à jour de l'entreprise",
        deleteConfirm: (name: string) => `Supprimer "${name}" ?`,
        deleteSuccess: (name: string) => `Entreprise "${name}" supprimée`,
        deleteError: "Échec de la suppression de l'entreprise",
        uploadSuccess: "Entreprises importées",
        uploadError: "Échec de l'import",
        addCompany: "Ajouter une entreprise",
        uploadButton: "Importer CSV/XLSX",
        uploading: "Import en cours...",
        noCompaniesTitle: "Aucune entreprise pour le moment",
        noCompaniesSubtitle: "Ajoutez votre première entreprise pour commencer",
        idLabel: "ID",
        createdLabel: "Créé le",
        addNewCompanyTitle: "Ajouter une entreprise",
        editCompanyTitle: "Modifier l'entreprise",
        companyNameLabel: "Nom de l'entreprise",
        companyNamePlaceholder: "Saisissez le nom de l'entreprise",
        iuLabel: "IU",
        iuPlaceholder: "Saisissez l'IU",
        cancel: "Annuler",
        createCompany: "Créer l'entreprise",
        updateCompany: "Mettre à jour",
        editTooltip: "Modifier",
        deleteTooltip: "Supprimer"
    },
    English: {
        title: "Company Management",
        subtitle: "Manage your government flow companies and IU assignments",
        fetchError: "Failed to fetch companies",
        fillFields: "Please fill in all fields",
        createSuccess: (name: string) => `Company "${name}" created`,
        createError: "Failed to create company",
        updateSuccess: "Company updated",
        updateError: "Failed to update company",
        deleteConfirm: (name: string) => `Delete "${name}"?`,
        deleteSuccess: (name: string) => `Company "${name}" deleted`,
        deleteError: "Failed to delete company",
        uploadSuccess: "Companies uploaded",
        uploadError: "Upload failed",
        addCompany: "Add Company",
        uploadButton: "Upload CSV/XLSX",
        uploading: "Uploading...",
        noCompaniesTitle: "No Companies Yet",
        noCompaniesSubtitle: "Add your first company to get started",
        idLabel: "ID",
        createdLabel: "Created",
        addNewCompanyTitle: "Add New Company",
        editCompanyTitle: "Edit Company",
        companyNameLabel: "Company Name",
        companyNamePlaceholder: "Enter company name",
        iuLabel: "IU",
        iuPlaceholder: "Enter IU",
        cancel: "Cancel",
        createCompany: "Create Company",
        updateCompany: "Update Company",
        editTooltip: "Edit",
        deleteTooltip: "Delete"
    },
    Espagnol: {
        title: "Gestión de empresas",
        subtitle: "Gestione sus empresas GovFlow y asignaciones de IU",
        fetchError: "No se pudieron cargar las empresas",
        fillFields: "Complete todos los campos",
        createSuccess: (name: string) => `Empresa "${name}" creada`,
        createError: "No se pudo crear la empresa",
        updateSuccess: "Empresa actualizada",
        updateError: "No se pudo actualizar la empresa",
        deleteConfirm: (name: string) => `¿Eliminar "${name}"?`,
        deleteSuccess: (name: string) => `Empresa "${name}" eliminada`,
        deleteError: "No se pudo eliminar la empresa",
        uploadSuccess: "Empresas cargadas",
        uploadError: "Error al cargar",
        addCompany: "Agregar empresa",
        uploadButton: "Cargar CSV/XLSX",
        uploading: "Cargando...",
        noCompaniesTitle: "Aún no hay empresas",
        noCompaniesSubtitle: "Agregue su primera empresa para comenzar",
        idLabel: "ID",
        createdLabel: "Creado",
        addNewCompanyTitle: "Agregar nueva empresa",
        editCompanyTitle: "Editar empresa",
        companyNameLabel: "Nombre de la empresa",
        companyNamePlaceholder: "Ingrese el nombre de la empresa",
        iuLabel: "IU",
        iuPlaceholder: "Ingrese IU",
        cancel: "Cancelar",
        createCompany: "Crear empresa",
        updateCompany: "Actualizar empresa",
        editTooltip: "Editar",
        deleteTooltip: "Eliminar"
    },
    Deutsch: {
        title: "Unternehmensverwaltung",
        subtitle: "Verwalten Sie Ihre GovFlow-Unternehmen und IU-Zuweisungen",
        fetchError: "Unternehmen konnten nicht geladen werden",
        fillFields: "Bitte füllen Sie alle Felder aus",
        createSuccess: (name: string) => `Unternehmen "${name}" erstellt`,
        createError: "Unternehmen konnte nicht erstellt werden",
        updateSuccess: "Unternehmen aktualisiert",
        updateError: "Unternehmen konnte nicht aktualisiert werden",
        deleteConfirm: (name: string) => `„${name}“ löschen?`,
        deleteSuccess: (name: string) => `Unternehmen "${name}" gelöscht`,
        deleteError: "Unternehmen konnte nicht gelöscht werden",
        uploadSuccess: "Unternehmen hochgeladen",
        uploadError: "Upload fehlgeschlagen",
        addCompany: "Unternehmen hinzufügen",
        uploadButton: "CSV/XLSX hochladen",
        uploading: "Wird hochgeladen...",
        noCompaniesTitle: "Noch keine Unternehmen",
        noCompaniesSubtitle: "Fügen Sie Ihr erstes Unternehmen hinzu, um zu starten",
        idLabel: "ID",
        createdLabel: "Erstellt am",
        addNewCompanyTitle: "Neues Unternehmen hinzufügen",
        editCompanyTitle: "Unternehmen bearbeiten",
        companyNameLabel: "Unternehmensname",
        companyNamePlaceholder: "Unternehmensname eingeben",
        iuLabel: "IU",
        iuPlaceholder: "IU eingeben",
        cancel: "Abbrechen",
        createCompany: "Unternehmen erstellen",
        updateCompany: "Unternehmen aktualisieren",
        editTooltip: "Bearbeiten",
        deleteTooltip: "Löschen"
    }
};

/* =========================
   Small Modal Portal Component
   - uses backdrop-blur and bg-white/30 (no black)
   - renders into document.body to avoid parent stacking/transform issues
   - prevents body scroll while open
   - closes on overlay click or Escape
   ========================= */
const Modal: React.FC<{
    open: boolean;
    onClose: () => void;
    children: React.ReactNode;
}> = ({open, onClose, children}) => {
    useEffect(() => {
        if (!open) return;
        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = originalOverflow;
            document.removeEventListener("keydown", onKey);
        };
    }, [open, onClose]);

    if (!open) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            aria-modal="true"
            role="dialog"
        >
            {/* Backdrop: blur the background (not a solid black) */}
            <div
                className="absolute inset-0 backdrop-blur-sm bg-white/30"
                onClick={onClose}
            />
            {/* Dialog */}
            <div
                className="relative bg-white rounded-xl shadow-2xl max-w-md w-full p-6 z-10"
                onClick={(e) => e.stopPropagation()}
            >
                {children}
            </div>
        </div>,
        document.body
    );
};

/* =========================
   Main Component
   ========================= */
const GovFlowCompanies: React.FC = () => {
    const [companies, setCompanies] = useState<CompanyIUResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [editingCompany, setEditingCompany] =
        useState<CompanyIUResponse | null>(null);
    const [formData, setFormData] = useState<CompanyIUCreate>({
        company_name: "",
        iu: "",
    });
    const [uploading, setUploading] = useState(false);
    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);
    const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());
    const t = useMemo(
        () =>
            govFlowCompaniesTranslations[currentLanguage as keyof typeof govFlowCompaniesTranslations] ||
            govFlowCompaniesTranslations.Français,
        [currentLanguage]
    );
    const locale = useMemo(() => getLocaleForLanguage(currentLanguage), [currentLanguage]);

    useEffect(() => {
        fetchCompanies();
    }, []);

    useEffect(() => {
        const syncLanguage = () => {
            const lang = getSelectedLanguage();
            if (lang !== currentLanguage) setCurrentLanguage(lang);
        };
        window.addEventListener("storage", syncLanguage);
        const intervalId = window.setInterval(syncLanguage, 500);
        return () => {
            window.removeEventListener("storage", syncLanguage);
            window.clearInterval(intervalId);
        };
    }, [currentLanguage]);

    const fetchCompanies = async () => {
        try {
            setLoading(true);
            const data = await getAllCompanyIU();
            setCompanies(data);
        } catch {
            showNotification("error", t.fetchError);
        } finally {
            setLoading(false);
        }
    };

    const showNotification = (
        type: "success" | "error",
        message: string
    ) => {
        setNotification({type, message});
        setTimeout(() => setNotification(null), 4000);
    };

    // ✅ CREATE
    const handleCreateCompany = async () => {
        if (!formData.company_name || !formData.iu) {
            showNotification("error", t.fillFields);
            return;
        }

        try {
            const newCompany = await createCompanyIU(formData);
            setCompanies((prev) => [...prev, newCompany]);
            showNotification(
                "success",
                t.createSuccess(newCompany.company_name)
            );
            setShowCreateModal(false);
            setFormData({company_name: "", iu: ""});
        } catch (err) {
            showNotification("error", t.createError);
        }
    };

    // ✅ UPDATE
    const handleUpdateCompany = async () => {
        if (!editingCompany) return;

        try {
            const updated = await updateCompanyIU(editingCompany.id, formData);
            setCompanies((prev) =>
                prev.map((c) => (c.id === updated.id ? updated : c))
            );
            showNotification("success", t.updateSuccess);
            setShowEditModal(false);
            setEditingCompany(null);
            setFormData({company_name: "", iu: ""});
        } catch {
            showNotification("error", t.updateError);
        }
    };

    // ✅ DELETE
    const handleDeleteCompany = async (id: number, name: string) => {
        if (!window.confirm(t.deleteConfirm(name))) return;

        try {
            await deleteCompanyIU(id);
            setCompanies((prev) => prev.filter((c) => c.id !== id));
            showNotification("success", t.deleteSuccess(name));
        } catch {
            showNotification("error", t.deleteError);
        }
    };

    // ✅ UPLOAD
    const handleFileUpload = async (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            setUploading(true);
            await uploadCompanyIU(file);
            await fetchCompanies();
            showNotification("success", t.uploadSuccess);
        } catch {
            showNotification("error", t.uploadError);
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    };

    const openEditModal = (company: CompanyIUResponse) => {
        setEditingCompany(company);
        setFormData({
            company_name: company.company_name,
            iu: company.iu,
        });
        setShowEditModal(true);
    };

    /* ================= UI (UNCHANGED except modal usage) ================= */

    return (
        <div className="min-h-screen p-6">
            <div className="max-w-7xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-4xl font-bold text-slate-800 mb-2">{t.title}</h1>
                    <p className="text-slate-600">{t.subtitle}</p>
                </div>

                {notification && (
                    <div className={`mb-6 p-4 rounded-lg flex items-center gap-3 ${
                        notification.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'
                    }`}>
                        {notification.type === 'success' ? <Check className="w-5 h-5"/> :
                            <AlertCircle className="w-5 h-5"/>}
                        <span>{notification.message}</span>
                    </div>
                )}

                <div className="mb-6 flex gap-3 flex-wrap">
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-md hover:shadow-lg"
                    >
                        <Plus className="w-5 h-5"/>
                        {t.addCompany}
                    </button>

                    <label
                        className="flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors shadow-md hover:shadow-lg cursor-pointer">
                        <Upload className="w-5 h-5"/>
                        {uploading ? t.uploading : t.uploadButton}
                        <input
                            type="file"
                            accept=".csv,.xlsx"
                            onChange={handleFileUpload}
                            disabled={uploading}
                            className="hidden"
                        />
                    </label>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center h-64">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
                    </div>
                ) : companies.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-xl shadow-sm">
                        <Building2 className="w-16 h-16 text-slate-300 mx-auto mb-4"/>
                        <h3 className="text-xl font-semibold text-slate-700 mb-2">{t.noCompaniesTitle}</h3>
                        <p className="text-slate-500">{t.noCompaniesSubtitle}</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {companies.map((company) => (
                            <div
                                key={company.id}
                                className="bg-white rounded-xl shadow-md hover:shadow-xl transition-shadow p-6 border border-slate-200"
                            >
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div
                                            className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center">
                                            <Building2 className="w-6 h-6 text-blue-600"/>
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-lg text-slate-800">{company.company_name}</h3>
                                            <span className="text-sm text-slate-500">{t.idLabel}: {company.id}</span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => openEditModal(company)}
                                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                            title={t.editTooltip}
                                        >
                                            <Edit2 className="w-4 h-4"/>
                                        </button>
                                        <button
                                            onClick={() => handleDeleteCompany(company.id, company.company_name)}
                                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            title={t.deleteTooltip}
                                        >
                                            <Trash2 className="w-4 h-4"/>
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-medium text-slate-600">IU:</span>
                                        <span
                                            className="text-sm font-mono bg-slate-100 px-3 py-1 rounded text-slate-800">{company.iu}</span>
                                    </div>
                                    <div className="text-xs text-slate-500 pt-2 border-t">
                                        {t.createdLabel}: {new Date(company.created_at).toLocaleDateString(locale)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* -------------------------
            Create Modal (uses Modal portal)
           ------------------------- */}
                <Modal
                    open={showCreateModal}
                    onClose={() => {
                        setShowCreateModal(false);
                        setFormData({company_name: "", iu: ""});
                    }}
                >
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-2xl font-bold text-slate-800">{t.addNewCompanyTitle}</h2>
                        <button
                            onClick={() => {
                                setShowCreateModal(false);
                                setFormData({company_name: "", iu: ""});
                            }}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                            <X className="w-5 h-5"/>
                        </button>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                {t.companyNameLabel}
                            </label>
                            <input
                                type="text"
                                value={formData.company_name}
                                onChange={(e) => setFormData({...formData, company_name: e.target.value})}
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                placeholder={t.companyNamePlaceholder}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                {t.iuLabel}
                            </label>
                            <input
                                type="text"
                                value={formData.iu}
                                onChange={(e) => setFormData({...formData, iu: e.target.value})}
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                placeholder={t.iuPlaceholder}
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button
                                onClick={() => {
                                    setShowCreateModal(false);
                                    setFormData({company_name: "", iu: ""});
                                }}
                                className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
                            >
                                {t.cancel}
                            </button>
                            <button
                                onClick={handleCreateCompany}
                                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                            >
                                {t.createCompany}
                            </button>
                        </div>
                    </div>
                </Modal>

                {/* -------------------------
            Edit Modal (uses Modal portal)
           ------------------------- */}
                <Modal
                    open={showEditModal && !!editingCompany}
                    onClose={() => {
                        setShowEditModal(false);
                        setEditingCompany(null);
                        setFormData({company_name: "", iu: ""});
                    }}
                >
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-2xl font-bold text-slate-800">{t.editCompanyTitle}</h2>
                        <button
                            onClick={() => {
                                setShowEditModal(false);
                                setEditingCompany(null);
                                setFormData({company_name: "", iu: ""});
                            }}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                            <X className="w-5 h-5"/>
                        </button>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                {t.companyNameLabel}
                            </label>
                            <input
                                type="text"
                                value={formData.company_name}
                                onChange={(e) => setFormData({...formData, company_name: e.target.value})}
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                placeholder={t.companyNamePlaceholder}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                {t.iuLabel}
                            </label>
                            <input
                                type="text"
                                value={formData.iu}
                                onChange={(e) => setFormData({...formData, iu: e.target.value})}
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                placeholder={t.iuPlaceholder}
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button
                                onClick={() => {
                                    setShowEditModal(false);
                                    setEditingCompany(null);
                                    setFormData({company_name: "", iu: ""});
                                }}
                                className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
                            >
                                {t.cancel}
                            </button>
                            <button
                                onClick={handleUpdateCompany}
                                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                            >
                                {t.updateCompany}
                            </button>
                        </div>
                    </div>
                </Modal>
            </div>
        </div>
    );
};

export default GovFlowCompanies;
