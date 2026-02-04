import React, { useMemo } from 'react';
import './TopNav.css';

interface TopNavProps {
  activeView: string;
  onNavigate: (view: string) => void;
}

type TabsKey = 'cv' | 'offres' | 'historique';

const TopNav: React.FC<TopNavProps> = ({ activeView, onNavigate }) => {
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
            Gestion des CV
          </button>

          <button
              className={`tab ${activeTab === 'offres' ? 'active' : ''}`}
              onClick={() => handleNavigate('all-jds')}
              type="button"
          >
            Gestion des offres
          </button>

          <button
              className={`tab ${activeTab === 'historique' ? 'active' : ''}`}
              onClick={() => handleNavigate('all-matches')}
              type="button"
          >
            Historique des analyses
          </button>
        </div>
      </header>
  );
};

export default TopNav;
