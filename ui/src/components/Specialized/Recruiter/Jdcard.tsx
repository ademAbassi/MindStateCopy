import React, { useState } from 'react';
import { JobDescriptionSummary } from './types';
import { deleteJobDescription } from '../../../api/recruiter/jobDescription';
import './JDCard.css';

interface JDCardProps {
  jd: JobDescriptionSummary;
  onView: (jdId: number) => void;
  onDelete?: () => void;
  onMatch: (jdId: number) => void;
  isMatching?: boolean;                  // ⬅️ NOUVELLE PROP
}

const JDCard: React.FC<JDCardProps> = ({ jd, onView, onDelete, onMatch, isMatching }) => {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    const confirmed = window.confirm(
      `Are you sure you want to delete this Job Description?\n\nFilename: ${
        jd.filename || 'Untitled'
      }\nPosition: ${jd.category_specific || 'N/A'}\n\nThis action cannot be undone and will also delete all associated matches.`
    );

    if (!confirmed) return;

    try {
      setIsDeleting(true);
      await deleteJobDescription(jd.id);
      if (onDelete) onDelete(); // Trigger parent refresh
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
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="jd-card">
      <div className="jd-card-header">
        <div className="jd-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M9 4C7.89543 4 7 4.89543 7 6V8H5C3.89543 8 3 8.89543 3 10V20C3 21.1046 3.89543 22 5 22H19C20.1046 22 21 21.1046 21 20V10C21 8.89543 20.1046 8 19 8H17V6C17 4.89543 16.1046 4 15 4H9Z"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </div>

        <button className="view-btn" onClick={() => onView(jd.id)} title="View JD Details">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M10 3C5 3 1.73 7.11 1 10c.73 2.89 4 7 9 7s8.27-4.11 9-7c-.73-2.89-4-7-9-7zm0 12a5 5 0 110-10 5 5 0 010 10zm0-8a3 3 0 100 6 3 3 0 000-6z" />
          </svg>
        </button>

        <button
          onClick={handleDelete}
          className="delete-btn"
          title="Delete JD"
          disabled={isDeleting}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
        </button>

        {/* NEW: Find CV button (symmetric to "Find Opportunities" on CV side) */}
    <button
  onClick={(e) => {
    e.stopPropagation();
    if (!isMatching) {
      console.log('FIND CV CLICKED:', jd.id);
      onMatch(jd.id);
    }
  }}
  className={`flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 active:bg-blue-800 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors ${isMatching ? 'bg-blue-700' : ''}`}
  title="Find Matching CVs"
  disabled={isMatching || isDeleting}
>
  {isMatching ? (
    <>
      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
      <span>Finding CVs...</span>
    </>
  ) : (
    <>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path d="M8.5 3a5.5 5.5 0 014.39 8.9l3.6 3.6a1 1 0 01-1.42 1.42l-3.6-3.6A5.5 5.5 0 118.5 3zm0 2a3.5 3.5 0 100 7 3.5 3.5 0 000-7z" />
        <path d="M14 14l4 4m-4-4h3v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>Find CV</span>
    </>
  )}
</button>

      </div>

      <div className="jd-card-body">
        <h3 className="jd-filename" title={jd.filename || 'Untitled'}>
          {jd.filename || 'Untitled Job Description'}
        </h3>
        <p className="jd-resource-id">ID: {jd.resource_id}</p>

        <div className="jd-details">
          {jd.category_specific && (
            <div className="jd-detail-item">
              <span className="detail-label">Position:</span>
              <span className="detail-value">{jd.category_specific}</span>
            </div>
          )}

          {jd.category_global && (
            <div className="jd-detail-item">
              <span className="detail-label">Domain:</span>
              <span className="detail-value">{jd.category_global}</span>
            </div>
          )}

          {jd.seniorite_souhaitee && (
            <div className="jd-detail-item">
              <span className="detail-label">Seniority:</span>
              <span className="detail-value">
                <span className={`badge badge-${jd.seniorite_souhaitee.toLowerCase()}`}>
                  {jd.seniorite_souhaitee}
                </span>
              </span>
            </div>
          )}

          {jd.stack_principal && (
            <div className="jd-detail-item">
              <span className="detail-label">Main Stack:</span>
              <span className="detail-value">{jd.stack_principal}</span>
            </div>
          )}
        </div>
      </div>

      <div className="jd-card-footer">
        <div className="footer-info">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
            <path d="M7 0C5.14348 0 3.36301 0.737498 2.05025 2.05025C0.737498 3.36301 0 5.14348 0 7C0 8.85652 0.737498 10.637 2.05025 11.9497C3.36301 13.2625 5.14348 14 7 14C8.85652 14 10.637 13.2625 11.9497 11.9497C13.2625 10.637 14 8.85652 14 7C14 5.14348 13.2625 3.36301 11.9497 2.05025C10.637 0.737498 8.85652 0 7 0ZM7.7 10.5H6.3V6.3H7.7V10.5ZM7.7 4.9H6.3V3.5H7.7V4.9Z" />
          </svg>
          <span>Added {formatDate(jd.created_at)}</span>
        </div>
      </div>
    </div>
  );
};

export default JDCard;
