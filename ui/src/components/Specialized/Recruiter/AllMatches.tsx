import React, { useState, useEffect } from 'react';
import { listMatches } from '../../../api/recruiter/matches';
import { getMatchById } from '../../../api/recruiter/matches';
import { MatchSummary, MatchDetail } from './types';
import MatchCard from './MatchCard';
import MatchDetailModal from './MatchDetailModal';
import './AllMatches.css';

const AllMatches: React.FC = () => {
    const [matches, setMatches] = useState<MatchSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedMatch, setSelectedMatch] = useState<MatchDetail | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [filters, setFilters] = useState({
        min_score: '',
        recommendation: '',
    });

    useEffect(() => {
        loadMatches();
    }, []);

    const loadMatches = async () => {
        try {
            setLoading(true);
            const filterParams: any = {};

            if (filters.min_score) {
                filterParams.min_score = parseFloat(filters.min_score);
            }
            if (filters.recommendation) {
                filterParams.recommendation = filters.recommendation;
            }

            const data = await listMatches(filterParams);
            setMatches(data);
        } catch (error) {
            console.error('Error loading matches:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleViewMatch = async (matchId: number) => {
        try {
            const matchDetail = await getMatchById(matchId);
            setSelectedMatch(matchDetail);
            setShowModal(true);
        } catch (error) {
            console.error('Error loading match details:', error);
        }
    };

    const handleCloseModal = () => {
        setShowModal(false);
        setSelectedMatch(null);
    };

    const handleApplyFilters = () => {
        loadMatches();
    };

    const filteredMatches = matches.filter((match) => {
        const matchesSearch =
            searchTerm === '' ||
            match.cv_category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            match.jd_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            match.cv_resource_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            match.jd_resource_id?.toLowerCase().includes(searchTerm.toLowerCase());

        return matchesSearch;
    });

    const uniqueRecommendations = ['Go', 'À challenger', 'Non pertinent'];

    return (
        <div className="all-matches-container">
            <div className="page-header">
                <div className="header-content">
                    <h1 className="page-title">Match History</h1>
                    <p className="page-subtitle">Browse all CV-JD matches and their scores</p>
                </div>
                <div className="header-stats">
                    <div className="stat-card">
                        <div className="stat-icon">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                                <path d="M9 12L11 14L15 10M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </div>
                        <div className="stat-info">
                            <p className="stat-label">Total Matches</p>
                            <p className="stat-value">{matches.length}</p>
                        </div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-icon">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                                <path d="M3 4C3 3.44772 3.44772 3 4 3H20C20.5523 3 21 3.44772 21 4V8C21 8.55228 20.5523 9 20 9H4C3.44772 9 3 8.55228 3 8V4Z" stroke="currentColor" strokeWidth="2" />
                                <path d="M3 14C3 13.4477 3.44772 13 4 13H20C20.5523 13 21 13.4477 21 14V20C21 20.5523 20.5523 21 20 21H4C3.44772 21 3 20.5523 3 20V14Z" stroke="currentColor" strokeWidth="2" />
                            </svg>
                        </div>
                        <div className="stat-info">
                            <p className="stat-label">Filtered</p>
                            <p className="stat-value">{filteredMatches.length}</p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="filters-container">
                <div className="search-bar">
                    <svg className="search-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" clipRule="evenodd" d="M8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4ZM2 8C2 4.68629 4.68629 2 8 2C11.3137 2 14 4.68629 14 8C14 9.29583 13.5892 10.4957 12.8907 11.4765L17.7071 16.2929C18.0976 16.6834 18.0976 17.3166 17.7071 17.7071C17.3166 18.0976 16.6834 18.0976 16.2929 17.7071L11.4765 12.8907C10.4957 13.5892 9.29583 14 8 14C4.68629 14 2 11.3137 2 8Z" />
                    </svg>
                    <input
                        type="text"
                        placeholder="Search by CV/JD title, category, or ID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="search-input"
                    />
                </div>

                <div className="filter-group">
                    <select
                        value={filters.recommendation}
                        onChange={(e) => setFilters({ ...filters, recommendation: e.target.value })}
                        className="filter-select"
                    >
                        <option value="">All Recommendations</option>
                        {uniqueRecommendations.map((rec) => (
                            <option key={rec} value={rec}>
                                {rec}
                            </option>
                        ))}
                    </select>

                    <input
                        type="number"
                        placeholder="Min Score (0.0 - 1.0)"
                        value={filters.min_score}
                        onChange={(e) => setFilters({ ...filters, min_score: e.target.value })}
                        className="filter-input"
                        min="0"
                        max="1"
                        step="0.1"
                    />

                    <button className="apply-filters-btn" onClick={handleApplyFilters}>
                        Apply Filters
                    </button>

                    {(filters.min_score || filters.recommendation || searchTerm) && (
                        <button
                            className="clear-filters-btn"
                            onClick={() => {
                                setFilters({ min_score: '', recommendation: '' });
                                setSearchTerm('');
                                setTimeout(loadMatches, 100);
                            }}
                        >
                            Clear Filters
                        </button>
                    )}
                </div>
            </div>

            {loading ? (
                <div className="loading-container">
                    <div className="loader"></div>
                    <p>Loading matches...</p>
                </div>
            ) : filteredMatches.length === 0 ? (
                <div className="empty-state">
                    <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                        <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
                        <path d="M28 24L36 32L28 40M20 32H36" stroke="#cbd5e0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <h3>No Matches Found</h3>
                    <p>Try adjusting your search or filters</p>
                </div>
            ) : (
                <div className="matches-grid">
                    {filteredMatches.map((match) => (
                        <MatchCard key={match.match_id} match={match} onView={handleViewMatch} />
                    ))}
                </div>
            )}

            {showModal && selectedMatch && (
                <MatchDetailModal match={selectedMatch} onClose={handleCloseModal} />
            )}
        </div>
    );
};

export default AllMatches;
