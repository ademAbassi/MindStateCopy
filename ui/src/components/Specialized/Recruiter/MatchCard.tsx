import React from 'react';
import { MatchSummary } from './types';
import './MatchCard.css';

interface MatchCardProps {
    match: MatchSummary;
    onView: (matchId: number) => void;
}

const MatchCard: React.FC<MatchCardProps> = ({ match, onView }) => {
    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const getScoreColor = (score?: number) => {
        if (!score) return '#94a3b8';
        if (score >= 0.8) return '#10b981';
        if (score >= 0.6) return '#f59e0b';
        return '#ef4444';
    };

    const getRecommendationClass = (rec?: string) => {
        if (!rec) return 'recommendation-neutral';
        if (rec === 'Go') return 'recommendation-go';
        if (rec === 'À challenger') return 'recommendation-challenge';
        return 'recommendation-non';
    };

    return (
        <div className="match-card" onClick={() => onView(match.match_id)}>
            <div className="match-card-header">
                <div className="match-icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M13 7L11 12L13 17M17 12H7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>
                <span className={`recommendation-badge ${getRecommendationClass(match.recommendation)}`}>
                    {match.recommendation || 'N/A'}
                </span>
            </div>

            <div className="match-card-body">
                <div className="match-section">
                    <div className="section-label">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M8 8C9.65685 8 11 6.65685 11 5C11 3.34315 9.65685 2 8 2C6.34315 2 5 3.34315 5 5C5 6.65685 6.34315 8 8 8ZM8 10C5.33333 10 3 11.3333 3 13V14H13V13C13 11.3333 10.6667 10 8 10Z" />
                        </svg>
                        CV
                    </div>
                    <h3 className="match-title">{match.cv_category || 'Unnamed CV'}</h3>
                    <p className="match-id">ID: {match.cv_resource_id}</p>
                </div>

                <div className="match-arrow">
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="currentColor">
                        <path d="M16 8L20 12L16 16M12 12L20 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                        <circle cx="16" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" fill="none" />
                    </svg>
                </div>

                <div className="match-section">
                    <div className="section-label">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M6 1C4.89543 1 4 1.89543 4 3V5H3C1.89543 5 1 5.89543 1 7V13C1 14.1046 1.89543 15 3 15H13C14.1046 15 15 14.1046 15 13V7C15 5.89543 14.1046 5 13 5H12V3C12 1.89543 11.1046 1 10 1H6Z" />
                        </svg>
                        JD
                    </div>
                    <h3 className="match-title">{match.jd_title || 'Unnamed JD'}</h3>
                    <p className="match-id">ID: {match.jd_resource_id}</p>
                </div>
            </div>

            <div className="match-card-footer">
                <div className="score-section">
                    <div className="score-label">Global Score</div>
                    <div
                        className="score-value"
                        style={{ color: getScoreColor(match.score_global) }}
                    >
                        {match.score_global !== undefined ? `${(match.score_global * 100).toFixed(0)}%` : 'N/A'}
                    </div>
                    <div className="score-bar">
                        <div
                            className="score-fill"
                            style={{
                                width: `${(match.score_global || 0) * 100}%`,
                                backgroundColor: getScoreColor(match.score_global)
                            }}
                        ></div>
                    </div>
                </div>

                <div className="match-meta">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                        <path d="M7 0C5.14348 0 3.36301 0.737498 2.05025 2.05025C0.737498 3.36301 0 5.14348 0 7C0 8.85652 0.737498 10.637 2.05025 11.9497C3.36301 13.2625 5.14348 14 7 14C8.85652 14 10.637 13.2625 11.9497 11.9497C13.2625 10.637 14 8.85652 14 7C14 5.14348 13.2625 3.36301 11.9497 2.05025C10.637 0.737498 8.85652 0 7 0ZM7.7 10.5H6.3V6.3H7.7V10.5ZM7.7 4.9H6.3V3.5H7.7V4.9Z" />
                    </svg>
                    <span>{formatDate(match.created_at)}</span>
                </div>
            </div>
        </div>
    );
};

export default MatchCard;
