import React from 'react';
import { MatchDetail } from './types';
import { downloadCV } from '../../../api/recruiter/cv';
import { ArrowLeft } from 'lucide-react';

interface MatchDetailModalProps {
    match: MatchDetail;
    onClose: () => void;
}

const MatchDetailModal: React.FC<MatchDetailModalProps> = ({ match, onClose }) => {
    const formatScore = (score?: number) => {
        if (score === undefined || score === null) return 'N/A';
        return `${(score * 100).toFixed(0)}%`;
    };

    const getGlobalScoreColor = (value: number) => {
        if (value < 0.5) return "rgba(208, 43, 35, 1)";
        if (value < 0.75) return "rgba(255, 140, 0, 1)";
        return "rgba(34, 139, 34, 1)";
    };

    const getDetailScoreColor = (value: number) => {
        if (value < 0.5) return "rgba(238, 77, 69, 1)";
        if (value < 0.75) return "rgba(255, 164, 10, 1)";
        return "rgba(52, 180, 51, 1)";
    };

    const handleDownloadCV = async (cvId: number, cvResourceId?: string, cvCategory?: string) => {
        try {
            const filename = cvCategory
                ? `CV_${cvCategory.replace(/\s+/g, '_')}_${cvResourceId || cvId}.pdf`
                : `CV_${cvResourceId || cvId}.pdf`;

            await downloadCV(cvId, filename);
        } catch (error) {
            console.error('Error downloading CV:', error);
            const downloadUrl = `${import.meta.env.VITE_AI_URL || ''}/api/cvs/${cvId}/download`;
            window.open(downloadUrl, '_blank');
        }
    };

    const getRecommendationTitle = (recommendation: string): { title: string } => {
        const lowerRec = recommendation.toLowerCase();

        if (lowerRec.includes('go') || lowerRec.includes('meilleur')) {
            return {
                title: 'Votre CV correspond parfaitement à la description de l\'offre',
            };
        }

        if (lowerRec.includes('challenger')) {
            return {
                title: 'Votre CV correspond bien à la description de l\'offre',
            };
        }

        return {
            title: 'Votre CV ne correspond pas à la description de l\'offre',
        };
    };

    const parseCommentIntoList = (comment?: string): string[] => {
        if (!comment) return [];
        return comment
            .split('. ')
            .map(sentence => sentence.trim())
            .filter(sentence => sentence.length > 0);
    };

    const scores = match.scores || {};
    const recInfo = getRecommendationTitle(match.recommendation || '');
    const commentPoints = parseCommentIntoList(match.commentaire);
    const globalScore = scores.score_global || 0;
    const globalScoreColor = getGlobalScoreColor(globalScore);

    // Score details configuration
    const scoreDetails = [
        { label: 'Correspondance du Domaine', value: scores.matching_secteur },
        { label: 'Correspondance du Position', value: scores.category_match_score },
        { label: 'Correspondance du Séniorité', value: scores.matching_seniorite },
        { label: 'Compétences globale', value: scores.matching_competences_global },
        { label: 'Compétences de base', value: scores.matching_competences_principales },
        { label: 'Compétences complémentaires', value: scores.matching_competences_peripheriques },
    ];

    return (
        <div className="min-h-screen bg-white">
            {/* Header */}
            <div className="bg-white">
                <div className="px-6 py-4 flex items-center gap-3">
                    <button
                        onClick={onClose}
                        className="flex items-center justify-center w-10 h-10 rounded-lg border border-gray-300 text-gray-600 hover:text-gray-900 hover:bg-gray-50 transition-colors"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <span className="text-lg font-semibold text-gray-900">Détails d'analyse</span>
                </div>
            </div>

            {/* Main Content */}
            <div className="px-6 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                    {/* Left Column - Main Content */}
                    <div className="lg:col-span-3 space-y-6">
                        {/* Recommendation Header */}
                        <div className="bg-white rounded-lg border border-gray-200 p-6">
                            <h2 className="text-lg font-semibold text-gray-900 mb-3">
                                {recInfo.title}
                            </h2>

                            {/* Comment Points */}
                            {commentPoints.length > 0 && (
                                <div>
                                    <p className="text-sm text-gray-700 mb-3">
                                        {commentPoints[0]}.
                                    </p>
                                    {commentPoints.length > 1 && (
                                        <ul className="space-y-2">
                                            {commentPoints.slice(1).map((point, index) => (
                                                <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                                                    <span className="text-gray-400 mt-1">•</span>
                                                    <span>{point}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* CV Information */}
                        <div className="bg-white rounded-lg border border-gray-200 p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                Informations de base de CV
                            </h3>
                            <div className="grid grid-cols-4 gap-4">
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Domaine</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.cv.category_global || 'N/A'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Position</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.cv.category_specific || 'N/A'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Séniorité</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.cv.seniorite || 'N/A'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Expérience</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.cv.annee_experience !== undefined
                                            ? `${match.cv.annee_experience} ans`
                                            : 'N/A'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Job Description Information */}
                        <div className="bg-white rounded-lg border border-gray-200 p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                Informations de base de l'offre
                            </h3>
                            <div className="grid grid-cols-3 gap-4">
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Domaine</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.job_description.category_global || 'N/A'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Position</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.job_description.category_specific || 'N/A'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500 mb-1">Séniorité requise</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.job_description.seniorite_souhaitee || 'N/A'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column - Scores */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Global Score */}
                        <div className="bg-white rounded-lg border border-gray-200 p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-6 text-center">
                                Score Global
                            </h3>
                            <div className="flex justify-center mb-4">
                                <div className="relative w-40 h-40">
                                    <svg className="w-40 h-40 transform -rotate-90">
                                        <circle
                                            cx="80"
                                            cy="80"
                                            r="70"
                                            stroke="#e5e7eb"
                                            strokeWidth="12"
                                            fill="none"
                                        />
                                        <circle
                                            cx="80"
                                            cy="80"
                                            r="70"
                                            stroke={globalScoreColor}
                                            strokeWidth="12"
                                            fill="none"
                                            strokeDasharray={`${2 * Math.PI * 70}`}
                                            strokeDashoffset={`${2 * Math.PI * 70 * (1 - globalScore)}`}
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <span
                                            className="text-4xl font-bold"
                                            style={{ color: globalScoreColor }}
                                        >
                                            {formatScore(globalScore)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <p className="text-xs text-gray-400 text-center">
                                Un score de {formatScore(globalScore)} est vraiment recommandé pour candidater à une offre
                            </p>
                        </div>

                        {/* Score Details */}
                        <div className="bg-white rounded-lg border border-gray-200 p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                Détails du score
                            </h3>
                            <div className="space-y-3">
                                {scoreDetails.slice(0, 3).map((item, index) => {
                                    const value = item.value || 0;
                                    const color = getDetailScoreColor(value);
                                    const percentage = (value * 100).toFixed(0);

                                    return (
                                        <div key={index} className="flex items-center gap-3">
                                            <span className="text-sm text-gray-700 w-52 shrink-0">
                                                {item.label}
                                            </span>
                                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                                                <div
                                                    className="h-2 rounded-full transition-all duration-300"
                                                    style={{
                                                        width: `${percentage}%`,
                                                        backgroundColor: color,
                                                    }}
                                                />
                                            </div>
                                            <span
                                                className="text-sm font-semibold w-12 text-right shrink-0"
                                                style={{ color }}
                                            >
                                                {percentage}%
                                            </span>
                                        </div>
                                    );
                                })}

                                <div className="border-t border-gray-200 my-1" />

                                {scoreDetails.slice(3).map((item, index) => {
                                    const value = item.value || 0;
                                    const color = getDetailScoreColor(value);
                                    const percentage = (value * 100).toFixed(0);

                                    return (
                                        <div key={index + 3} className="flex items-center gap-3">
                                            <span className="text-sm text-gray-700 w-52 shrink-0">
                                                {item.label}
                                            </span>
                                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                                                <div
                                                    className="h-2 rounded-full transition-all duration-300"
                                                    style={{
                                                        width: `${percentage}%`,
                                                        backgroundColor: color,
                                                    }}
                                                />
                                            </div>
                                            <span
                                                className="text-sm font-semibold w-12 text-right shrink-0"
                                                style={{ color }}
                                            >
                                                {percentage}%
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MatchDetailModal;