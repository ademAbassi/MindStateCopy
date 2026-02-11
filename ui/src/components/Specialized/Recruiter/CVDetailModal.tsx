import React, { useMemo, useState } from 'react';
import { CVDetail } from './types';
import { deleteCV } from '../../../api/recruiter/cv';
import './CVDetailModal.css';
import { getRecruiterLocale, useRecruiterLanguage } from './recruiterI18n';

interface CVDetailModalProps {
  cv: CVDetail;
  onClose: () => void;
  onDelete?: () => void; // Callback to refresh list after deletion
}

const cvDetailTranslations = {
  Français: {
    confirmDelete:
      "Êtes-vous sûr de vouloir supprimer ce CV ?\n\nNom du fichier : {filename}\nPoste : {position}\n\nCette action est irréversible et supprimera toutes les correspondances associées.",
    deleteError: "Échec de suppression du CV. Veuillez réessayer.",
    title: "Détails du CV",
    basicInfo: "Informations de base",
    categorySpecific: "Catégorie (spécifique)",
    categoryGlobal: "Catégorie (globale)",
    seniority: "Séniorité",
    yearsExperience: "Années d'expérience",
    mainStack: "Stack principal",
    skillsFreshness: "Fraîcheur des compétences",
    coreSkills: "Compétences principales",
    peripheralSkills: "Compétences périphériques",
    previousExperience: "Expériences précédentes",
    experienceSectors: "Secteurs d'expérience",
    languages: "Langues",
    education: "Éducation et certifications",
    rawText: "Texte brut",
    createdAt: "Créé le",
    filePath: "Chemin du fichier",
    notSpecified: "Non renseigné",
    noCoreSkills: "Aucune compétence principale listée",
    noPeripheralSkills: "Aucune compétence périphérique listée",
    noPreviousExperience: "Aucune expérience précédente listée",
    noSectors: "Aucun secteur précisé",
    noLanguages: "Aucune langue précisée",
    noEducation: "Aucune formation ou certification listée",
    deleting: "Suppression...",
    deleteAction: "Supprimer CV",
    close: "Fermer",
    yearSingle: "{count} an",
    yearPlural: "{count} ans",
  },
  English: {
    confirmDelete:
      "Are you sure you want to delete this CV?\n\nFilename: {filename}\nPosition: {position}\n\nThis action cannot be undone and will also delete all associated matches.",
    deleteError: "Failed to delete CV. Please try again.",
    title: "CV Details",
    basicInfo: "Basic Information",
    categorySpecific: "Category (Specific)",
    categoryGlobal: "Category (Global)",
    seniority: "Seniority",
    yearsExperience: "Years of Experience",
    mainStack: "Main Stack",
    skillsFreshness: "Skills Freshness",
    coreSkills: "Core Skills",
    peripheralSkills: "Peripheral Skills",
    previousExperience: "Previous Experience",
    experienceSectors: "Experience Sectors",
    languages: "Languages",
    education: "Education & Certifications",
    rawText: "Raw Text",
    createdAt: "Created At",
    filePath: "File Path",
    notSpecified: "Not specified",
    noCoreSkills: "No core skills listed",
    noPeripheralSkills: "No peripheral skills listed",
    noPreviousExperience: "No previous experience listed",
    noSectors: "No sectors specified",
    noLanguages: "No languages specified",
    noEducation: "No education or certifications listed",
    deleting: "Deleting...",
    deleteAction: "Delete CV",
    close: "Close",
    yearSingle: "{count} year",
    yearPlural: "{count} years",
  },
  Espagnol: {
    confirmDelete:
      "¿Seguro que deseas eliminar este CV?\n\nNombre del archivo: {filename}\nPuesto: {position}\n\nEsta acción no se puede deshacer y eliminará todas las coincidencias asociadas.",
    deleteError: "No se pudo eliminar el CV. Inténtalo de nuevo.",
    title: "Detalles del CV",
    basicInfo: "Información básica",
    categorySpecific: "Categoría (específica)",
    categoryGlobal: "Categoría (global)",
    seniority: "Senioridad",
    yearsExperience: "Años de experiencia",
    mainStack: "Stack principal",
    skillsFreshness: "Actualidad de habilidades",
    coreSkills: "Habilidades principales",
    peripheralSkills: "Habilidades periféricas",
    previousExperience: "Experiencia previa",
    experienceSectors: "Sectores de experiencia",
    languages: "Idiomas",
    education: "Educación y certificaciones",
    rawText: "Texto sin procesar",
    createdAt: "Creado el",
    filePath: "Ruta del archivo",
    notSpecified: "No especificado",
    noCoreSkills: "No se listan habilidades principales",
    noPeripheralSkills: "No se listan habilidades periféricas",
    noPreviousExperience: "No se listan experiencias previas",
    noSectors: "No se especifican sectores",
    noLanguages: "No se especifican idiomas",
    noEducation: "No se listan formaciones o certificaciones",
    deleting: "Eliminando...",
    deleteAction: "Eliminar CV",
    close: "Cerrar",
    yearSingle: "{count} año",
    yearPlural: "{count} años",
  },
  Deutsch: {
    confirmDelete:
      "Möchten Sie dieses CV wirklich löschen?\n\nDateiname: {filename}\nPosition: {position}\n\nDiese Aktion kann nicht rückgängig gemacht werden und löscht alle zugehörigen Matches.",
    deleteError: "CV konnte nicht gelöscht werden. Bitte versuchen Sie es erneut.",
    title: "CV-Details",
    basicInfo: "Grundinformationen",
    categorySpecific: "Kategorie (spezifisch)",
    categoryGlobal: "Kategorie (global)",
    seniority: "Seniorität",
    yearsExperience: "Jahre Erfahrung",
    mainStack: "Haupt-Stack",
    skillsFreshness: "Kompetenzaktualität",
    coreSkills: "Hauptkompetenzen",
    peripheralSkills: "Nebenkompetenzen",
    previousExperience: "Bisherige Erfahrung",
    experienceSectors: "Erfahrungsbereiche",
    languages: "Sprachen",
    education: "Ausbildung und Zertifikate",
    rawText: "Rohtext",
    createdAt: "Erstellt am",
    filePath: "Dateipfad",
    notSpecified: "Nicht angegeben",
    noCoreSkills: "Keine Hauptkompetenzen angegeben",
    noPeripheralSkills: "Keine Nebenkompetenzen angegeben",
    noPreviousExperience: "Keine bisherigen Erfahrungen angegeben",
    noSectors: "Keine Bereiche angegeben",
    noLanguages: "Keine Sprachen angegeben",
    noEducation: "Keine Ausbildung oder Zertifikate angegeben",
    deleting: "Wird gelöscht...",
    deleteAction: "CV löschen",
    close: "Schließen",
    yearSingle: "{count} Jahr",
    yearPlural: "{count} Jahre",
  },
};

