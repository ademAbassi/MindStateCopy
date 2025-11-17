import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Dashboard from './Dashboard';
import AllCVs from './Allcvs';
import MatchCV from './Matchcv';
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
        return (
          <div className="placeholder-view">
            <div className="placeholder-icon">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
                <path
                  d="M24 16C22.8954 16 22 16.8954 22 18V20H18C16.8954 20 16 20.8954 16 22V46C16 47.1046 16.8954 48 18 48H46C47.1046 48 48 47.1046 48 46V22C48 20.8954 47.1046 20 46 20H42V18C42 16.8954 41.1046 16 40 16H24Z"
                  stroke="#cbd5e0"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <h2>All Job Descriptions</h2>
            <p>This feature will be implemented in the next phase</p>
          </div>
        );
      case 'match-jd':
        return (
          <div className="placeholder-view">
            <div className="placeholder-icon">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
                <path
                  d="M24 16C22.8954 16 22 16.8954 22 18V20H18C16.8954 20 16 20.8954 16 22V46C16 47.1046 16.8954 48 18 48H46C47.1046 48 48 47.1046 48 46V22C48 20.8954 47.1046 20 46 20H42V18C42 16.8954 41.1046 16 40 16H24Z"
                  stroke="#cbd5e0"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <h2>Match Job Description</h2>
            <p>This feature will be implemented in the next phase</p>
          </div>
        );
      case 'settings':
        return (
          <div className="placeholder-view">
            <div className="placeholder-icon">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M36.96 12.68C35.52 6.44 26.48 6.44 25.04 12.68C24.48 14.92 21.92 16.32 19.68 15.76C13.44 14.24 9.76 21.44 15.04 25.52C16.64 26.72 16.64 29.28 15.04 30.48C9.76 34.56 13.44 41.76 19.68 40.24C21.92 39.68 24.48 41.08 25.04 43.32C26.48 49.56 35.52 49.56 36.96 43.32C37.52 41.08 40.08 39.68 42.32 40.24C48.56 41.76 52.24 34.56 46.96 30.48C45.36 29.28 45.36 26.72 46.96 25.52C52.24 21.44 48.56 14.24 42.32 15.76C40.08 16.32 37.52 14.92 36.96 12.68ZM32 40C36.4183 40 40 36.4183 40 32C40 27.5817 36.4183 24 32 24C27.5817 24 24 27.5817 24 32C24 36.4183 27.5817 40 32 40Z"
                  stroke="#cbd5e0"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <h2>Settings</h2>
            <p>Settings and configuration will be available in the next phase</p>
          </div>
        );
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