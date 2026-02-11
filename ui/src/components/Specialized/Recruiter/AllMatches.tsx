import React, { useEffect, useMemo, useState } from "react";
import "./AllMatches.css";

import { getCVById } from "../../../api/recruiter/cv";
import { getJobDescriptionById } from "../../../api/recruiter/jobDescription";
import { listMatches, getMatchById } from "../../../api/recruiter/matches";

import {
    MatchSummary,
    MatchDetailEnriched,
    CVDetail,
    JobDescriptionDetail,
} from "./types";

import MatchDetailModal from "./MatchDetailModal";
import {
    AlertCircle,
    Check,
    X,
    Search,
} from "lucide-react";
import { useRecruiterLanguage } from "./recruiterI18n";

type PageItem = number | 'ellipsis';

const range = (start: number, end: number) => {
    const len = end - start + 1;
    return Array.from({ length: len }, (_, i) => start + i);
};

const getPageItems = (
    current: number,
    total: number,
    siblingCount = 1,
    boundaryCount = 1
): PageItem[] => {
    if (total <= 0) return [];
    const totalPageNumbers = boundaryCount * 2 + siblingCount * 2 + 3;
    if (total <= totalPageNumbers) return range(1, total);
    const startPages = range(1, boundaryCount);
    const endPages = range(total - boundaryCount + 1, total);
    const leftSiblingIndex = Math.max(current - siblingCount, boundaryCount + 2);
    const rightSiblingIndex = Math.min(current + siblingCount, total - boundaryCount - 1);
    const shouldShowLeftEllipsis = leftSiblingIndex > boundaryCount + 2;
    const shouldShowRightEllipsis = rightSiblingIndex < total - boundaryCount - 1;
    const items: PageItem[] = [];
    items.push(...startPages);
    if (shouldShowLeftEllipsis) items.push('ellipsis');
    else items.push(boundaryCount + 1);
    items.push(...range(leftSiblingIndex, rightSiblingIndex));
    if (shouldShowRightEllipsis) items.push('ellipsis');
    else items.push(total - boundaryCount);
    items.push(...endPages);
    return items.filter((v, i, arr) => i === 0 || v !== arr[i - 1]);
};

const matchesTranslations = {
    Français: {
        pageTitle: "Toutes les analyses",
        searchPlaceholder: "Rechercher par CV/Offre, domaine ou ID",
        recommendationAll: "Toutes les recommandations",
        recommendationBest: "Meilleur match",
        recommendationReview: "À challenger",
        recommendationNo: "Non pertinent",
        minScorePlaceholder: "Min score (0 - 100)",
        loadingText: "Chargement des analyses...",
        emptyTitle: "Aucune analyse trouvée",
        emptySubtitle: "Essayez d'ajuster vos filtres de recherche",
        cvBaseInfo: "Informations de base de CV",
        jdBaseInfo: "Informations de base de l'offre",
        globalScore: "Score global",
        recommendationHeader: "Recommandation",
        createdAt: "Créée le",
        paginationOf: "sur",
        rowsPerPage: "Lignes par page:",
        prevPage: "Page précédente",
        nextPage: "Page suivante",
        experienceSingle: "1 année d'expérience",
        experiencePlural: "{count} années d'expérience",
    },
    English: {
        pageTitle: "All analyses",
        searchPlaceholder: "Search by CV/offer, domain, or ID",
        recommendationAll: "All recommendations",
        recommendationBest: "Best match",
        recommendationReview: "Needs review",
        recommendationNo: "Not relevant",
        minScorePlaceholder: "Min score (0 - 100)",
        loadingText: "Loading analyses...",
        emptyTitle: "No analyses found",
        emptySubtitle: "Try adjusting your search filters",
        cvBaseInfo: "CV base info",
        jdBaseInfo: "Offer base info",
        globalScore: "Global score",
        recommendationHeader: "Recommendation",
        createdAt: "Created on",
        paginationOf: "of",
        rowsPerPage: "Rows per page:",
        prevPage: "Previous page",
        nextPage: "Next page",
        experienceSingle: "1 year of experience",
        experiencePlural: "{count} years of experience",
    },
    Espagnol: {
        pageTitle: "Todos los análisis",
        searchPlaceholder: "Buscar por CV/oferta, dominio o ID",
        recommendationAll: "Todas las recomendaciones",
        recommendationBest: "Mejor coincidencia",
        recommendationReview: "Para revisar",
        recommendationNo: "No relevante",
        minScorePlaceholder: "Puntuación mín. (0 - 100)",
        loadingText: "Cargando análisis...",
        emptyTitle: "No se encontraron análisis",
        emptySubtitle: "Intenta ajustar tus filtros de búsqueda",
        cvBaseInfo: "Información base del CV",
        jdBaseInfo: "Información base de la oferta",
        globalScore: "Puntuación global",
        recommendationHeader: "Recomendación",
        createdAt: "Creado el",
        paginationOf: "de",
        rowsPerPage: "Filas por página:",
        prevPage: "Página anterior",
        nextPage: "Página siguiente",
        experienceSingle: "1 año de experiencia",
        experiencePlural: "{count} años de experiencia",
    },
    Deutsch: {
        pageTitle: "Alle Analysen",
        searchPlaceholder: "Suche nach CV/Angebot, Bereich oder ID",
        recommendationAll: "Alle Empfehlungen",
        recommendationBest: "Beste Übereinstimmung",
        recommendationReview: "Zu prüfen",
        recommendationNo: "Nicht relevant",
        minScorePlaceholder: "Min. Score (0 - 100)",
        loadingText: "Analysen werden geladen...",
        emptyTitle: "Keine Analysen gefunden",
        emptySubtitle: "Passen Sie Ihre Suchfilter an",
        cvBaseInfo: "CV-Grunddaten",
        jdBaseInfo: "Angebotsgrunddaten",
        globalScore: "Gesamtscore",
        recommendationHeader: "Empfehlung",
        createdAt: "Erstellt am",
        paginationOf: "von",
        rowsPerPage: "Zeilen pro Seite:",
        prevPage: "Vorherige Seite",
        nextPage: "Nächste Seite",
        experienceSingle: "1 Jahr Berufserfahrung",
        experiencePlural: "{count} Jahre Berufserfahrung",
    },
};

