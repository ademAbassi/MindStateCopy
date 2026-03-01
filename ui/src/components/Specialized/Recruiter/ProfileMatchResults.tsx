import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown, ChevronUp, ArrowUpRight, TrendingUp, AlertCircle, X, ArrowRight, ArrowDown, TrendingDown } from 'lucide-react';
import './ProfileMatchResults.css';
import { downloadCV, getCVById } from '../../../api/recruiter/cv';
import { Download } from "lucide-react";
import { useRecruiterLanguage } from './recruiterI18n';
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

const profileMatchTranslations = {
  Français: {
    backLabel: "Retour",
    title: "Résultats de Matching",
    profileSingle: "profil trouvé",
    profilePlural: "profils trouvés",
    noMatchTitle: "Aucune correspondance trouvée",
    noMatchSubtitle: "Essayez d'ajuster vos critères ou téléchargez un autre CV",
    high: "Élevé",
    medium: "Moyen",
    low: "Faible",
    recommendationTop: "Top profil",
    recommendationReview: "À challenger",
    recommendationNo: "Non pertinent",
    positionFallback: "Poste #{id}",
    prefilterSuccess: "Préfiltre réussi",
    prefilterFail: "Préfiltre échoué",
    scoreGlobal: "Score Global",
    recommendation: "Recommandation",
    domain: "Domaine",
    seniority: "Séniorité",
    sector: "Secteur",
    mainSkills: "Compétences principales",
    secondarySkills: "Compétences périphériques",
    globalSkills: "Compétences globales",
    aiJustification: "Justification IA",
    downloadCv: "Télécharger CV",
  },
  English: {
    backLabel: "Back",
    title: "Matching Results",
    profileSingle: "profile found",
    profilePlural: "profiles found",
    noMatchTitle: "No matches found",
    noMatchSubtitle: "Try adjusting your criteria or upload another CV",
    high: "High",
    medium: "Medium",
    low: "Low",
    recommendationTop: "Top profile",
    recommendationReview: "Needs review",
    recommendationNo: "Not relevant",
    positionFallback: "Role #{id}",
    prefilterSuccess: "Prefilter passed",
    prefilterFail: "Prefilter failed",
    scoreGlobal: "Global score",
    recommendation: "Recommendation",
    domain: "Domain",
    seniority: "Seniority",
    sector: "Sector",
    mainSkills: "Main skills",
    secondarySkills: "Secondary skills",
    globalSkills: "Overall skills",
    aiJustification: "AI justification",
    downloadCv: "Download CV",
  },
  Espagnol: {
    backLabel: "Volver",
    title: "Resultados de emparejamiento",
    profileSingle: "perfil encontrado",
    profilePlural: "perfiles encontrados",
    noMatchTitle: "No se encontraron coincidencias",
    noMatchSubtitle: "Intenta ajustar tus criterios o sube otro CV",
    high: "Alto",
    medium: "Medio",
    low: "Bajo",
    recommendationTop: "Perfil top",
    recommendationReview: "Para revisar",
    recommendationNo: "No relevante",
    positionFallback: "Puesto #{id}",
    prefilterSuccess: "Prefiltro superado",
    prefilterFail: "Prefiltro fallido",
    scoreGlobal: "Puntuación global",
    recommendation: "Recomendación",
    domain: "Dominio",
    seniority: "Senioridad",
    sector: "Sector",
    mainSkills: "Habilidades principales",
    secondarySkills: "Habilidades secundarias",
    globalSkills: "Habilidades globales",
    aiJustification: "Justificación IA",
    downloadCv: "Descargar CV",
  },
  Deutsch: {
    backLabel: "Zurück",
    title: "Matching-Ergebnisse",
    profileSingle: "Profil gefunden",
    profilePlural: "Profile gefunden",
    noMatchTitle: "Keine Treffer gefunden",
    noMatchSubtitle: "Passen Sie Ihre Kriterien an oder laden Sie ein anderes CV hoch",
    high: "Hoch",
    medium: "Mittel",
    low: "Niedrig",
    recommendationTop: "Top-Profil",
    recommendationReview: "Zu prüfen",
    recommendationNo: "Nicht relevant",
    positionFallback: "Position #{id}",
    prefilterSuccess: "Vorfilter bestanden",
    prefilterFail: "Vorfilter nicht bestanden",
    scoreGlobal: "Gesamtscore",
    recommendation: "Empfehlung",
    domain: "Bereich",
    seniority: "Seniorität",
    sector: "Branche",
    mainSkills: "Hauptkompetenzen",
    secondarySkills: "Nebenkompetenzen",
    globalSkills: "Gesamtkompetenzen",
    aiJustification: "KI-Begründung",
    downloadCv: "CV herunterladen",
  },
};

