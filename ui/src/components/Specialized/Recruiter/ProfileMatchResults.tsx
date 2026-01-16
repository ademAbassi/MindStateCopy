import React from 'react';
import { JDMatchResponse } from './types';
import { downloadCV } from '../../../api/recruiter/cv';
import './ProfileMatchResults.css';

interface ProfileMatchResultsProps {
  results: JDMatchResponse;
  onReset: () => void;
}

const ProfileMatchResults: React.FC<ProfileMatchResultsProps> = ({ results, onReset }) => {
  const getScoreColor = (score: number | undefined) => {
    if (!score) return '#6b7280';
    if (score >= 80) return '#10b981';
    if (score >= 60) return '#f59e0b';
    if (score >= 40) return '#ef4444';
    return '#6b7280';
  };

  const getScoreLabel = (score: number | undefined) => {
    if (!score) return 'N/A';
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Fair';
    return 'Low';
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
      const downloadUrl = `${process.env.REACT_APP_API_URL || ''}/api/cvs/${cvId}/download`;
      window.open(downloadUrl, '_blank');
    }
  };

  return (
    <div className="profile-match-results-container">
      <div className="results-header">
        <div className="header-content">
          <h1 className="page-title">Candidate Matching Results</h1>
          <p className="page-subtitle">
            Found {results.total_matches_found} matching candidates out of {results.total_profiles_analyzed} profiles analyzed
          </p>
        </div>
        <button className="reset-btn" onClick={onReset}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M4 4L16 16M4 16L16 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span>New Match</span>
        </button>
      </div>

      <div className="results-summary">
        <div className="summary-card">
          <div className="summary-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 4C7.89543 4 7 4.89543 7 6V8H5C3.89543 8 3 8.89543 3 10V20C3 21.1046 3.89543 22 5 22H19C20.1046 22 21 21.1046 21 20V10C21 8.89543 20.1046 8 19 8H17V6C17 4.89543 16.1046 4 15 4H9Z" />
            </svg>
          </div>
          <div className="summary-info">
            <p className="summary-label">Job Description ID</p>
            <p className="summary-value">{results.jd_resource_id}</p>
          </div>
        </div>

        <div className="summary-card">
          <div className="summary-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 21L15 15M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z" />
            </svg>
          </div>
          <div className="summary-info">
            <p className="summary-label">Profiles Analyzed</p>
            <p className="summary-value">{results.total_profiles_analyzed}</p>
          </div>
        </div>

        <div className="summary-card">
          <div className="summary-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 12L11 14L15 10M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" />
            </svg>
          </div>
          <div className="summary-info">
            <p className="summary-label">Matches Found</p>
            <p className="summary-value">{results.total_matches_found}</p>
          </div>
        </div>
      </div>

      {results.matches.length === 0 ? (
        <div className="no-matches">
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
            <path d="M32 20V32M32 36V38" stroke="#cbd5e0" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <h3>No Matching Candidates Found</h3>
          <p>Try adjusting your job requirements or upload a different job description</p>
        </div>
      ) : (
        <div className="profile-matches-grid">
          {results.matches.map((match, index) => (
            <div key={match.cv_id} className="profile-match-card">
              <div className="match-rank">#{index + 1}</div>

              <div className="match-header">
                <div className="match-header-top">
                  <h3 className="match-title">{match.cv_category || `CV #${match.cv_id}`}</h3>
                  
                  {/* Bouton de téléchargement */}
                  <button 
                    className="download-cv-btn"
                    onClick={() => handleDownloadCV(match.cv_id, match.cv_resource_id, match.cv_category)}
                    title="Download CV"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" 
                        strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M7 10L12 15L17 10" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M12 15V3" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span>Download CV</span>
                  </button>
                </div>
                
                <div 
                  className="match-score"
                  style={{ 
                    background: `linear-gradient(135deg, ${getScoreColor(match.score_global)}, ${getScoreColor(match.score_global)}dd)`,
                    marginTop: '10px'
                  }}
                >
                  <span className="score-value">{match.score_global?.toFixed(1) || 'N/A'}</span>
                  <span className="score-label">{getScoreLabel(match.score_global)}</span>
                </div>
              </div>

              {/*<div className="match-id-info">
                <span className="id-label">Resource ID:</span>
                <span className="id-value">{match.cv_resource_id || 'N/A'}</span>
                <span className="id-label" style={{ marginLeft: '12px' }}>CV ID:</span>
                <span className="id-value">{match.cv_id}</span>
              </div>*/}

              <div className="match-details">
                {match.passed_prefilter !== undefined && (
                  <div className="detail-badge">
                    <span className={`badge ${match.passed_prefilter ? 'badge-success' : 'badge-warning'}`}>
                      {match.passed_prefilter ? '✓ Prefilter Passed' : '✗ Prefilter Not Passed'}
                    </span>
                  </div>
                )}

                {match.category_match_score !== undefined && match.category_match_score !== null && (
                  <div className="detail-item">
                    <span className="detail-label">Category Match:</span>
                    <span className="detail-value">{(match.category_match_score * 100).toFixed(1)}%</span>
                  </div>
                )}

                {match.matching_competences_global && Array.isArray(match.matching_competences_global) && match.matching_competences_global.length > 0 && (
                  <div className="detail-item">
                    <span className="detail-label">Skills Match:</span>
                    <span className="detail-value">{match.matching_competences_global.length} skills</span>
                  </div>
                )}

                {match.matching_seniorite !== undefined && (
                  <div className="detail-item">
                    <span className="detail-label">Seniority Match:</span>
                    <span className="detail-value">
                      {match.matching_seniorite ? (
                        <span className="badge badge-success-small">✓ Match</span>
                      ) : (
                        <span className="badge badge-warning-small">✗ No Match</span>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* GARDER CES SECTIONS - car matching_competences_principales est string[] */}
              {match.matching_competences_principales && Array.isArray(match.matching_competences_principales) && match.matching_competences_principales.length > 0 && (
                <div className="skills-section">
                  <h4 className="skills-title">Core Skills Match</h4>
                  <div className="skills-tags">
                    {match.matching_competences_principales.slice(0, 5).map((skill, idx) => (
                      <span key={idx} className="skill-tag skill-core">{skill}</span>
                    ))}
                    {match.matching_competences_principales.length > 5 && (
                      <span className="skill-tag skill-more">+{match.matching_competences_principales.length - 5} more</span>
                    )}
                  </div>
                </div>
              )}

              {match.matching_competences_peripheriques && Array.isArray(match.matching_competences_peripheriques) && match.matching_competences_peripheriques.length > 0 && (
                <div className="skills-section">
                  <h4 className="skills-title">Peripheral Skills Match</h4>
                  <div className="skills-tags">
                    {match.matching_competences_peripheriques.slice(0, 5).map((skill, idx) => (
                      <span key={idx} className="skill-tag skill-peripheral">{skill}</span>
                    ))}
                    {match.matching_competences_peripheriques.length > 5 && (
                      <span className="skill-tag skill-more">+{match.matching_competences_peripheriques.length - 5} more</span>
                    )}
                  </div>
                </div>
              )}

              {match.matching_secteur && Array.isArray(match.matching_secteur) && match.matching_secteur.length > 0 && (
                <div className="skills-section">
                  <h4 className="skills-title">Sector Match</h4>
                  <div className="skills-tags">
                    {match.matching_secteur.map((sector, idx) => (
                      <span key={idx} className="skill-tag skill-sector">{sector}</span>
                    ))}
                  </div>
                </div>
              )}

              {match.recommendation && (
                <div className="recommendation-section">
                  <div className="recommendation-header">
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                      <path d="M8 0L10 5L15 6L11.5 10L13 15L8 12.5L3 15L4.5 10L1 6L6 5L8 0Z" />
                    </svg>
                    <span>Recommendation</span>
                  </div>
                  <p className="recommendation-text">{match.recommendation}</p>
                </div>
              )}

              {match.commentaire && (
                <div className="comment-section">
                  <p className="comment-text">{match.commentaire}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProfileMatchResults;