import React, { useMemo } from 'react';
import './TopNav.css';
import { useRecruiterLanguage } from './recruiterI18n';

interface TopNavProps {
  activeView: string;
  onNavigate: (view: string) => void;
}

type TabsKey = 'cv' | 'offres' | 'historique';

const navTranslations = {
  Français: {
    cvs: "Gestion des CV",
    offers: "Gestion des offres",
    history: "Historique des analyses",
  },
  English: {
    cvs: "CV management",
    offers: "Job offers",
    history: "Analysis history",
  },
  Espagnol: {
    cvs: "Gestión de CV",
    offers: "Gestión de ofertas",
    history: "Historial de análisis",
  },
  Deutsch: {
    cvs: "CV-Verwaltung",
    offers: "Stellenangebote",
    history: "Analyseverlauf",
  },
};

const getNavTranslations = (language: string) => {
  return navTranslations[language as keyof typeof navTranslations] || navTranslations.Français;
};

const TopNav: React.FC<TopNavProps> = ({ activeView, onNavigate }) => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getNavTranslations(currentLanguage), [currentLanguage]);
  const activeTab: TabsKey | null = useMemo(() => {
    if (activeView === 'all-cvs' || activeView === 'match-cv') return 'cv';
    if (activeView === 'all-jds' || activeView === 'match-jd') return 'offres';
    if (activeView === 'all-matches') return 'historique';
    return null;
  }, [activeView]);

  const handleNavigate = (view: string) => onNavigate(view);

  return (
      <header className="topnav topnav--tabs-only">
        <div className="tabs">
          <button
              className={`tab ${activeTab === 'cv' ? 'active' : ''}`}
              onClick={() => handleNavigate('all-cvs')}
              type="button"
          >
            {t.cvs}
          </button>

          <button
              className={`tab ${activeTab === 'offres' ? 'active' : ''}`}
              onClick={() => handleNavigate('all-jds')}
              type="button"
          >
            {t.offers}
          </button>

          <button
              className={`tab ${activeTab === 'historique' ? 'active' : ''}`}
              onClick={() => handleNavigate('all-matches')}
              type="button"
          >
            {t.history}
          </button>
        </div>
      </header>
  );
};

export default TopNav;
