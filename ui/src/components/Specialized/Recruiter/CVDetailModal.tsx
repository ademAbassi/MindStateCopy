import React, { useState } from 'react';
import { CVDetail } from './types';
import { deleteCV } from '../../../api/recruiter/cv';
import './CVDetailModal.css';

interface CVDetailModalProps {
  cv: CVDetail;
  onClose: () => void;
  onDelete?: () => void; // Callback to refresh list after deletion
}

const CVDetailModal: React.FC<CVDetailModalProps> = ({ cv, onClose, onDelete }) => {
const [isDeleting, setIsDeleting] = useState(false);

const handleDelete = async () => {
    const confirmed = window.confirm(
        `Are you sure you want to delete this Job Description?\n\nFilename: ${cv.file_path || 'Untitled'}\nPosition: ${cv.category_specific || 'N/A'}\n\nThis action cannot be undone and will also delete all associated matches.`
    );

    if (!confirmed) return;

    try {
        setIsDeleting(true);
        await deleteCV(cv.id);
        onClose(); // Close modal first
        if (onDelete) onDelete(); // Then refresh parent list
    } catch (error) {
        console.error('Error deleting JD:', error);
        alert('Failed to delete Job Description. Please try again.');
        setIsDeleting(false);
    }
};
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderList = (items: any[] | null | undefined, emptyText: string = 'Not specified') => {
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
              <h2 className="modal-title">CV Details</h2>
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
            <h3 className="section-title">Basic Information</h3>
            <div className="detail-grid">
              <div className="detail-field">
                <label>Category (Specific)</label>
                <p>{cv.category_specific || 'Not specified'}</p>
              </div>
              <div className="detail-field">
                <label>Category (Global)</label>
                <p>{cv.category_global || 'Not specified'}</p>
              </div>
              <div className="detail-field">
                <label>Seniority</label>
                <p>
                  {cv.seniorite ? (
                    <span className={`badge badge-${cv.seniorite.toLowerCase()}`}>
                      {cv.seniorite}
                    </span>
                  ) : (
                    'Not specified'
                  )}
                </p>
              </div>
              <div className="detail-field">
                <label>Years of Experience</label>
                <p>{cv.annee_experience !== null ? `${cv.annee_experience} years` : 'Not specified'}</p>
              </div>
              <div className="detail-field">
                <label>Main Stack</label>
                <p>{cv.stack_principal || 'Not specified'}</p>
              </div>
              <div className="detail-field">
                <label>Skills Freshness</label>
                <p>{cv.fraicheur_competences || 'Not specified'}</p>
              </div>
            </div>
          </div>

          <div className="detail-section">
            <h3 className="section-title">Core Skills</h3>
            {renderList(cv.competences_principales, 'No core skills listed')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Peripheral Skills</h3>
            {renderList(cv.competences_peripheriques, 'No peripheral skills listed')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Previous Experience</h3>
            {renderList(cv.experiences_precedentes, 'No previous experience listed')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Experience Sectors</h3>
            {renderList(cv.secteur_experience, 'No sectors specified')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Languages</h3>
            {renderList(cv.langues, 'No languages specified')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Education & Certifications</h3>
            {renderList(cv.diplomes_formations_certificats, 'No education or certifications listed')}
          </div>

          {cv.raw_text && (
            <div className="detail-section">
              <h3 className="section-title">Raw Text</h3>
              <div className="raw-text-container">
                <pre className="raw-text">{cv.raw_text}</pre>
              </div>
            </div>
          )}

          <div className="detail-section">
            <div className="detail-field">
              <label>Created At</label>
              <p>{formatDate(cv.created_at)}</p>
            </div>
            {cv.file_path && (
              <div className="detail-field">
                <label>File Path</label>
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
                {isDeleting ? 'Deleting...' : 'Delete CV'}
          </button>
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default CVDetailModal;