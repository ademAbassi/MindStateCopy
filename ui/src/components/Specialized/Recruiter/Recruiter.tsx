import React, { useState } from 'react';
import Dashboard from './Dashboard';
import AllCVs from './Allcvs';
import MatchCV from './Matchcv';
import AllJDs from './AllJDs';
import MatchJD from './MatchJD';
import AllMatches from './AllMatches';
import ProfileMatchResults from './ProfileMatchResults';
import FindOffers from './FindOffers';
import './Recruiter.css';
import TopNav from './TopNav';
import { CVMatchResponse, JDMatchResponse } from './types';

function Recruiter() {
  const [activeView, setActiveView] = useState('all-cvs');

  // CV → JD matches (existing flow)
  const [matchResult, setMatchResult] = useState<CVMatchResponse | null>(null);

  // JD → CV matches (from findProfilesForJD)
  const [jdMatchResult, setJdMatchResult] = useState<JDMatchResponse | null>(null);

  const handleJDsMatch = (result: JDMatchResponse) => {
    setJdMatchResult(result);
    // Navigate to a dedicated results view that renders ProfileMatchResults
    setActiveView('profile-match-results');
  };

  const renderContent = () => {
    switch (activeView) {

      case 'all-cvs':
        return (
          <AllCVs
            onMatch={(result) => {
              setMatchResult(result);
              setActiveView('match-cv');
            }}
            onNavigate={() => {
              setMatchResult(null);
              setActiveView('match-cv');
            }}
          />
        );

      case 'match-cv':
        return (
          <MatchCV
            result={matchResult}
            onReset={() => {
              setMatchResult(null);
              setActiveView('all-cvs');
            }}
          />
        );

      case 'all-jds':
        return (
          <AllJDs
            onMatch={handleJDsMatch}
            onNavigate={() => {
              setJdMatchResult(null);
              setActiveView('match-jd');
            }}
          />
        );

      case 'profile-match-results':
        // This view is used when you click "Find CV" from AllJDs
        if (!jdMatchResult) {
          // If somehow no result in state, fall back to JD list
          return <AllJDs onMatch={handleJDsMatch} />;
        }
        return (
          <ProfileMatchResults
            results={jdMatchResult}
            onReset={() => {
              setJdMatchResult(null);
              setActiveView('all-jds');
            }}
          />
        );

       case 'match-jd':
        // This keeps your existing "Match JD" flow (upload/paste JD then show results)
        return <MatchJD onReset={() => {
              setMatchResult(null);
              setActiveView('all-jds');
            }} />;

      case 'all-matches':
        return <AllMatches />;


        


      default:
        return <Dashboard />;
    }
  };



  return (

      <div className="app topnav-app">
          <TopNav activeView={activeView} onNavigate={setActiveView} />
      <main className="main-content">
        {renderContent()}
      </main>
      </div>
  );
}

export default Recruiter;
