import React, { useMemo, useState } from 'react';
import { CVSummary } from './types';
import { deleteCV } from '../../../api/recruiter/cv';
import './CVCard.css';
import { useRecruiterLanguage } from './recruiterI18n';

interface CVCardProps {
  cv: CVSummary;
  onView: (cvId: number) => void;
  onMatch: (id: number) => void;
  onDelete?: () => void;
  isMatching?: boolean;            // ⬅️ NOUVELLE PROP
}

const cvCardTranslations = {
  Français: {
    confirmDelete:
      "Êtes-vous sûr de vouloir supprimer ce CV ?\n\nNom du fichier : {filename}\nPoste : {position}\n\nCette action est irréversible et supprimera toutes les correspondances associées.",
    deleteError: "Échec de suppression du CV. Veuillez réessayer.",
    viewTitle: "Voir les détails du CV",
    deleteTitle: "Supprimer CV",
    findTitle: "Trouver des opportunités correspondantes",
    finding: "Recherche d'opportunités...",
    findOpportunities: "Trouver des opportunités",
    untitled: "Sans titre",
    untitledCv: "CV sans titre",
    positionLabel: "Position:",
    domainLabel: "Domaine:",
    seniorityLabel: "Séniorité:",
    experienceLabel: "Expérience:",
    yearSingle: "an",
    yearPlural: "ans",
    added: "Ajouté le",
  },
  English: {
    confirmDelete:
      "Are you sure you want to delete this CV?\n\nFilename: {filename}\nPosition: {position}\n\nThis action cannot be undone and will also delete all associated matches.",
    deleteError: "Failed to delete CV. Please try again.",
    viewTitle: "View CV details",
    deleteTitle: "Delete CV",
    findTitle: "Find matching opportunities",
    finding: "Finding opportunities...",
    findOpportunities: "Find opportunities",
    untitled: "Untitled",
    untitledCv: "Untitled CV",
    positionLabel: "Position:",
    domainLabel: "Domain:",
    seniorityLabel: "Seniority:",
    experienceLabel: "Experience:",
    yearSingle: "year",
    yearPlural: "years",
    added: "Added",
  },
  Espagnol: {
    confirmDelete:
      "¿Seguro que deseas eliminar este CV?\n\nNombre del archivo: {filename}\nPuesto: {position}\n\nEsta acción no se puede deshacer y eliminará todas las coincidencias asociadas.",
    deleteError: "No se pudo eliminar el CV. Inténtalo de nuevo.",
    viewTitle: "Ver detalles del CV",
    deleteTitle: "Eliminar CV",
    findTitle: "Buscar oportunidades relacionadas",
    finding: "Buscando oportunidades...",
    findOpportunities: "Buscar oportunidades",
    untitled: "Sin título",
    untitledCv: "CV sin título",
    positionLabel: "Posición:",
    domainLabel: "Dominio:",
    seniorityLabel: "Senioridad:",
    experienceLabel: "Experiencia:",
    yearSingle: "año",
    yearPlural: "años",
    added: "Agregado el",
  },
  Deutsch: {
    confirmDelete:
      "Möchten Sie dieses CV wirklich löschen?\n\nDateiname: {filename}\nPosition: {position}\n\nDiese Aktion kann nicht rückgängig gemacht werden und löscht alle zugehörigen Matches.",
    deleteError: "CV konnte nicht gelöscht werden. Bitte versuchen Sie es erneut.",
    viewTitle: "CV-Details ansehen",
    deleteTitle: "CV löschen",
    findTitle: "Passende Angebote finden",
    finding: "Suche nach Angeboten...",
    findOpportunities: "Angebote finden",
    untitled: "Ohne Titel",
    untitledCv: "CV ohne Titel",
    positionLabel: "Position:",
    domainLabel: "Bereich:",
    seniorityLabel: "Seniorität:",
    experienceLabel: "Erfahrung:",
    yearSingle: "Jahr",
    yearPlural: "Jahre",
    added: "Hinzugefügt am",
  },
};

const getCvCardTranslations = (language: string) => {
  return cvCardTranslations[language as keyof typeof cvCardTranslations] || cvCardTranslations.Français;
};

