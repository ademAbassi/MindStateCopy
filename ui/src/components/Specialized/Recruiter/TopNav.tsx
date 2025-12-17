import React, { useState, useEffect } from 'react';
import './TopNav.css';

interface TopNavProps {
  activeView: string;
  onNavigate: (view: string) => void;
}

const TopNav: React.FC<TopNavProps> = ({ activeView, onNavigate }) => {
  const [cvOpen, setCvOpen] = useState(false);
  const [jdOpen, setJdOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    // auto open sections when a child view is active
    if (activeView === 'all-cvs' || activeView === 'match-cv') setCvOpen(true);
    if (activeView === 'all-jds' || activeView === 'match-jd') setJdOpen(true);
  }, [activeView]);

  const navItemClass = (view: string) => (activeView === view ? 'nav-link active' : 'nav-link');

  const handleNavigate = (view: string) => {
    onNavigate(view);
    // close dropdowns and mobile menu after navigation
    setCvOpen(false);
    setJdOpen(false);
    setMobileOpen(false);
  };

  return (
    <header className="topnav">
      <div className="topnav-left">
        <button
          className="hamburger"
          aria-label="Toggle menu"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <span className={`hamburger-line ${mobileOpen ? 'open' : ''}`} />
          <span className={`hamburger-line ${mobileOpen ? 'open' : ''}`} />
          <span className={`hamburger-line ${mobileOpen ? 'open' : ''}`} />
        </button>

        <div className="logo" onClick={() => handleNavigate('dashboard')}>
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" className="logo-svg">
            <rect width="32" height="32" rx="8" fill="url(#g)" />
            <path d="M16 8L22 12V20L16 24L10 20V12L16 8Z" stroke="white" strokeWidth="2" fill="none" />
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="32" y2="32">
                <stop offset="0%" stopColor="#667eea" />
                <stop offset="100%" stopColor="#764ba2" />
              </linearGradient>
            </defs>
          </svg>
          <span className="logo-text">Recruiter AI</span>
        </div>
      </div>

      <nav className={`topnav-center ${mobileOpen ? 'open' : ''}`} aria-label="Main navigation">
        <button className={navItemClass('dashboard')} onClick={() => handleNavigate('dashboard')}>
          Dashboard
        </button>

        {/* CVs dropdown — opens on hover and on click */}
        <div
          className="nav-dropdown"
          onMouseEnter={() => setCvOpen(true)}
          onMouseLeave={() => setCvOpen(false)}
        >
          <button
            className={`nav-link ${cvOpen ? 'open' : ''}`}
            onClick={() => setCvOpen((s) => !s)}
            aria-expanded={cvOpen}
            aria-haspopup="true"
          >
            CVs
            <span className={`chev ${cvOpen ? 'rot' : ''}`} />
          </button>

          {cvOpen && (
            <div className="dropdown-menu">
              <button className={navItemClass('all-cvs')} onClick={() => handleNavigate('all-cvs')}>
                All CVs
              </button>
              <button className={navItemClass('match-cv')} onClick={() => handleNavigate('match-cv')}>
                Match CV
              </button>
            </div>
          )}
        </div>

        {/* JDs dropdown — opens on hover and on click */}
        <div
          className="nav-dropdown"
          onMouseEnter={() => setJdOpen(true)}
          onMouseLeave={() => setJdOpen(false)}
        >
          <button
            className={`nav-link ${jdOpen ? 'open' : ''}`}
            onClick={() => setJdOpen((s) => !s)}
            aria-expanded={jdOpen}
            aria-haspopup="true"
          >
            Job Descriptions
            <span className={`chev ${jdOpen ? 'rot' : ''}`} />
          </button>

          {jdOpen && (
            <div className="dropdown-menu">
              <button className={navItemClass('all-jds')} onClick={() => handleNavigate('all-jds')}>
                All Job Descriptions
              </button>
              <button className={navItemClass('match-jd')} onClick={() => handleNavigate('match-jd')}>
                Match Job Description
              </button>
            </div>
          )}
        </div>

        <button className={navItemClass('all-matches')} onClick={() => handleNavigate('all-matches')}>
          Match History
        </button>
      </nav>

      <div className="topnav-right">
        <div className="user">
          <div className="user-avatar">AI</div>
          <div className="user-meta">
            <div className="user-name">Recruiter AI</div>
            <div className="user-status">Online</div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default TopNav;