const getCvDetailTranslations = (language: string) => {
  return cvDetailTranslations[language as keyof typeof cvDetailTranslations] || cvDetailTranslations.Français;
};

const CVDetailModal: React.FC<CVDetailModalProps> = ({ cv, onClose, onDelete }) => {
const currentLanguage = useRecruiterLanguage();
const t = useMemo(() => getCvDetailTranslations(currentLanguage), [currentLanguage]);
const locale = useMemo(() => getRecruiterLocale(currentLanguage), [currentLanguage]);
const [isDeleting, setIsDeleting] = useState(false);

const handleDelete = async () => {
    const confirmed = window.confirm(
        t.confirmDelete
          .replace("{filename}", cv.file_path || t.notSpecified)
          .replace("{position}", cv.category_specific || "N/A")
    );

    if (!confirmed) return;

    try {
        setIsDeleting(true);
        await deleteCV(cv.id);
        onClose(); // Close modal first
        if (onDelete) onDelete(); // Then refresh parent list
    } catch (error) {
        console.error('Error deleting CV:', error);
        alert(t.deleteError);
        setIsDeleting(false);
    }
};
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderList = (items: any[] | null | undefined, emptyText: string = t.notSpecified) => {
    if (!items || items.length === 0) return <span className="empty-value">{emptyText}</span>;
    return (
      <ul className="detail-list">
        {items.map((item, index) => (
          <li key={index}>{typeof item === 'object' ? JSON.stringify(item) : item}</li>
        ))}
      </ul>
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-section">
            <div className="modal-icon">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                <path
                  d="M10.5 14H17.5M10.5 18.5H17.5M19.8333 24.5H8.16667C6.7879 24.5 5.83333 23.5454 5.83333 22.1667V5.83333C5.83333 4.45457 6.7879 3.5 8.16667 3.5H14.8519C15.1593 3.5 15.4541 3.61228 15.6758 3.81396L21.8239 9.29063C22.0456 9.49231 22.1667 9.78702 22.1667 10.0943V22.1667C22.1667 23.5454 21.2121 24.5 19.8333 24.5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <h2 className="modal-title">{t.title}</h2>
              <p className="modal-subtitle">ID: {cv.resource_id}</p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M18 6L6 18M6 6L18 18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          <div className="detail-section">
            <h3 className="section-title">{t.basicInfo}</h3>
            <div className="detail-grid">
              <div className="detail-field">
                <label>{t.categorySpecific}</label>
                <p>{cv.category_specific || t.notSpecified}</p>
              </div>
              <div className="detail-field">
                <label>{t.categoryGlobal}</label>
                <p>{cv.category_global || t.notSpecified}</p>
              </div>
              <div className="detail-field">
                <label>{t.seniority}</label>
                <p>
                  {cv.seniorite ? (
                    <span className={`badge badge-${cv.seniorite.toLowerCase()}`}>
                      {cv.seniorite}
                    </span>
                  ) : (
                    t.notSpecified
                  )}
                </p>
              </div>
              <div className="detail-field">
                <label>{t.yearsExperience}</label>
                <p>
                  {cv.annee_experience !== null
                    ? (cv.annee_experience === 1
                      ? t.yearSingle.replace("{count}", String(cv.annee_experience))
                      : t.yearPlural.replace("{count}", String(cv.annee_experience)))
                    : t.notSpecified}
                </p>
              </div>
              <div className="detail-field">
                <label>{t.mainStack}</label>
                <p>{cv.stack_principal || t.notSpecified}</p>
              </div>
              <div className="detail-field">
                <label>{t.skillsFreshness}</label>
                <p>{cv.fraicheur_competences || t.notSpecified}</p>
              </div>
            </div>
          </div>

          <div className="detail-section">
            <h3 className="section-title">{t.coreSkills}</h3>
            {renderList(cv.competences_principales, t.noCoreSkills)}
          </div>

          <div className="detail-section">
            <h3 className="section-title">{t.peripheralSkills}</h3>
            {renderList(cv.competences_peripheriques, t.noPeripheralSkills)}
          </div>

          <div className="detail-section">
            <h3 className="section-title">{t.previousExperience}</h3>
            {renderList(cv.experiences_precedentes, t.noPreviousExperience)}
          </div>

          <div className="detail-section">
            <h3 className="section-title">{t.experienceSectors}</h3>
            {renderList(cv.secteur_experience, t.noSectors)}
          </div>

          <div className="detail-section">
            <h3 className="section-title">{t.languages}</h3>
            {renderList(cv.langues, t.noLanguages)}
          </div>

          <div className="detail-section">
            <h3 className="section-title">{t.education}</h3>
            {renderList(cv.diplomes_formations_certificats, t.noEducation)}
          </div>

          {cv.raw_text && (
            <div className="detail-section">
              <h3 className="section-title">{t.rawText}</h3>
              <div className="raw-text-container">
                <pre className="raw-text">{cv.raw_text}</pre>
              </div>
            </div>
          )}

          <div className="detail-section">
            <div className="detail-field">
              <label>{t.createdAt}</label>
              <p>{formatDate(cv.created_at)}</p>
            </div>
            {cv.file_path && (
              <div className="detail-field">
                <label>{t.filePath}</label>
                <p className="file-path">{cv.file_path}</p>
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button
                className="btn-danger"
                onClick={handleDelete}
                disabled={isDeleting}
            >
                {isDeleting ? t.deleting : t.deleteAction}
          </button>
          <button className="btn-secondary" onClick={onClose}>
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CVDetailModal;
