import React, { useEffect, useMemo, useState } from "react";
import "./AllMatches.css";

import { listMatches, getMatchById } from "../../../api/recruiter/matches";
import { MatchDetail, MatchSummary } from "./types";
import MatchDetailModal from "./MatchDetailModal";
import { AlertCircle, ChevronLeft, ChevronRight, Check, X, Search } from "lucide-react";

const AllMatches: React.FC = () => {
    const [matches, setMatches] = useState<MatchSummary[]>([]);
    const [loading, setLoading] = useState(true);

    const [searchTerm, setSearchTerm] = useState("");
    const [filters, setFilters] = useState({ min_score: "", recommendation: "" });

    const [selectedMatch, setSelectedMatch] = useState<MatchDetail | null>(null);
    const [showDetail, setShowDetail] = useState(false);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(6);

    useEffect(() => {
        loadMatches();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadMatches = async () => {
        try {
            setLoading(true);
            const params: any = {};

            // Convertir le score de pourcentage (0-100) en décimal (0-1) pour l'API
            if (filters.min_score) {
                const scoreValue = parseFloat(filters.min_score);
                if (!isNaN(scoreValue)) {
                    params.min_score = scoreValue / 100;
                }
            }
            if (filters.recommendation) params.recommendation = filters.recommendation;

            const data = await listMatches(params);
            setMatches(data);
        } catch (e) {
            console.error("Error loading matches:", e);
        } finally {
            setLoading(false);
        }
    };

    const handleViewMatch = async (matchId: number) => {
        try {
            const detail = await getMatchById(matchId);
            setSelectedMatch(detail);
            setShowDetail(true);
        } catch (e) {
            console.error("Error loading match details:", e);
        }
    };

    const handleCloseDetail = () => {
        setShowDetail(false);
        setSelectedMatch(null);
    };

    useEffect(() => {
        setCurrentPage(1);
        loadMatches();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.recommendation, filters.min_score]);

    const uniqueRecommendations = ["Meilleur match", "À challenger", "Non pertinent"];

    const filteredMatches = useMemo(() => {
        return matches.filter((m) => {
            const q = searchTerm.trim().toLowerCase();

            // Filtre par recherche texte
            if (q) {
                const matchesSearch =
                    m.cv_category?.toLowerCase().includes(q) ||
                    m.jd_title?.toLowerCase().includes(q) ||
                    m.cv_resource_id?.toLowerCase().includes(q) ||
                    m.jd_resource_id?.toLowerCase().includes(q);
                if (!matchesSearch) return false;
            }

            // Filtre par score minimum (côté client aussi pour réactivité)
            if (filters.min_score) {
                const minScore = parseFloat(filters.min_score);
                if (!isNaN(minScore)) {
                    const scorePct = Math.round(m.score_global * 100);
                    if (scorePct < minScore) return false;
                }
            }

            return true;
        });
    }, [matches, searchTerm, filters.min_score]);

    // Pagination
    const totalPages = Math.max(1, Math.ceil(filteredMatches.length / itemsPerPage));
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const currentMatches = filteredMatches.slice(startIndex, endIndex);

    const getMetricColor = (value: number) => {
        if (value < 0.5) return "#D02B23";
        if (value < 0.75) return "#FF8C00";
        return "#228B22";
    };

    const getRecommendationConfigByScore = (score: number): {
        label: string;
        color: string;
        bgColor: string;
        icon: JSX.Element;
    } => {
        if (score < 0.5) {
            return {
                label: "Non pertinent",
                color: "#D02B23",
                bgColor: "#FFF5F3",
                icon: <X size={14} />,
            };
        }

        if (score < 0.75) {
            return {
                label: "À challenger",
                color: "#FF8C00",
                bgColor: "#FFF5EA",
                icon: <AlertCircle size={14} />,
            };
        }

        return {
            label: "Meilleur match",
            color: "#228B22",
            bgColor: "#E6F8E4",
            icon: <Check size={14} />,
        };
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString("fr-FR", {
            month: "long",
            day: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        }).replace(",", ",");
    };

    const pageButtons = useMemo(() => {
        const max = Math.min(totalPages, 7);
        return Array.from({ length: max }, (_, i) => i + 1);
    }, [totalPages]);

    // Gérer la saisie du score : uniquement des nombres entre 0 et 100
    const handleScoreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;

        // Autoriser le champ vide
        if (raw === "") {
            setFilters({ ...filters, min_score: "" });
            return;
        }

        // Accepter uniquement des nombres entiers entre 0 et 100
        const num = parseInt(raw, 10);
        if (!isNaN(num) && num >= 0 && num <= 100) {
            setFilters({ ...filters, min_score: String(num) });
        }
    };

    if (showDetail && selectedMatch) {
        return <MatchDetailModal match={selectedMatch} onClose={handleCloseDetail} />;
    }

    return (
        <div className="am-page">
            <div className="am-container">
                <div className="am-header">
                    <h1 className="am-title">Toutes les analyses</h1>

                    <div className="am-filters">
                        <div className="am-search">
                            <Search className="am-searchIcon" size={16} />
                            <input
                                className="am-input"
                                type="text"
                                placeholder="Rechercher par CV/Offre, domaine ou ID"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>

                        <div className="am-selectWrap">
                            <select
                                className="am-select"
                                value={filters.recommendation}
                                onChange={(e) => setFilters({ ...filters, recommendation: e.target.value })}
                            >
                                <option value="">Toutes les recommandations</option>
                                {uniqueRecommendations.map((rec) => (
                                    <option key={rec} value={rec}>
                                        {rec}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="am-minScoreWrap">
                            <input
                                className="am-input am-minScore"
                                type="number"
                                placeholder="Min score (0 - 100)"
                                value={filters.min_score}
                                onChange={handleScoreChange}
                                min="0"
                                max="100"
                                step="1"
                            />
                        </div>
                    </div>
                </div>

                <div className="am-card">
                    {loading ? (
                        <div className="am-loading">
                            <div className="am-spinner" />
                            <div className="am-loadingText">Chargement des analyses...</div>
                        </div>
                    ) : filteredMatches.length === 0 ? (
                        <div className="am-empty">
                            <div className="am-emptyTitle">Aucune analyse trouvée</div>
                            <div className="am-emptyText">Essayez d'ajuster vos filtres de recherche</div>
                        </div>
                    ) : (
                        <>
                            <div className="am-tableWrap">
                                <table className="am-table">
                                    <thead>
                                    <tr>
                                        <th>Informations de base de CV</th>
                                        <th>Informations de base de l'offre</th>
                                        <th>Score global</th>
                                        <th>Recommendation</th>
                                        <th>Créée le</th>
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {currentMatches.map((match) => {
                                        const rec = getRecommendationConfigByScore(match.score_global);
                                        const scoreColor = getMetricColor(match.score_global);
                                        const scorePct = Math.round(match.score_global * 100);

                                        const r = 20;
                                        const C = 2 * Math.PI * r;
                                        const offset = C * (1 - match.score_global);

                                        return (
                                            <tr
                                                key={match.match_id}
                                                className="am-row"
                                                onClick={() => handleViewMatch(match.match_id)}
                                                role="button"
                                                tabIndex={0}
                                            >
                                                <td>
                                                    <div className="am-cell">
                                                        <div className="am-kicker">{match.cv_category || "Data Scientist / IA"}</div>
                                                        <div className="am-main">{match.cv_title || "ML Engineer / AI Specialist"}</div>
                                                        <div className="am-sub">{match.cv_level || "Junior, 1 année d'expérience"}</div>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="am-cell">
                                                        <div className="am-kicker">{match.jd_title || "Data Scientist / IA"}</div>
                                                        <div className="am-main">{match.jd_category || "ML Engineer / AI Specialist"}</div>
                                                        <div className="am-sub">
                                                            {match.jd_level ||
                                                                "Junior, 0-2 ans d'expérience, stage ou projet significatif acce..."}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="am-donut">
                                                        <svg width="52" height="52" viewBox="0 0 52 52" className="am-donutSvg">
                                                            <circle cx="26" cy="26" r={r} className="am-donutTrack" />
                                                            <circle
                                                                cx="26"
                                                                cy="26"
                                                                r={r}
                                                                className="am-donutValue"
                                                                style={{
                                                                    stroke: scoreColor,
                                                                    strokeDasharray: `${C}`,
                                                                    strokeDashoffset: `${offset}`,
                                                                }}
                                                            />
                                                        </svg>
                                                        <span className="am-donutText" style={{ color: scoreColor }}>
                                                            {scorePct}%
                                                        </span>
                                                    </div>
                                                </td>

                                                <td>
                                                    <span
                                                        className="am-badge"
                                                        style={{ color: rec.color, backgroundColor: rec.bgColor }}
                                                    >
                                                        <span className="am-badgeIcon">{rec.icon}</span>
                                                        {rec.label}
                                                    </span>
                                                </td>

                                                <td className="am-date">{formatDate(match.created_at)}</td>
                                            </tr>
                                        );
                                    })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="am-footer">
                                <div className="am-footerLeft">
                                    <span>
                                        {filteredMatches.length === 0
                                            ? "0-0"
                                            : `${startIndex + 1}-${Math.min(endIndex, filteredMatches.length)}`}{" "}
                                        sur {filteredMatches.length}
                                    </span>

                                    <span className="am-sep">|</span>

                                    <span>Lignes par page:</span>
                                    <select
                                        className="am-select am-selectSmall"
                                        value={itemsPerPage}
                                        onChange={(e) => {
                                            setItemsPerPage(Number(e.target.value));
                                            setCurrentPage(1);
                                        }}
                                    >
                                        <option value={6}>6</option>
                                        <option value={10}>10</option>
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                    </select>
                                </div>

                                <div className="am-pagination">
                                    <button
                                        className="am-pageBtn am-pageIcon"
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                        disabled={currentPage === 1}
                                        aria-label="Previous page"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>

                                    {pageButtons.map((p) => (
                                        <button
                                            key={p}
                                            className={`am-pageBtn ${p === currentPage ? "is-active" : ""}`}
                                            onClick={() => setCurrentPage(p)}
                                        >
                                            {p}
                                        </button>
                                    ))}

                                    <button
                                        className="am-pageBtn am-pageIcon"
                                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                        disabled={currentPage === totalPages}
                                        aria-label="Next page"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AllMatches;