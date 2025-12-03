import React, { useState, useEffect } from 'react';
import './Sidebar.css';

interface SidebarProps {
  activeView: string;
  onNavigate: (view: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ activeView, onNavigate }) => {
  const [cvExpanded, setCvExpanded] = useState(false);
  const [jdExpanded, setJdExpanded] = useState(false);
  useEffect(() => {
    if (activeView === "all-cvs" || activeView === "match-cv") {
      setCvExpanded(true);     // Auto-expand CV section
    }
    if (activeView === "all-jds" || activeView === "match-jd") {
      setJdExpanded(true);     // Auto-expand JD section
    }
  }, [activeView]);

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="logo-container">
          <div className="logo-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="url(#gradient)" />
              <path d="M16 8L22 12V20L16 24L10 20V12L16 8Z" stroke="white" strokeWidth="2" fill="none" />
              <defs>
                <linearGradient id="gradient" x1="0" y1="0" x2="32" y2="32">
                  <stop offset="0%" stopColor="#667eea" />
                  <stop offset="100%" stopColor="#764ba2" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <h1 className="logo-text">Recruiter AI</h1>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div
          className={`nav-item ${activeView === 'dashboard' ? 'active' : ''}`}
          onClick={() => onNavigate('dashboard')}
        >
          <svg className="nav-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M3 4C3 3.44772 3.44772 3 4 3H16C16.5523 3 17 3.44772 17 4V6C17 6.55228 16.5523 7 16 7H4C3.44772 7 3 6.55228 3 6V4Z" />
            <path d="M3 10C3 9.44772 3.44772 9 4 9H10C10.5523 9 11 9.44772 11 10V16C11 16.5523 10.5523 17 10 17H4C3.44772 17 3 16.5523 3 16V10Z" />
            <path d="M13 10C13 9.44772 13.4477 9 14 9H16C16.5523 9 17 9.44772 17 10V16C17 16.5523 16.5523 17 16 17H14C13.4477 17 13 16.5523 13 16V10Z" />
          </svg>
          <span>Dashboard</span>
        </div>

        <div className="nav-section">
          <div className="nav-item-parent" onClick={() => setCvExpanded(!cvExpanded)}>
            <div className="nav-item-content">
              <svg className="nav-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <path d="M4 4C4 2.89543 4.89543 2 6 2H14C15.1046 2 16 2.89543 16 4V16C16 17.1046 15.1046 18 14 18H6C4.89543 18 4 17.1046 4 16V4Z" />
                <path d="M7 7H13M7 10H13M7 13H10" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <span>CVs</span>
            </div>
            <svg
              className={`expand-icon ${cvExpanded ? 'expanded' : ''}`}
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </div>

          {cvExpanded && (
            <div className="nav-submenu">
              <div
                className={`nav-subitem ${activeView === 'all-cvs' ? 'active' : ''}`}
                onClick={() => onNavigate('all-cvs')}
              >
                <span>All CVs</span>
              </div>
              <div
                className={`nav-subitem ${activeView === 'match-cv' ? 'active' : ''}`}
                onClick={() => onNavigate('match-cv')}
              >
                <span>Match CV</span>
              </div>
            </div>
          )}
        </div>

        <div className="nav-section">
          <div className="nav-item-parent" onClick={() => setJdExpanded(!jdExpanded)}>
            <div className="nav-item-content">
              <svg className="nav-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <path d="M9 2C8.44772 2 8 2.44772 8 3V4H4C2.89543 4 2 4.89543 2 6V16C2 17.1046 2.89543 18 4 18H16C17.1046 18 18 17.1046 18 16V6C18 4.89543 17.1046 4 16 4H12V3C12 2.44772 11.5523 2 11 2H9Z" />
              </svg>
              <span>Job Descriptions</span>
            </div>
            <svg
              className={`expand-icon ${jdExpanded ? 'expanded' : ''}`}
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </div>

          {jdExpanded && (
            <div className="nav-submenu">
              <div
                className={`nav-subitem ${activeView === 'all-jds' ? 'active' : ''}`}
                onClick={() => onNavigate('all-jds')}
              >
                <span>All Job Descriptions</span>
              </div>
              <div
                className={`nav-subitem ${activeView === 'match-jd' ? 'active' : ''}`}
                onClick={() => onNavigate('match-jd')}
              >
                <span>Match Job Description</span>
              </div>
            </div>
          )}
        </div>

        <div
          className={`nav-item ${activeView === 'all-matches' ? 'active' : ''}`}
          onClick={() => onNavigate('all-matches')}
        >
          <svg className="nav-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M9 12L11 14L15 10M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </svg>
          <span>Match History</span>
        </div>
      </nav>

      <div className="sidebar-footer">
        <div className="user-info">
          <div className="user-avatar">
            <span>AI</span>
          </div>
          <div className="user-details">
            <p className="user-name">Recruiter AI</p>
            <p className="user-status">Online</p>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;