import React from 'react';
import { MatchDetail } from './types';
import './MatchDetailModal.css';
import { downloadCV } from '../../../api/recruiter/cv';
import { Download } from 'lucide-react';

interface MatchDetailModalProps {
    match: MatchDetail;
    onClose: () => void;
}

const MatchDetailModal: React.FC<MatchDetailModalProps> = ({ match, onClose }) => {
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

    const formatScore = (score?: number) => {
        if (score === undefined || score === null) return 'N/A';
        return `${(score * 100).toFixed(1)}%`;
    };

    const getScoreColor = (score?: number) => {
        if (!score) return '#94a3b8';
        if (score >= 0.8) return '#10b981';
        if (score >= 0.6) return '#f59e0b';
        return '#ef4444';
    };
    const handleDownloadCV = async (cvId: number, cvResourceId?: string, cvCategory?: string) => {
        try {
          // Générer un nom de fichier significatif
          const filename = cvCategory 
            ? `CV_${cvCategory.replace(/\s+/g, '_')}_${cvResourceId || cvId}.pdf`
            : `CV_${cvResourceId || cvId}.pdf`;
          
          await downloadCV(cvId, filename);
        } catch (error) {
          console.error('Error downloading CV:', error);
          // Fallback: ouvrir dans un nouvel onglet
          const downloadUrl = `${import.meta.env.VITE_AI_URL || ''}/api/cvs/${cvId}/download`;
          window.open(downloadUrl, '_blank');
        }
      };
      
    const scores = match.scores || {};

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-container" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div className="modal-title-section">
                        <div className="modal-icon">
                            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                                <path d="M13 7L11 12L13 17M17 12H7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                <circle cx="14" cy="14" r="12" stroke="currentColor" strokeWidth="2" />
                            </svg>
                        </div>
                        <div>
                            <h2 className="modal-title">Match Details</h2>
                            <p className="modal-subtitle">Match ID: {match.match_id}</p>
                        </div>
                    </div>
                    <button className="modal-close-btn" onClick={onClose}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path d="M18 6L6 18M6 6L18 18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                </div>

                <div className="modal-body">
                    {/* CV and JD Summary */}
                    <div className="match-summary">
                        <div className="summary-section">
                            <h3 className="section-title">CV Information</h3>
                            <div className="detail-grid">
                                <div className="detail-field">
                                    <label>Resource ID</label>
                                    <p className="resource-id">{match.cv.resource_id}</p>
                                </div>
                                 {/* CTA Button */}
                <button className="view-offer-btn" onClick={() =>
        handleDownloadCV(match.cv.id, match.cv.resource_id, match.cv.category_specific)
      }
    >
      <span>Télécharger CV</span>
      <Download size={18} className="ml-2" />
    </button>
                                <div className="detail-field">
                                    <label>Category (Specific)</label>
                                    <p>{match.cv.category_specific || 'N/A'}</p>
                                </div>
                                <div className="detail-field">
                                    <label>Category (Global)</label>
                                    <p>{match.cv.category_global || 'N/A'}</p>
                                </div>
                                <div className="detail-field">
                                    <label>Seniority</label>
                                    <p>{match.cv.seniorite || 'N/A'}</p>
                                </div>
                                <div className="detail-field">
                                    <label>Years of Experience</label>
                                    <p>{match.cv.annee_experience !== undefined ? `${match.cv.annee_experience} years` : 'N/A'}</p>
                                </div>
                            </div>
                        </div>

                        <div className="summary-section">
                            <h3 className="section-title">Job Description Information</h3>
                            <div className="detail-grid">
                                <div className="detail-field">
                                    <label>Resource ID</label>
                                    <p className="resource-id">{match.job_description.resource_id}</p>
                                </div>
                                <div className="detail-field">
                                    <label>Position (Specific)</label>
                                    <p>{match.job_description.category_specific || 'N/A'}</p>
                                </div>
                                <div className="detail-field">
                                    <label>Domain (Global)</label>
                                    <p>{match.job_description.category_global || 'N/A'}</p>
                                </div>
                                <div className="detail-field">
                                    <label>Desired Seniority</label>
                                    <p>{match.job_description.seniorite_souhaitee || 'N/A'}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Scoring Breakdown */}
                    <div className="detail-section">
                        <h3 className="section-title">Scoring Breakdown</h3>
                        <div className="scores-grid">
                            <div className="score-item">
                                <div className="score-label">Category Match</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.category_match_score) }}>
                                    {formatScore(scores.category_match_score)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.category_match_score || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.category_match_score)
                                        }}
                                    ></div>
                                </div>
                            </div>

                            <div className="score-item">
                                <div className="score-label">Core Skills</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.matching_competences_principales) }}>
                                    {formatScore(scores.matching_competences_principales)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.matching_competences_principales || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.matching_competences_principales)
                                        }}
                                    ></div>
                                </div>
                            </div>

                            <div className="score-item">
                                <div className="score-label">Peripheral Skills</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.matching_competences_peripheriques) }}>
                                    {formatScore(scores.matching_competences_peripheriques)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.matching_competences_peripheriques || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.matching_competences_peripheriques)
                                        }}
                                    ></div>
                                </div>
                            </div>

                            <div className="score-item">
                                <div className="score-label">Global Competences</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.matching_competences_global) }}>
                                    {formatScore(scores.matching_competences_global)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.matching_competences_global || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.matching_competences_global)
                                        }}
                                    ></div>
                                </div>
                            </div>

                            <div className="score-item">
                                <div className="score-label">Seniority Match</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.matching_seniorite) }}>
                                    {formatScore(scores.matching_seniorite)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.matching_seniorite || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.matching_seniorite)
                                        }}
                                    ></div>
                                </div>
                            </div>

                            <div className="score-item">
                                <div className="score-label">Sector Match</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.matching_secteur) }}>
                                    {formatScore(scores.matching_secteur)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.matching_secteur || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.matching_secteur)
                                        }}
                                    ></div>
                                </div>
                            </div>

                            <div className="score-item global-score">
                                <div className="score-label">Global Score</div>
                                <div className="score-value" style={{ color: getScoreColor(scores.score_global) }}>
                                    {formatScore(scores.score_global)}
                                </div>
                                <div className="score-bar">
                                    <div
                                        className="score-fill"
                                        style={{
                                            width: `${(scores.score_global || 0) * 100}%`,
                                            backgroundColor: getScoreColor(scores.score_global)
                                        }}
                                    ></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Recommendation and Comments */}
                    {(match.recommendation || match.commentaire) && (
                        <div className="detail-section">
                            <h3 className="section-title">Recommendation</h3>
                            {match.recommendation && (
                                <div className="recommendation-box">
                                    <span className={`recommendation-badge recommendation-${match.recommendation.toLowerCase().replace(' ', '-')}`}>
                                        {match.recommendation}
                                    </span>
                                </div>
                            )}
                            {match.commentaire && (
                                <div className="comment-box">
                                    <p>{match.commentaire}</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Metadata */}
                    <div className="detail-section">
                        <div className="detail-field">
                            <label>Match Created</label>
                            <p>{formatDate(match.created_at)}</p>
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button className="btn-secondary" onClick={onClose}>
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default MatchDetailModal;
