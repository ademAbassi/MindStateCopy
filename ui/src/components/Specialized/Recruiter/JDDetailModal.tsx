import React, { useState } from 'react';
import { JobDescriptionDetail } from './types';
import { deleteJobDescription } from '../../../api/recruiter/jobDescription';
import './JDDetailModal.css';

interface JDDetailModalProps {
  jd: JobDescriptionDetail;
  onClose: () => void;
  onDelete?: () => void; // Callback to refresh list after deletion
}

const JDDetailModal: React.FC<JDDetailModalProps> = ({ jd, onClose, onDelete }) => {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    const confirmed = window.confirm(
      `Are you sure you want to delete this Job Description?\n\nFilename: ${jd.file_path || 'Untitled'}\nPosition: ${jd.category_specific || 'N/A'}\n\nThis action cannot be undone and will also delete all associated matches.`
    );

    if (!confirmed) return;

    try {
      setIsDeleting(true);
      await deleteJobDescription(jd.id);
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
                  d="M10.5 4.66667C9.30653 4.66667 8.16667 5.13958 7.16667 6V8H5.83333C4.54467 8 3.5 9.04467 3.5 10.3333V22.1667C3.5 23.4553 4.54467 24.5 5.83333 24.5H22.1667C23.4553 24.5 24.5 23.4553 24.5 22.1667V10.3333C24.5 9.04467 23.4553 8 22.1667 8H19.8333V6C19.8333 4.71134 18.7887 3.66667 17.5 3.66667H10.5V4.66667Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <h2 className="modal-title">Job Description Details</h2>
              <p className="modal-subtitle">ID: {jd.resource_id}</p>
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
                <label>Position (Specific)</label>
                <p>{jd.category_specific || 'Not specified'}</p>
              </div>
              <div className="detail-field">
                <label>Domain (Global)</label>
                <p>{jd.category_global || 'Not specified'}</p>
              </div>
              <div className="detail-field">
                <label>Desired Seniority</label>
                <p>
                  {jd.seniorite_souhaitee ? (
                    <span className={`badge badge-${jd.seniorite_souhaitee.toLowerCase()}`}>
                      {jd.seniorite_souhaitee}
                    </span>
                  ) : (
                    'Not specified'
                  )}
                </p>
              </div>
              <div className="detail-field">
                <label>Main Stack</label>
                <p>{jd.stack_principal || 'Not specified'}</p>
              </div>
            </div>
          </div>

          <div className="detail-section">
            <h3 className="section-title">Core Skills Required</h3>
            {renderList(jd.competences_principales, 'No core skills listed')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Peripheral Skills</h3>
            {renderList(jd.competences_peripheriques, 'No peripheral skills listed')}
          </div>

          <div className="detail-section">
            <h3 className="section-title">Target Sectors</h3>
            {renderList(jd.secteurs_cibles, 'No target sectors specified')}
          </div>

          {jd.raw_text && (
            <div className="detail-section">
              <h3 className="section-title">Raw Text</h3>
              <div className="raw-text-container">
                <pre className="raw-text">{jd.raw_text}</pre>
              </div>
            </div>
          )}

          <div className="detail-section">
            <div className="detail-field">
              <label>Created At</label>
              <p>{formatDate(jd.created_at)}</p>
            </div>
            {jd.file_path && (
              <div className="detail-field">
                <label>File Path</label>
                <p className="file-path">{jd.file_path}</p>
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
            {isDeleting ? 'Deleting...' : 'Delete Job Description'}
          </button>
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default JDDetailModal;