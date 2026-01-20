import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ArrowUpRight, TrendingUp, AlertCircle, X, ArrowRight, ArrowDown, TrendingDown } from 'lucide-react';
import './MatchResults.css';
import { JobDescriptionDetail } from './types';
import { getJobDescriptionById } from '../../../api/recruiter/jobDescription';
import { downloadCV } from '../../../api/recruiter/cv';
import { Download } from "lucide-react";
interface Match {
  jd_id: number;
  jd_title: string;
  category_match_score: number;
  matching_competences_principales: number;
  matching_competences_peripheriques: number;
  matching_competences_global: number;
  matching_seniorite: number;
  matching_secteur: number;
  score_global: number;
  recommendation: string;
  commentaire: string;
  passed_prefilter: boolean;
  cv_category?: string;
  cv_id: number;
  cv_resource_id?: string;
}

interface CVMatchResponse {
  cv_id: number;
  cv_resource_id: string;
  total_opportunities_analyzed: number;
  total_matches_found: number;
  matches: Match[];
}

interface MatchResultsProps {
  results: CVMatchResponse | null;
  onReset: () => void;
}

const ProfileMatchResults: React.FC<MatchResultsProps> = ({ results, onReset }) => {
  const [expandedCards, setExpandedCards] = useState<Set<number>>(new Set());
  const toggleExpand = (jdId: number) => {
    setExpandedCards(prev => {
      const newSet = new Set(prev);
      if (newSet.has(jdId)) {
        newSet.delete(jdId);
      } else {
        newSet.add(jdId);
      }
      return newSet;
    });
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
  const getScoreLevel = (score: number): { label: string; color: string; icon: JSX.Element } => {
    if (score >= 0.75) return { 
      label: 'Élevé', 
      color: 'high',
      icon: <TrendingUp size={14} />
    };
    if (score >= 0.50) return { 
      label: 'Moyen', 
      color: 'medium',
      icon: <ArrowRight size={14} />
    };
    return { 
      label: 'Faible', 
      color: 'low',
      icon: <TrendingDown size={14}/>
    };
  };
  const getMetricColor = (value: number) => {
  if (value < 0.5) return "rgba(239, 68, 68, 1)";     // red
  if (value < 0.75) return "rgba(245, 158, 11, 1)";  // orange
  return "rgba(83, 191, 77, 1)";                     // green
};

  const getRecommendationConfig = (recommendation: string): { label: string; color: string; icon: JSX.Element } => {
    const lowerRec = recommendation.toLowerCase();
    
    if (lowerRec.includes('go') || lowerRec.includes('top')) {
      return {
        label: 'Top profil',
        color: 'top-profil',
        icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      };
    }
    
    if (lowerRec.includes('challenger')) {
      return {
        label: 'À challenger',
        color: 'challenger',
        icon: <AlertCircle size={14} />
      };
    }
    
    return {
      label: 'Non pertinent',
      color: 'non-pertinent',
      icon: <X size={14} />
    };
  };

  const calculateStrokeDashoffset = (score: number): number => {
    const circumference = 2 * Math.PI * 45;
    return circumference - (score * circumference);
  };
  

  return (
    <div className="match-results-container">
      <div className="results-header">
        <div className="header-content">
          <h1 className="page-title">Résultats de Matching</h1>
          <p className="page-subtitle">
            {results?.total_matches_found} correspondance(s) trouvée(s) sur {results?.total_opportunities_analyzed} opportunité(s) analysée(s)
          </p>
        </div>
        <button className="reset-btn" onClick={onReset}>
          <span>Nouveau Match</span>
        </button>
      </div>

      {results?.matches.length === 0 ? (
        <div className="no-matches">
          <div className="no-matches-icon">
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
              <path d="M32 20V32M32 36V38" stroke="#cbd5e0" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
          <h3>Aucune correspondance trouvée</h3>
          <p>Essayez d'ajuster vos critères ou téléchargez un autre CV</p>
        </div>
      ) : (
        <div className="matches-grid">
          {results?.matches.map((match) => {
            const scoreLevel = getScoreLevel(match.score_global);
            const recommendationConfig = getRecommendationConfig(match.recommendation);
            const isExpanded = expandedCards.has(match.jd_id);
            
            return (
              <div key={match.jd_id} className="match-card">
                {/* Header */}
                <div className="card-header">
                  <h3 className="job-title">{match.cv_category || `Poste #${match.jd_id}`}</h3>
                  <span className={`prefilter-badge ${match.passed_prefilter ? 'success' : 'warning'}`}>
                    {match.passed_prefilter ? 'Préfiltre réussi' : 'Préfiltre échoué'}
                  </span>
                </div>

                {/* Score and Recommendation Section */}
                <div className="score-recommendation-section">
                  {/* Score Global */}
                  <div className="score-global-container">
                    <div className="score-circle-wrapper">
                      <svg className="score-circle" viewBox="0 0 100 100">
                        <circle
                          className="score-circle-bg"
                          cx="50"
                          cy="50"
                          r="45"
                          fill="none"
                          strokeWidth="8"
                        />
                        <circle
                          className={`score-circle-progress ${scoreLevel.color}`}
                          cx="50"
                          cy="50"
                          r="45"
                          fill="none"
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 45}
                          strokeDashoffset={calculateStrokeDashoffset(match.score_global)}
                          transform="rotate(-90 50 50)"
                        />
                      </svg>
                    </div>
                    <div className="score-info">
  <span className="score-label-text">Score Global</span>
  <div className="score-percentage-row">
    <span className="score-percentage">{(match.score_global * 100).toFixed(1)}%</span>
    <div className={`score-level-badge ${scoreLevel.color}`}>
      {scoreLevel.icon}
      <span>{scoreLevel.label}</span>
    </div>
  </div>
</div>
                  </div>

                  {/* Recommendation */}
                  <div className="recommendation-container">
                    <span className="recommendation-label">Recommendation</span>
                    <div className={`recommendation-badge ${recommendationConfig.color}`}>
                      {recommendationConfig.icon}
                      <span>{recommendationConfig.label}</span>
                    </div>
                  </div>
                </div>

                {/* Metrics Section */}
                <div className="metrics-section">
                  {/* Domaine */}
                  <div className="metric-row">
                    <span className="metric-label">Domaine</span>
                    <div className="metric-bar-container">
                      <div className="metric-bar">
                        <div 
                          className="metric-bar-fill domain" 
                          style={{ width: `${match.category_match_score * 100}%` , background: getMetricColor(match.category_match_score) }}
                        />
                      </div>
                      <span className="metric-value">{match.category_match_score.toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Séniorité */}
                  <div className="metric-row">
                    <span className="metric-label">Séniorité</span>
                    <div className="metric-bar-container">
                      <div className="metric-bar">
                        <div 
                          className="metric-bar-fill seniorite" 
                          style={{ width: `${match.matching_seniorite * 100}%`, background: getMetricColor(match.matching_seniorite)}}
                        />
                      </div>
                      <span className="metric-value">{match.matching_seniorite.toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Secteur */}
                  <div className="metric-row">
                    <span className="metric-label">Secteur</span>
                    <div className="metric-bar-container">
                      <div className="metric-bar">
                        <div 
                          className="metric-bar-fill secteur" 
                          style={{ width: `${match.matching_secteur * 100}%` , background: getMetricColor(match.matching_secteur) }}
                        />
                      </div>
                      <span className="metric-value">{match.matching_secteur.toFixed(1)}</span>
                    </div>
                  </div>
                </div>

                {/* Competences Section */}
                <div className="competences-section">
                  {/* Compétences principales */}
                  <div className="competence-row">
                    <span className="competence-label">Compétences principales</span>
                    <div className="competence-bar-container">
                      <div className="competence-bar">
                        <div 
                          className="competence-bar-fill" 
                          style={{ width: `${match.matching_competences_principales * 100}%` }}
                        />
                      </div>
                      <span className="competence-value">{Math.round(match.matching_competences_principales * 100)}%</span>
                    </div>
                  </div>

                  {/* Compétences périphériques */}
                  <div className="competence-row">
                    <span className="competence-label">Compétences périphériques</span>
                    <div className="competence-bar-container">
                      <div className="competence-bar">
                        <div 
                          className="competence-bar-fill" 
                          style={{ width: `${match.matching_competences_peripheriques * 100}%` }}
                        />
                      </div>
                      <span className="competence-value">{Math.round(match.matching_competences_peripheriques * 100)}%</span>
                    </div>
                  </div>

                  {/* Compétences globales */}
                  <div className="competence-row">
                    <span className="competence-label">Compétences globales</span>
                    <div className="competence-bar-container">
                      <div className="competence-bar">
                        <div 
                          className="competence-bar-fill" 
                          style={{ width: `${match.matching_competences_global * 100}%` }}
                        />
                      </div>
                      <span className="competence-value">{Math.round(match.matching_competences_global * 100)}%</span>
                    </div>
                  </div>
                </div>

                {/* AI Justification */}
                <div className="justification-section">
                  <button 
                    className="justification-toggle"
                    onClick={() => {
                      toggleExpand(match.jd_id);
                    }}
                  >
                    <span className="justification-label">Justification IA</span>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {isExpanded && (
                    <div className="justification-content expanded">
                      <p>{match.commentaire}</p>
                    </div>
                  )}
                  {!isExpanded && match.commentaire && (
                    <p className="justification-preview">
                      {match.commentaire.substring(0, 150)}...
                    </p>
                  )}
                </div>

                {/* CTA Button */}
                <button className="view-offer-btn" onClick={() =>
        handleDownloadCV(match.cv_id, match.cv_resource_id, match.cv_category)
      }
    >
      <span>Télécharger CV</span>
      <Download size={18} className="ml-2" />
    </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ProfileMatchResults;