const getProfileMatchTranslations = (language: string) => {
  return profileMatchTranslations[language as keyof typeof profileMatchTranslations] || profileMatchTranslations.Français;
};

const extractCandidateName = (source: any): string => {
  if (!source) return '';

  const directCandidates = [
    source.candidate_name,
    source.candidateName,
    source.full_name,
    source.fullName,
    source.name,
    source.nom,
    source.last_name,
    source.lastName,
    source.first_name,
    source.firstName,
    source.nom_complet,
    source?.personal_info?.name,
    source?.personal_info?.full_name,
    source?.personal_info?.candidate_name,
    source?.personalInformation?.name,
    source?.personalInformation?.fullName,
  ];

  for (const candidate of directCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  const firstName = typeof source.prenom === 'string' ? source.prenom.trim() : '';
  const lastName = typeof source.nom === 'string' ? source.nom.trim() : '';
  const mergedName = `${firstName} ${lastName}`.trim();
  if (mergedName) return mergedName;

  const rawText = typeof source.raw_text === 'string' ? source.raw_text : typeof source.rawText === 'string' ? source.rawText : '';
  if (rawText) {
    const firstLine = rawText
      .split('\n')
      .map((line: string) => line.trim())
      .find((line: string) => line.length > 0);
    if (firstLine) return firstLine;
  }

  const fileCandidate =
    (typeof source.filename === 'string' && source.filename) ||
    (typeof source.fileName === 'string' && source.fileName) ||
    (typeof source.file_path === 'string' && source.file_path) ||
    (typeof source.cv_file_path === 'string' && source.cv_file_path) ||
    '';

  if (fileCandidate) {
    const base = fileCandidate.split('/').pop()?.split('\\').pop() || fileCandidate;
    return base.replace(/\.[^/.]+$/, '').trim();
  }

  return '';
};

const ProfileMatchResults: React.FC<MatchResultsProps> = ({ results, onReset }) => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getProfileMatchTranslations(currentLanguage), [currentLanguage]);
  const [expandedCards, setExpandedCards] = useState<Set<number>>(new Set());
  const [deduplicatedMatches, setDeduplicatedMatches] = useState<Match[]>([]);
  const [candidateNamesByCvId, setCandidateNamesByCvId] = useState<Record<number, string>>({});
  const [deduplicating, setDeduplicating] = useState(true);

  useEffect(() => {
    const deduplicateMatches = async () => {
      if (!results?.matches || results.matches.length === 0) {
        setDeduplicatedMatches([]);
        setCandidateNamesByCvId({});
        setDeduplicating(false);
        return;
      }

      try {
        const namesByCvId: Record<number, string> = {};
        // Fetch CV details with a local cache (avoid duplicate calls for same cv_id)
        const cvCache = new Map<number, any | null>();
        const cvDetails: Array<{ match: Match; name: string; email: string; phone: string }> = [];
        for (const match of results.matches) {
          let cv = cvCache.get(match.cv_id);
          if (cv === undefined) {
            try {
              cv = await getCVById(match.cv_id);
            } catch {
              cv = null;
            }
            cvCache.set(match.cv_id, cv);
          }

          if (cv) {
            const candidateName = extractCandidateName(cv) || extractCandidateName(match);
            if (candidateName) {
              namesByCvId[match.cv_id] = candidateName;
            }
            cvDetails.push({
              match,
              name: candidateName.trim().toLowerCase(),
              email: (cv.email || '').trim().toLowerCase(),
              phone: (cv.phone || '').trim().replace(/\s+/g, ''),
            });
            continue;
          }

          const candidateName = extractCandidateName(match);
          if (candidateName) {
            namesByCvId[match.cv_id] = candidateName;
          }
          cvDetails.push({
            match,
            name: candidateName.trim().toLowerCase(),
            email: '',
            phone: `__unknown_${match.cv_id}`,
          });
        }

        // Build dedup map: group by (name + email + phone), keep the one with highest score_global
        const dedupMap = new Map<string, Match>();
        for (const { match, name, email, phone } of cvDetails) {
          const key = `${name}||${email}||${phone}`;
          const existing = dedupMap.get(key);
          if (!existing || match.score_global > existing.score_global) {
            dedupMap.set(key, match);
          }
        }

        setCandidateNamesByCvId(namesByCvId);
        setDeduplicatedMatches(Array.from(dedupMap.values()));
      } catch {
        // Fallback: show all matches without dedup
        const fallbackNames: Record<number, string> = {};
        for (const match of results.matches) {
          const candidateName = extractCandidateName(match);
          if (candidateName) {
            fallbackNames[match.cv_id] = candidateName;
          }
        }
        setCandidateNamesByCvId(fallbackNames);
        setDeduplicatedMatches(results.matches);
      } finally {
        setDeduplicating(false);
      }
    };

    setDeduplicating(true);
    deduplicateMatches();
  }, [results]);

  const toggleExpand = (cvId: number) => {
    setExpandedCards(prev => {
      const newSet = new Set(prev);
      if (newSet.has(cvId)) {
        newSet.delete(cvId);
      } else {
        newSet.add(cvId);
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
      label: t.high, 
      color: 'high',
      icon: <TrendingUp size={14} />
    };
    if (score >= 0.50) return { 
      label: t.medium, 
      color: 'medium',
      icon: <ArrowRight size={14} />
    };
    return { 
      label: t.low, 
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
        label: t.recommendationTop,
        color: 'top-profil',
        icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      };
    }
    
    if (lowerRec.includes('challenger')) {
      return {
        label: t.recommendationReview,
        color: 'challenger',
        icon: <AlertCircle size={14} />
      };
    }
    
    return {
      label: t.recommendationNo,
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
        <button className="reset-btn" onClick={onReset} type="button" aria-label={t.backLabel}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <div className="header-content">
          <h1 className="page-title">{t.title}</h1>
          <p className="page-subtitle">
            {deduplicatedMatches.length} {deduplicatedMatches.length > 1 ? t.profilePlural : t.profileSingle}
          </p>
        </div>
      </div>

      {deduplicating ? (
        <div className="no-matches" />
      ) : deduplicatedMatches.length === 0 ? (
        <div className="no-matches">
          <div className="no-matches-icon">
            <svg 
    width="166" 
    height="145" 
    viewBox="0 0 166 145" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
              <svg width="166" height="145" viewBox="0 0 166 145" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M82.5595 114.24C83.3172 114.24 83.9315 113.626 83.9315 112.868C83.9315 112.11 83.3172 111.496 82.5595 111.496C81.8018 111.496 81.1875 112.11 81.1875 112.868C81.1875 113.626 81.8018 114.24 82.5595 114.24Z" fill="#BB8DFE"/>
<path d="M42.7012 10.9473V16.9673" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M39.6768 13.958H45.7108" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M111.232 48.9151C99.5137 48.9151 87.5857 48.4391 76.4277 45.3311C65.4797 42.2931 55.4277 36.3991 46.4677 29.5811C40.6017 25.1431 35.2677 21.6011 27.6517 22.1331C20.201 22.5363 13.076 25.3186 7.32369 30.0711C-2.36431 38.5551 -0.90831 54.2771 2.96969 65.2811C8.79369 81.8991 26.5177 93.4771 41.5817 100.967C58.9837 109.661 78.1077 114.715 97.2737 117.613C114.074 120.175 135.662 122.023 150.222 111.061C163.592 100.967 167.26 77.9511 163.984 62.4111C163.189 57.8203 160.744 53.678 157.11 50.7631C147.716 43.8891 133.702 48.4811 123.146 48.7051C119.226 48.7891 115.236 48.8871 111.232 48.9151Z" fill="#BB8DFE"/>
<path d="M92.2743 2.744C93.0321 2.744 93.6463 2.12973 93.6463 1.372C93.6463 0.614265 93.0321 0 92.2743 0C91.5166 0 90.9023 0.614265 90.9023 1.372C90.9023 2.12973 91.5166 2.744 92.2743 2.744Z" fill="#BB8DFE"/>
<path d="M20.9873 109.577V115.597" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M17.9766 112.588H23.9966" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M83.1196 144.857C111.504 144.857 134.514 143.422 134.514 141.651C134.514 139.881 111.504 138.445 83.1196 138.445C54.7355 138.445 31.7256 139.881 31.7256 141.651C31.7256 143.422 54.7355 144.857 83.1196 144.857Z" fill="#BB8DFE"/>
<path d="M124.433 107.309H35.6587C35.0646 107.308 34.4777 107.179 33.9385 106.929C33.3994 106.68 32.9209 106.316 32.5361 105.863C32.1513 105.411 31.8695 104.88 31.71 104.307C31.5506 103.735 31.5174 103.135 31.6127 102.549L42.9667 33.6966C43.1201 32.7384 43.6105 31.8663 44.3497 31.2375C45.0889 30.6087 46.0282 30.2644 46.9987 30.2666H135.773C136.366 30.2667 136.953 30.396 137.492 30.6457C138.03 30.8954 138.508 31.2594 138.892 31.7124C139.275 32.1654 139.556 32.6965 139.713 33.2688C139.871 33.8412 139.902 34.441 139.805 35.0266L128.507 103.879C128.349 104.843 127.852 105.719 127.105 106.348C126.358 106.977 125.41 107.318 124.433 107.309Z" fill="#BB8DFE"/>
<path d="M125.527 28.4674L72.8329 4.94027C71.2797 4.24677 69.4583 4.94373 68.7648 6.49698L52.0641 43.902C51.3706 45.4552 52.0675 47.2766 53.6208 47.9701L106.315 71.4972C107.868 72.1907 109.69 71.4938 110.383 69.9405L127.084 32.5355C127.777 30.9823 127.08 29.1609 125.527 28.4674Z" fill="white" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M80.5566 35.7136C81.9437 33.7674 83.9609 32.3605 86.2665 31.7315C88.5721 31.1025 91.0243 31.2899 93.2076 32.2621C95.3908 33.2342 97.1708 34.9313 98.2459 37.0657C99.321 39.2001 99.6251 41.6406 99.1066 43.9736" stroke="#BB8DFE" stroke-width="0.952" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M105.756 33.5998C106.553 33.5998 107.198 32.9542 107.198 32.1578C107.198 31.3614 106.553 30.7158 105.756 30.7158C104.96 30.7158 104.314 31.3614 104.314 32.1578C104.314 32.9542 104.96 33.5998 105.756 33.5998Z" fill="#BB8DFE"/>
<path d="M84.8688 24.2756C85.6652 24.2756 86.3108 23.63 86.3108 22.8336C86.3108 22.0372 85.6652 21.3916 84.8688 21.3916C84.0724 21.3916 83.4268 22.0372 83.4268 22.8336C83.4268 23.63 84.0724 24.2756 84.8688 24.2756Z" fill="#BB8DFE"/>
<path d="M124.04 107.281H34.8323C33.7468 107.277 32.7071 106.844 31.9408 106.075C31.1746 105.306 30.7443 104.265 30.7443 103.179V40.2771C30.7313 39.7315 30.8273 39.1886 31.0267 38.6805C31.2261 38.1724 31.525 37.7092 31.9057 37.318C32.2864 36.9269 32.7414 36.6156 33.2439 36.4026C33.7465 36.1895 34.2865 36.0789 34.8323 36.0771H67.3263C68.0803 36.0799 68.819 36.2904 69.4611 36.6856C70.1033 37.0808 70.6241 37.6453 70.9663 38.3171L75.6003 47.3892C75.9413 48.062 76.4619 48.6274 77.1043 49.0227C77.7467 49.4181 78.486 49.628 79.2403 49.6291H124.04C125.125 49.6291 126.164 50.0598 126.931 50.8265C127.698 51.5931 128.128 52.6329 128.128 53.7171V103.179C128.128 104.265 127.698 105.306 126.932 106.075C126.166 106.844 125.126 107.277 124.04 107.281Z" fill="white" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M110.307 51.7715C105.154 51.7687 100.115 53.2944 95.8286 56.1556C91.5422 59.0167 88.2006 63.0849 86.2265 67.8454C84.2524 72.6059 83.7345 77.8449 84.7382 82.8998C85.7419 87.9547 88.2222 92.5984 91.8654 96.2435C95.5085 99.8886 100.151 102.371 105.205 103.378C110.26 104.384 115.499 103.869 120.26 101.898C125.022 99.926 129.092 96.5866 131.955 92.3018C134.819 88.0169 136.347 82.9791 136.347 77.8255C136.347 70.918 133.604 64.2931 128.721 59.4075C123.838 54.5218 117.215 51.7752 110.307 51.7715Z" fill="white" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M128.844 96.7256L135.788 103.67" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M135.002 100.295L132.845 102.552C131.878 103.564 131.914 105.168 132.925 106.135L151.647 124.032C152.659 124.999 154.263 124.963 155.23 123.951L157.387 121.695C158.354 120.683 158.318 119.079 157.307 118.112L138.585 100.215C137.573 99.2476 135.969 99.2838 135.002 100.295Z" fill="#BB8DFE"/>
<path d="M148.863 1.37109V7.4051" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M145.839 4.39551H151.873" stroke="#BB8DFE" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>

            </svg>
          </div>
          <h3>{t.noMatchTitle}</h3>
          <p>{t.noMatchSubtitle}</p>
        </div>
      ) : (
        <div className="matches-grid">
          {deduplicatedMatches.map((match) => {
            const scoreLevel = getScoreLevel(match.score_global);
            const recommendationConfig = getRecommendationConfig(match.recommendation);
            const isExpanded = expandedCards.has(match.cv_id);
            const candidateName = extractCandidateName(match) || candidateNamesByCvId[match.cv_id] || '';
            
            return (
              <div key={match.cv_id} className="match-card">
                {/* Header */}
                <div className="card-header">
                  <div className="job-title-group">
                    <h3 className="job-title">{match.cv_category || t.positionFallback.replace("{id}", String(match.jd_id))}</h3>
                    {candidateName && <p className="candidate-name">{candidateName}</p>}
                  </div>
                  <span className={`prefilter-badge ${match.passed_prefilter ? 'success' : 'warning'}`}>
                    {match.passed_prefilter ? t.prefilterSuccess : t.prefilterFail}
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
  <span className="score-label-text">{t.scoreGlobal}</span>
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
                    <span className="recommendation-label">{t.recommendation}</span>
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
                    <span className="metric-label">{t.domain}</span>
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
                    <span className="metric-label">{t.seniority}</span>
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
                    <span className="metric-label">{t.sector}</span>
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
                    <span className="competence-label">{t.mainSkills}</span>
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
                    <span className="competence-label">{t.secondarySkills}</span>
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
                    <span className="competence-label">{t.globalSkills}</span>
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
                      toggleExpand(match.cv_id);
                    }}
                  >
                    <span className="justification-label">{t.aiJustification}</span>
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
      <span>{t.downloadCv}</span>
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
