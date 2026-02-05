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

            if (filters.min_score) params.min_score = parseFloat(filters.min_score);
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

    const handleApplyFilters = () => {
        setCurrentPage(1);
        loadMatches();
    };

    const handleReset = () => {
        setFilters({ min_score: "", recommendation: "" });
        setSearchTerm("");
        setCurrentPage(1);
        setTimeout(loadMatches, 50);
    };

    const uniqueRecommendations = ["Meilleur match", "À challenger", "Non pertinent"];

    const filteredMatches = useMemo(() => {
        return matches.filter((m) => {
            const q = searchTerm.trim().toLowerCase();
            if (!q) return true;

            return (
                m.cv_category?.toLowerCase().includes(q) ||
                m.jd_title?.toLowerCase().includes(q) ||
                m.cv_resource_id?.toLowerCase().includes(q) ||
                m.jd_resource_id?.toLowerCase().includes(q)
            );
        });
    }, [matches, searchTerm]);

    // Pagination
    const totalPages = Math.max(1, Math.ceil(filteredMatches.length / itemsPerPage));
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const currentMatches = filteredMatches.slice(startIndex, endIndex);

    const getMetricColor = (value: number) => {
        if (value < 0.5) return "#D02B23"; // red
        if (value < 0.75) return "#FF8C00"; // orange
        return "#228B22"; // green
    };

    const getRecommendationConfigByScore = (score: number): {
        label: string;
        color: string;
        bgColor: string;
        icon: JSX.Element;
    } => {
        // rouge
        if (score < 0.5) {
            return {
                label: "Non pertinent",
                color: "#D02B23",
                bgColor: "#FFF5F3",
                icon: <X size={14} />,
            };
        }

        // orange
        if (score < 0.75) {
            return {
                label: "à challenger",
                color: "#FF8C00",
                bgColor: "#FFF5EA",
                icon: <AlertCircle size={14} />,
            };
        }

        // vert
        return {
            label: "Meilleur Match",
            color: "#228B22",
            bgColor: "#E6F8E4",
            icon: <Check size={14} />,
        };
    };


    const formatDate = (dateString: string) => {
        const date = new Date(dateString);

        // Exemple: "14 janvier 2026 à 13:12"
        return date.toLocaleString("fr-FR", {
            day: "2-digit",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).replace(" ", " ");
    };

    const pageButtons = useMemo(() => {
        // Style capture: 1 2 3 (simple) -> on garde compact
        const max = Math.min(totalPages, 7);
        return Array.from({ length: max }, (_, i) => i + 1);
    }, [totalPages]);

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

                        <input
                            className="am-input am-minScore"
                            type="number"
                            placeholder="Min score (0.0 - 1.0)"
                            value={filters.min_score}
                            onChange={(e) => setFilters({ ...filters, min_score: e.target.value })}
                            min="0"
                            max="1"
                            step="0.1"
                        />
                        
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
                            <table className="am-table">
                                <thead>
                                <tr>
                                    <th>Informations de base de CV</th>
                                    <th>Informations de base de l'offre</th>
                                    <th className="am-thCenter">Score global</th>
                                    <th className="am-thCenter">Recommendation</th>
                                    <th className="am-thCenter">Créée le</th>
                                </tr>
                                </thead>

                                <tbody>
                                {currentMatches.map((match) => {
                                    const rec = getRecommendationConfigByScore(match.score_global);
                                    const scoreColor = getMetricColor(match.score_global);
                                    const scorePct = Math.round(match.score_global * 100);

                                    const r = 22;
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
                                                            "Junior, 0-2 ans d'expérience, stage ou projet significatif acc..."}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="am-tdCenter">
                                                <div className="am-donut">
                                                    <svg width="54" height="54" viewBox="0 0 54 54" className="am-donutSvg">
                                                        <circle cx="27" cy="27" r={r} className="am-donutTrack" />
                                                        <circle
                                                            cx="27"
                                                            cy="27"
                                                            r={r}
                                                            className="am-donutValue"
                                                            style={{
                                                                stroke: scoreColor,
                                                                strokeDasharray: `${C}`,
                                                                strokeDashoffset: `${offset}`,
                                                            }}
                                                        />
                                                    </svg>
                                                    <div className="am-donutText" style={{ color: scoreColor }}>
                                                        {scorePct}%
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="am-tdCenter">
                          <span
                              className="am-badge"
                              style={{ color: rec.color, backgroundColor: rec.bgColor }}
                          >
  <span className="am-badgeIcon">{rec.icon}</span>
                              {rec.label}
</span>
                                            </td>

                                            <td className="am-tdCenter am-date">{formatDate(match.created_at)}</td>
                                        </tr>
                                    );
                                })}
                                </tbody>
                            </table>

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
