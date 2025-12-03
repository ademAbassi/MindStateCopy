import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Dashboard from './Dashboard';
import AllCVs from './Allcvs';
import MatchCV from './Matchcv';
import AllJDs from './AllJDs';
import MatchJD from './MatchJD';
import AllMatches from './AllMatches';
import './Recruiter.css';
import { CVMatchResponse } from './types';
function Recruiter() {
  const [activeView, setActiveView] = useState('dashboard');
  const [matchResult, setMatchResult] = useState<CVMatchResponse | null>(null);
  const renderContent = () => {
    switch (activeView) {
      case 'dashboard':
        return <Dashboard />;
      case "all-cvs":
        return (
          <AllCVs
            onMatch={(result) => {
              setMatchResult(result);
              setActiveView("match-cv");
            }}
          />
        );

      case "match-cv":
        return (
          <MatchCV
            result={matchResult}
            onReset={() => {
              setMatchResult(null);
              setActiveView("all-cvs");
            }}
          />
        );
      case 'all-jds':
       return <AllJDs />;
      case 'match-jd':
        return <MatchJD />;
      case 'all-matches':
        return <AllMatches />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="app">
      <Sidebar activeView={activeView} onNavigate={setActiveView} />
      <main className="main-content">
        {renderContent()}
      </main>
    </div>
  );
}

export default Recruiter;