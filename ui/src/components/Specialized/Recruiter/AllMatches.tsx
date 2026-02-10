import React, {useState, useEffect, JSX} from 'react';
import { listMatches } from '../../../api/recruiter/matches';
import { getMatchById } from '../../../api/recruiter/matches';
import { MatchSummary, MatchDetail } from './types';
import MatchDetailModal from './MatchDetailModal';
import { AlertCircle, X, ChevronLeft, ChevronRight } from 'lucide-react';

const AllMatches: React.FC = () => {
    const [matches, setMatches] = useState<MatchSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedMatch, setSelectedMatch] = useState<MatchDetail | null>(null);
    const [showDetail, setShowDetail] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(6);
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
            setShowDetail(true);
        } catch (error) {
            console.error('Error loading match details:', error);
        }
    };

    const handleCloseDetail = () => {
        setShowDetail(false);
        setSelectedMatch(null);
    };

    const handleApplyFilters = () => {
        setCurrentPage(1);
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

    // Pagination
    const totalPages = Math.ceil(filteredMatches.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const currentMatches = filteredMatches.slice(startIndex, endIndex);

    const getMetricColor = (value: number | undefined) => {
        if (value && value < 0.5) return "rgba(208, 43, 35, 1)";
        if (value && value < 0.75) return "rgba(255, 140, 0, 1)";
        return "rgba(34, 139, 34, 1)";
    };

    const getRecommendationConfig = (recommendation: string | undefined): {
        label: string;
        color: string;
        bgColor: string;
        icon: React.JSX.Element
    } => {
        const lowerRec = recommendation?.toLowerCase();
        
        if (lowerRec?.includes('go') || lowerRec?.includes('top')) {
            return {
                label: 'Meilleur match',
                color: 'rgba(34, 139, 34, 1)',
                bgColor: 'rgba(230, 248, 228, 1)',
                icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            };
        }
        
        if (lowerRec?.includes('challenger')) {
            return {
                label: 'À challenger',
                color: 'rgba(255, 140, 0, 1)',
                bgColor: 'rgba(255, 245, 234, 1)',
                icon: <AlertCircle size={14} />
            };
        }
        
        return {
            label: 'Non pertinent',
            color: 'rgba(208, 43, 35, 1)',
            bgColor: 'rgba(254, 242, 242, 1)',
            icon: <X size={14} />
        };
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('fr-FR', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    // If showing detail view, render it instead of the table
    if (showDetail && selectedMatch) {
        return <MatchDetailModal match={selectedMatch} onClose={handleCloseDetail} />;
    }

    return (
        <div className="min-h-screen bg-gray-50 p-6">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Toutes les analyses</h1>
                </div>

                {/* Filters */}
                <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
                    <div className="flex flex-wrap gap-4 items-center">
                        {/* Search */}
                        <div className="flex-1 min-w-[300px]">
                            <div className="relative">
                                <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" clipRule="evenodd" d="M8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4ZM2 8C2 4.68629 4.68629 2 8 2C11.3137 2 14 4.68629 14 8C14 9.29583 13.5892 10.4957 12.8907 11.4765L17.7071 16.2929C18.0976 16.6834 18.0976 17.3166 17.7071 17.7071C17.3166 18.0976 16.6834 18.0976 16.2929 17.7071L11.4765 12.8907C10.4957 13.5892 9.29583 14 8 14C4.68629 14 2 11.3137 2 8Z" />
                                </svg>
                                <input
                                    type="text"
                                    placeholder="Rechercher par CV/Offre, domaine ou ID"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                />
                            </div>
                        </div>

                        {/* Recommendation Filter */}
                        <select
                            value={filters.recommendation}
                            onChange={(e) => setFilters({ ...filters, recommendation: e.target.value })}
                            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                        >
                            <option value="">Toutes les recommandations</option>
                            {uniqueRecommendations.map((rec) => (
                                <option key={rec} value={rec}>
                                    {rec}
                                </option>
                            ))}
                        </select>

                        {/* Min Score Filter */}
                        <input
                            type="number"
                            placeholder="Min score (0.0 - 1.0)"
                            value={filters.min_score}
                            onChange={(e) => setFilters({ ...filters, min_score: e.target.value })}
                            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent w-48"
                            min="0"
                            max="1"
                            step="0.1"
                        />

                        {/* Apply Button */}
                        <button
                            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                            onClick={handleApplyFilters}
                        >
                            Appliquer
                        </button>

                        {/* Clear Button */}
                        {(filters.min_score || filters.recommendation || searchTerm) && (
                            <button
                                className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-medium"
                                onClick={() => {
                                    setFilters({ min_score: '', recommendation: '' });
                                    setSearchTerm('');
                                    setCurrentPage(1);
                                    setTimeout(loadMatches, 100);
                                }}
                            >
                                Réinitialiser
                            </button>
                        )}
                    </div>
                </div>

                {/* Table */}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
                        <p className="text-gray-600">Chargement des analyses...</p>
                    </div>
                ) : filteredMatches.length === 0 ? (
                    <div className="bg-white rounded-lg shadow-sm p-20 text-center">
                        <svg className="mx-auto mb-4" width="64" height="64" viewBox="0 0 64 64" fill="none">
                            <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
                            <path d="M28 24L36 32L28 40M20 32H36" stroke="#cbd5e0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">Aucune analyse trouvée</h3>
                        <p className="text-gray-600">Essayez d'ajuster vos filtres de recherche</p>
                    </div>
                ) : (
                    <>
                        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                            <table className="w-full">
                                <thead className="bg-gray-50 border-b border-gray-200">
                                    <tr>
                                        <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">
                                            Informations de base de CV
                                        </th>
                                        <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">
                                            Informations de base de l'offre
                                        </th>
                                        <th className="px-6 py-4 text-center text-sm font-semibold text-gray-700">
                                            Score global
                                        </th>
                                        <th className="px-6 py-4 text-center text-sm font-semibold text-gray-700">
                                            Recommandation
                                        </th>
                                        <th className="px-6 py-4 text-center text-sm font-semibold text-gray-700">
                                            Créée le
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {currentMatches.map((match) => {
                                        const recConfig = getRecommendationConfig(match.recommendation);
                                        const scoreColor = getMetricColor(match.score_global);
                                        const scorePercentage = (match.score_global * 100).toFixed(0);
                                        
                                        return (
                                            <tr 
                                                key={match.match_id} 
                                                className="hover:bg-gray-50 cursor-pointer transition-colors"
                                                onClick={() => handleViewMatch(match.match_id)}
                                            >
                                                {/* CV Info */}
                                                <td className="px-6 py-4">
                                                    <div className="text-sm">
                                                        <div className="font-medium text-gray-900 mb-1">
                                                            {match.cv_category || 'Data Scientist / IA'}
                                                        </div>
                                                        <div className="text-gray-500 text-xs">
                                                            ML Engineer / AI Specialist
                                                        </div>
                                                        <div className="text-gray-400 text-xs mt-1">
                                                            Junior, 1 année d'expérience
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* JD Info */}
                                                <td className="px-6 py-4">
                                                    <div className="text-sm">
                                                        <div className="font-medium text-gray-900 mb-1">
                                                            {match.jd_title || 'Data Scientist / IA'}
                                                        </div>
                                                        <div className="text-gray-500 text-xs">
                                                            ML Engineer / AI Specialist
                                                        </div>
                                                        <div className="text-gray-400 text-xs mt-1">
                                                            Junior, 0-2 ans d'expérience, stage ou projet significatif acc...
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Score Global */}
                                                <td className="px-6 py-4">
                                                    <div className="flex justify-center">
                                                        <div className="relative w-16 h-16">
                                                            <svg className="w-16 h-16 transform -rotate-90">
                                                                <circle
                                                                    cx="32"
                                                                    cy="32"
                                                                    r="28"
                                                                    stroke="#e5e7eb"
                                                                    strokeWidth="6"
                                                                    fill="none"
                                                                />
                                                                <circle
                                                                    cx="32"
                                                                    cy="32"
                                                                    r="28"
                                                                    stroke={scoreColor}
                                                                    strokeWidth="6"
                                                                    fill="none"
                                                                    strokeDasharray={`${2 * Math.PI * 28}`}
                                                                    strokeDashoffset={`${2 * Math.PI * 28 * (1 - match.score_global)}`}
                                                                    strokeLinecap="round"
                                                                />
                                                            </svg>
                                                            <div className="absolute inset-0 flex items-center justify-center">
                                                                <span className="text-sm font-bold" style={{ color: scoreColor }}>
                                                                    {scorePercentage}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Recommendation */}
                                                <td className="px-6 py-4">
                                                    <div className="flex justify-center">
                                                        <span
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium"
                                                            style={{
                                                                color: recConfig.color,
                                                                backgroundColor: recConfig.bgColor
                                                            }}
                                                        >
                                                            {recConfig.icon}
                                                            {recConfig.label}
                                                        </span>
                                                    </div>
                                                </td>

                                                {/* Created At */}
                                                <td className="px-6 py-4 text-center text-sm text-gray-600">
                                                    {formatDate(match.created_at)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="bg-white rounded-lg shadow-sm mt-4 px-6 py-4 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm text-gray-600">
                                <span>1-{endIndex > filteredMatches.length ? filteredMatches.length : endIndex} sur {filteredMatches.length}</span>
                                <span className="mx-2">|</span>
                                <span>Lignes par page:</span>
                                <select
                                    value={itemsPerPage}
                                    onChange={(e) => {
                                        setItemsPerPage(Number(e.target.value));
                                        setCurrentPage(1);
                                    }}
                                    className="border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value={6}>6</option>
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                </select>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                    disabled={currentPage === 1}
                                    className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    <ChevronLeft size={20} className="text-gray-600" />
                                </button>
                                
                                {[...Array(totalPages)].map((_, index) => {
                                    const pageNum = index + 1;
                                    if (
                                        pageNum === 1 ||
                                        pageNum === totalPages ||
                                        (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                                    ) {
                                        return (
                                            <button
                                                key={pageNum}
                                                onClick={() => setCurrentPage(pageNum)}
                                                className={`w-8 h-8 rounded transition-colors ${
                                                    currentPage === pageNum
                                                        ? 'bg-blue-600 text-white'
                                                        : 'hover:bg-gray-100 text-gray-600'
                                                }`}
                                            >
                                                {pageNum}
                                            </button>
                                        );
                                    } else if (
                                        pageNum === currentPage - 2 ||
                                        pageNum === currentPage + 2
                                    ) {
                                        return <span key={pageNum} className="text-gray-400">...</span>;
                                    }
                                    return null;
                                })}

                                <button
                                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                    disabled={currentPage === totalPages}
                                    className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    <ChevronRight size={20} className="text-gray-600" />
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default AllMatches;