const getMatchesTranslations = (language: string) => {
    return matchesTranslations[language as keyof typeof matchesTranslations] || matchesTranslations.Français;
};

const AllMatches: React.FC = () => {
    const currentLanguage = useRecruiterLanguage();
    const t = useMemo(() => getMatchesTranslations(currentLanguage), [currentLanguage]);
    const [matches, setMatches] = useState<MatchSummary[]>([]);
    const [loading, setLoading] = useState(true);

    const [searchTerm, setSearchTerm] = useState("");
    const [filters, setFilters] = useState({ min_score: "", recommendation: "" });

    const [selectedMatch, setSelectedMatch] = useState<MatchDetailEnriched | null>(
        null
    );
    const [showDetail, setShowDetail] = useState(false);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    // Caches légers pour éviter de refetch les mêmes CV/JD plusieurs fois (pour la liste)
    const [cvCache, setCvCache] = useState<Record<number, CVDetail | null>>({});
    const [jdCache, setJdCache] = useState<Record<number, JobDescriptionDetail | null>>({});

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

            /**
             * IMPORTANT:
             * Le filtre recommendation UI ("Meilleur match / À challenger / Non pertinent")
             * est calculé côté front via le score.
             * Donc on ne l'envoie pas au backend ici (sinon mismatch possible).
             */
                // if (filters.recommendation) params.recommendation = filters.recommendation;

            const data = await listMatches(params);
            setMatches(data);

            // Précharger la page 1 (évite les "—" au premier rendu)
            const firstPage = data.slice(0, itemsPerPage);
            await Promise.all([preloadCvs(firstPage), preloadJds(firstPage)]);
        } catch (e) {
            console.error("Error loading matches:", e);
        } finally {
            setLoading(false);
        }
    };

    const preloadCvs = async (pageMatches: MatchSummary[]) => {
        const idsToFetch = Array.from(
            new Set(
                pageMatches
                    .map((m) => m.cv_id)
                    .filter((id) => typeof id === "number" && cvCache[id] === undefined)
            )
        );

        if (idsToFetch.length === 0) return;

        try {
            const results = await Promise.all(
                idsToFetch.map(async (id) => {
                    try {
                        const cv = await getCVById(id);
                        return { id, cv };
                    } catch {
                        return { id, cv: null };
                    }
                })
            );

            setCvCache((prev) => {
                const next = { ...prev };
                for (const r of results) next[r.id] = r.cv;
                return next;
            });
        } catch (e) {
            console.error("Error preloading CVs:", e);
        }
    };

    const preloadJds = async (pageMatches: MatchSummary[]) => {
        const idsToFetch = Array.from(
            new Set(
                pageMatches
                    .map((m) => m.jd_id)
                    .filter((id) => typeof id === "number" && jdCache[id] === undefined)
            )
        );

        if (idsToFetch.length === 0) return;

        try {
            const results = await Promise.all(
                idsToFetch.map(async (id) => {
                    try {
                        const jd = await getJobDescriptionById(id);
                        return { id, jd };
                    } catch {
                        return { id, jd: null };
                    }
                })
            );

            setJdCache((prev) => {
                const next = { ...prev };
                for (const r of results) next[r.id] = r.jd;
                return next;
            });
        } catch (e) {
            console.error("Error preloading JDs:", e);
        }
    };

    const handleViewMatch = async (matchId: number) => {
        try {
            setLoading(true);

            const detail = await getMatchById(matchId);

            const cvId = detail?.cv?.id;
            const jdId = detail?.job_description?.id;

            const [cvFull, jdFull] = await Promise.all([
                cvId ? getCVById(cvId) : Promise.resolve(null),
                jdId ? getJobDescriptionById(jdId) : Promise.resolve(null),
            ]);

            const enriched: MatchDetailEnriched = {
                ...detail,
                cv_full: cvFull ?? undefined,
                job_description_full: jdFull ?? undefined,
            };

            setSelectedMatch(enriched);
            setShowDetail(true);
        } catch (e) {
            console.error("Error loading match details:", e);
        } finally {
            setLoading(false);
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

    const uniqueRecommendations = [t.recommendationBest, t.recommendationReview, t.recommendationNo];

    const getMetricColor = (value: number) => {
        if (value < 0.5) return "#D02B23";
        if (value < 0.75) return "#FF8C00";
        return "#228B22";
    };

    const getRecommendationConfigByScore = (
        score: number
    ): {
        label: string;
        color: string;
        bgColor: string;
        icon: JSX.Element;
    } => {
        if (score < 0.5) {
            return {
                label: t.recommendationNo,
                color: "#D02B23",
                bgColor: "#FFF5F3",
                icon: <X size={14} />,
            };
        }

        if (score < 0.75) {
            return {
                label: t.recommendationReview,
                color: "#FF8C00",
                bgColor: "#FFF5EA",
                icon: <AlertCircle size={14} />,
            };
        }

        return {
            label: t.recommendationBest,
            color: "#228B22",
            bgColor: "#E6F8E4",
            icon: <Check size={14} />,
        };
    };

    const filteredMatches = useMemo(() => {
        return matches.filter((m) => {
            const q = searchTerm.trim().toLowerCase();

            if (q) {
                const matchesSearch =
                    m.cv_category?.toLowerCase().includes(q) ||
                    m.jd_title?.toLowerCase().includes(q) ||
                    m.cv_resource_id?.toLowerCase().includes(q) ||
                    m.jd_resource_id?.toLowerCase().includes(q);
                if (!matchesSearch) return false;
            }

            if (filters.min_score) {
                const minScore = parseFloat(filters.min_score);
                if (!isNaN(minScore)) {
                    const scorePct = Math.round((m.score_global ?? 0) * 100);
                    if (scorePct < minScore) return false;
                }
            }

            if (filters.recommendation) {
                const label = getRecommendationConfigByScore(m.score_global ?? 0).label;
                if (label !== filters.recommendation) return false;
            }

            return true;
        });
    }, [matches, searchTerm, filters.min_score, filters.recommendation]);

    // Pagination
    const totalPages = Math.max(1, Math.ceil(filteredMatches.length / itemsPerPage));
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const currentMatches = filteredMatches.slice(startIndex, endIndex);

    // Précharger CV + JD de la page courante
    useEffect(() => {
        Promise.all([preloadCvs(currentMatches), preloadJds(currentMatches)]).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentPage, itemsPerPage, filteredMatches.length]);

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date
            .toLocaleString("fr-FR", {
                month: "long",
                day: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
            })
            .replace(",", ",");
    };

    const safeCurrentPage = Math.min(currentPage, totalPages);

    const pageItems = useMemo(() => {
        return getPageItems(safeCurrentPage, totalPages, 1, 1);
    }, [safeCurrentPage, totalPages]);

    // Gérer la saisie du score : uniquement des nombres entre 0 et 100
    const handleScoreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;

        if (raw === "") {
            setFilters({ ...filters, min_score: "" });
            return;
        }

        const num = parseInt(raw, 10);
        if (!isNaN(num) && num >= 0 && num <= 100) {
            setFilters({ ...filters, min_score: String(num) });
        }
    };

    const formatExperience = (years?: number) => {
        if (years === undefined || years === null) return "—";
        const n = Number(years);
        if (Number.isNaN(n)) return "—";
        if (n === 1) return t.experienceSingle;
        return t.experiencePlural.replace("{count}", String(n));
    };

    if (showDetail && selectedMatch) {
        return <MatchDetailModal match={selectedMatch} onClose={handleCloseDetail} />;
    }

    return (
        <div className="am-page">
            <div className="am-container">
                <div className="am-header">
                    <h1 className="am-title">{t.pageTitle}</h1>

                    <div className="am-filters">
                        <div className="am-search">
                            <Search className="am-searchIcon" size={16} />
                            <input
                                className="am-input"
                                type="text"
                                placeholder={t.searchPlaceholder}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>

                        <div className="am-selectWrap">
                            <select
                                className="am-select"
                                value={filters.recommendation}
                                onChange={(e) =>
                                    setFilters({ ...filters, recommendation: e.target.value })
                                }
                            >
                                <option value="">{t.recommendationAll}</option>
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
                                placeholder={t.minScorePlaceholder}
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
                            <div className="am-loadingText">{t.loadingText}</div>
                        </div>
                    ) : filteredMatches.length === 0 ? (
                        <div className="am-empty">
                            <div className="am-emptyTitle">{t.emptyTitle}</div>
                            <div className="am-emptyText">
                                {t.emptySubtitle}
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="am-tableWrap">
                                <table className="am-table">
                                    <thead>
                                    <tr>
                                        <th>{t.cvBaseInfo}</th>
                                        <th>{t.jdBaseInfo}</th>
                                        <th>{t.globalScore}</th>
                                        <th>{t.recommendationHeader}</th>
                                        <th>{t.createdAt}</th>
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {currentMatches.map((match) => {
                                        const score = match.score_global ?? 0;
                                        const rec = getRecommendationConfigByScore(score);
                                        const scoreColor = getMetricColor(score);
                                        const scorePct = Math.round(score * 100);

                                        const r = 20;
                                        const C = 2 * Math.PI * r;
                                        const offset = C * (1 - score);

                                        // CV (via cache)
                                        const cv = cvCache[match.cv_id];
                                        const cvCategorySpecific = cv?.category_specific ?? "—";
                                        const cvSeniorite = cv?.seniorite ?? "—";
                                        const cvExperience = formatExperience(cv?.annee_experience);

                                        // JD (via cache) -> ce que tu as demandé
                                        const jd = jdCache[match.jd_id];
                                        const jdCategoryGlobal = jd?.category_global ?? "—";
                                        const jdCategorySpecific = jd?.category_specific ?? "—";
                                        const jdSeniorite = jd?.seniorite_souhaitee ?? "—";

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
                                                        <div className="am-kicker">
                                                            {match.cv_category ?? "—"}
                                                        </div>
                                                        <div className="am-main">{cvCategorySpecific}</div>
                                                        <div className="am-sub">
                                                            {cvSeniorite}, {cvExperience}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="am-cell">
                                                        {/* ✅ jd_title -> category_global */}
                                                        <div className="am-kicker">{jdCategoryGlobal}</div>

                                                        {/* ✅ jd_resource_id (ou jd_title) -> category_specific */}
                                                        <div className="am-main">{jdCategorySpecific}</div>

                                                        {/* ✅ jd_id -> seniorite_souhaitee */}
                                                        <div className="am-sub">{jdSeniorite}</div>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="am-donut">
                                                        <svg
                                                            width="52"
                                                            height="52"
                                                            viewBox="0 0 52 52"
                                                            className="am-donutSvg"
                                                        >
                                                            <circle
                                                                cx="26"
                                                                cy="26"
                                                                r={r}
                                                                className="am-donutTrack"
                                                            />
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
                                                        <span
                                                            className="am-donutText"
                                                            style={{ color: scoreColor }}
                                                        >
                                {scorePct}%
                              </span>
                                                    </div>
                                                </td>

                                                <td>
                            <span
                                className="am-badge"
                                style={{
                                    color: rec.color,
                                    backgroundColor: rec.bgColor,
                                }}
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
                        </>
                    )}
                </div>

                {filteredMatches.length > 0 && (
                    <div className="am-footer">
                        <div className="am-footerLeft">
                            <span>{filteredMatches.length === 0 ? '0-0' : `${startIndex + 1}-${Math.min(endIndex, filteredMatches.length)}`} {t.paginationOf} {filteredMatches.length}</span>
                            <div className="am-rowsPerPage">
                                <span>{t.rowsPerPage}</span>
                                <select
                                    value={itemsPerPage}
                                    onChange={(e) => {
                                        setItemsPerPage(Number(e.target.value));
                                        setCurrentPage(1);
                                    }}
                                    className="am-rowsSelect"
                                >
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                </select>
                            </div>
                        </div>

                        <div className="am-pagination">
                            <button className="am-pageBtn" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={safeCurrentPage === 1} aria-label={t.prevPage}>
                                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                                    <path d="M10 4L6 8L10 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </button>

                            {pageItems.map((item, idx) =>
                                item === 'ellipsis' ? (
                                    <span key={`e-${idx}`} className="am-ellipsis">…</span>
                                ) : (
                                    <button key={item} className={`am-pageNum ${item === safeCurrentPage ? 'is-active' : ''}`} onClick={() => setCurrentPage(item)}>
                                        {item}
                                    </button>
                                )
                            )}

                            <button className="am-pageBtn" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={safeCurrentPage === totalPages} aria-label={t.nextPage}>
                                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                                    <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AllMatches;