const CVCard: React.FC<CVCardProps> = ({ cv, onView, onMatch, onDelete, isMatching }) => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getCvCardTranslations(currentLanguage), [currentLanguage]);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    const confirmed = window.confirm(
      t.confirmDelete
        .replace("{filename}", cv.filename || t.untitled)
        .replace("{position}", cv.category_specific || "N/A")
    );

    if (!confirmed) return;

    try {
      setIsDeleting(true);
      await deleteCV(cv.id);
      if (onDelete) onDelete();  // Trigger parent refresh
    } catch (error) {
      console.error('Error deleting CV:', error);
      alert(t.deleteError);
      setIsDeleting(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="cv-card">
      <div className="cv-card-header">
        <div className="cv-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M9 12H15M9 16H15M17 21H7C5.89543 21 5 20.1046 5 19V5C5 3.89543 5.89543 3 7 3H12.5858C12.851 3 13.1054 3.10536 13.2929 3.29289L18.7071 8.70711C18.8946 8.89464 19 9.149 19 9.41421V19C19 20.1046 18.1046 21 17 21Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <button className="view-btn" onClick={() => onView(cv.id)} title={t.viewTitle}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M10 3C5 3 1.73 7.11 1 10c.73 2.89 4 7 9 7s8.27-4.11 9-7c-.73-2.89-4-7-9-7zm0 12a5 5 0 110-10 5 5 0 010 10zm0-8a3 3 0 100 6 3 3 0 000-6z" />
          </svg>
        </button>
        <button
          onClick={handleDelete}
          className="delete-btn"
          title={t.deleteTitle}
          disabled={isDeleting}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        </button>
        <button
  onClick={(e) => {
    e.stopPropagation();
    if (!isMatching) {
      console.log("MATCH CLICKED: ", cv.id);
      onMatch(cv.id);
    }
  }}
  className={`btn-match ${isMatching ? 'btn-match-loading' : ''}`}
  title={t.findTitle}
  disabled={isDeleting || isMatching}
>
  {isMatching ? (
    <>
      <span className="btn-spinner" aria-hidden="true" />
      <span>{t.finding}</span>
    </>
  ) : (
    <>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path d="M8.5 3a5.5 5.5 0 014.39 8.9l3.6 3.6a1 1 0 01-1.42 1.42l-3.6-3.6A5.5 5.5 0 118.5 3zm0 2a3.5 3.5 0 100 7 3.5 3.5 0 000-7z" />
        <path d="M14 14l4 4m-4-4h3v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>{t.findOpportunities}</span>
    </>
  )}
</button>

      </div>

      <div className="cv-card-body">
        <h3 className="cv-filename" title={cv.filename || t.untitled}>
          {cv.filename || t.untitledCv}
        </h3>
        <p className="cv-resource-id">ID: {cv.resource_id}</p>

        <div className="cv-details">
          {cv.category_specific && (
            <div className="cv-detail-item">
              <span className="detail-label">{t.positionLabel}</span>
              <span className="detail-value">{cv.category_specific}</span>
            </div>
          )}

          {cv.category_global && (
            <div className="cv-detail-item">
              <span className="detail-label">{t.domainLabel}</span>
              <span className="detail-value">{cv.category_global}</span>
            </div>
          )}

          {cv.seniorite && (
            <div className="cv-detail-item">
              <span className="detail-label">{t.seniorityLabel}</span>
              <span className="detail-value">
                <span className={`badge badge-${cv.seniorite.toLowerCase()}`}>
                  {cv.seniorite}
                </span>
              </span>
            </div>
          )}

          {cv.annee_experience !== null && cv.annee_experience !== undefined && (
            <div className="cv-detail-item">
              <span className="detail-label">{t.experienceLabel}</span>
              <span className="detail-value">
                {cv.annee_experience} {cv.annee_experience === 1 ? t.yearSingle : t.yearPlural}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="cv-card-footer">
        <div className="footer-info">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
            <path d="M7 0C5.14348 0 3.36301 0.737498 2.05025 2.05025C0.737498 3.36301 0 5.14348 0 7C0 8.85652 0.737498 10.637 2.05025 11.9497C3.36301 13.2625 5.14348 14 7 14C8.85652 14 10.637 13.2625 11.9497 11.9497C13.2625 10.637 14 8.85652 14 7C14 5.14348 13.2625 3.36301 11.9497 2.05025C10.637 0.737498 8.85652 0 7 0ZM7.7 10.5H6.3V6.3H7.7V10.5ZM7.7 4.9H6.3V3.5H7.7V4.9Z" />
          </svg>
          <span>{t.added} {formatDate(cv.created_at)}</span>
        </div>
      </div>
    </div>
  );
};

export default CVCard;
