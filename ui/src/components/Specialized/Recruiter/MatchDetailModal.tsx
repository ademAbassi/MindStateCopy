import React from 'react';
import { MatchDetail } from './types';
import { downloadCV } from '../../../api/recruiter/cv';
import { Download, ArrowLeft, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';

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

    const getRecommendationTitle = (recommendation: string): { title: string; icon: JSX.Element; color: string } => {
        const lowerRec = recommendation.toLowerCase();

        if (lowerRec.includes('go') || lowerRec.includes('meilleur')) {
            return {
                title: 'Votre CV correspond parfaitement à la description de l\'offre',
                icon: <CheckCircle2 size={24} className="text-green-600" />,
                color: 'text-green-600'
            };
        }

        if (lowerRec.includes('challenger')) {
            return {
                title: 'Votre CV correspond bien à la description de l\'offre',
                icon: <AlertCircle size={24} className="text-orange-500" />,
                color: 'text-orange-500'
            };
        }

        return {
            title: 'Votre CV ne correspond pas à la description de l\'offre',
            icon: <XCircle size={24} className="text-red-600" />,
            color: 'text-red-600'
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
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <div className="bg-white border-b border-gray-200">
                <div className="max-w-7xl mx-auto px-6 py-4">
                    <button
                        onClick={onClose}
                        className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
                    >
                        <ArrowLeft size={20} />
                        <span className="text-sm font-medium">Détails d'analyse</span>
                    </button>
                </div>
            </div>

            {/* Main Content */}
            <div className="max-w-7xl mx-auto px-6 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column - Main Content */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Recommendation Header */}
                        <div className="bg-white rounded-lg shadow-sm p-6">
                            <div className="flex items-start gap-3 mb-4">
                                {recInfo.icon}
                                <h2 className={`text-xl font-semibold ${recInfo.color}`}>
                                    {recInfo.title}
                                </h2>
                            </div>

                            {/* Comment Points */}
                            {commentPoints.length > 0 && (
                                <div className="mt-4">
                                    <p className="text-sm text-gray-600 mb-3">
                                        Excellent profil avec compétences très proches du besoin:
                                    </p>
                                    <ul className="space-y-2">
                                        {commentPoints.map((point, index) => (
                                            <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                                                <span className="text-gray-400 mt-1">•</span>
                                                <span>{point}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>

                        {/* CV Information */}
                        <div className="bg-white rounded-lg shadow-sm p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                Informations de base de CV
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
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

                            {/* Download CV Button */}
                            <button
                                onClick={() =>
                                    handleDownloadCV(
                                        match.cv.id,
                                        match.cv.resource_id,
                                        match.cv.category_specific
                                    )
                                }
                                className="mt-6 w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                            >
                                <Download size={18} />
                                <span>Télécharger CV</span>
                            </button>
                        </div>

                        {/* Job Description Information */}
                        <div className="bg-white rounded-lg shadow-sm p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                Informations de base de l'offre
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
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
                                <div className="col-span-2">
                                    <p className="text-sm text-gray-500 mb-1">Séniorité requise</p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {match.job_description.seniorite_souhaitee || 'N/A'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column - Scores */}
                    <div className="lg:col-span-1 space-y-6">
                        {/* Global Score */}
                        <div className="bg-white rounded-lg shadow-sm p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-6 text-center">
                                Score Global
                            </h3>
                            <div className="flex justify-center mb-6">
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
                        </div>

                        {/* Score Details */}
                        <div className="bg-white rounded-lg shadow-sm p-6">
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                Détails du score
                            </h3>
                            <div className="space-y-4">
                                {scoreDetails.map((item, index) => {
                                    const value = item.value || 0;
                                    const color = getDetailScoreColor(value);
                                    const percentage = (value * 100).toFixed(0);

                                    return (
                                        <div key={index}>
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-sm text-gray-700">
                                                    {item.label}
                                                </span>
                                                <span
                                                    className="text-sm font-semibold"
                                                    style={{ color }}
                                                >
                                                    {percentage}%
                                                </span>
                                            </div>
                                            <div className="w-full bg-gray-200 rounded-full h-2">
                                                <div
                                                    className="h-2 rounded-full transition-all duration-300"
                                                    style={{
                                                        width: `${percentage}%`,
                                                        backgroundColor: color,
                                                    }}
                                                />
                                            </div>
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