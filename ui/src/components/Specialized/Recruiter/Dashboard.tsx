import React from 'react';
import './Dashboard.css';

const Dashboard: React.FC = () => {
  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1 className="dashboard-title">Welcome to Recruiter AI</h1>
        <p className="dashboard-subtitle">Your intelligent recruitment assistant powered by AI</p>
      </div>

      <div className="hero-card">
        <div className="hero-icon">
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <rect width="64" height="64" rx="16" fill="url(#heroGradient)" />
            <path
              d="M32 16L42 24V40L32 48L22 40V24L32 16Z"
              stroke="white"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="32" r="6" stroke="white" strokeWidth="3" />
            <defs>
              <linearGradient id="heroGradient" x1="0" y1="0" x2="64" y2="64">
                <stop offset="0%" stopColor="#667eea" />
                <stop offset="100%" stopColor="#764ba2" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div className="hero-content">
          <h2 className="hero-title">AI-Powered Recruitment Intelligence</h2>
          <p className="hero-description">
            Recruiter AI combines advanced machine learning algorithms with intelligent matching to streamline your hiring process. 
            Our platform analyzes CVs and job descriptions to provide precise candidate-role matching, saving you time and improving hiring quality.
          </p>
        </div>
      </div>

      <div className="features-grid">
        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M12 16H20M12 21.3333H20M22.6667 28H9.33333C7.49238 28 6 26.5076 6 24.6667V7.33333C6 5.49238 7.49238 4 9.33333 4H16.7808C17.1204 4 17.4462 4.13477 17.6837 4.37228L25.903 12.5916C26.1405 12.8291 26.2753 13.1549 26.2753 13.4945V24.6667C26.2753 26.5076 24.7829 28 22.9419 28H22.6667Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h3 className="feature-title">CV Management</h3>
          <p className="feature-description">
            Store, organize, and analyze candidate CVs with automatic categorization and skill extraction
          </p>
        </div>

        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M12 4C10.8954 4 10 4.89543 10 6V8H6C4.89543 8 4 8.89543 4 10V26C4 27.1046 4.89543 28 6 28H26C27.1046 28 28 27.1046 28 26V10C28 8.89543 27.1046 8 26 8H22V6C22 4.89543 21.1046 4 20 4H12Z"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          </div>
          <h3 className="feature-title">Job Descriptions</h3>
          <p className="feature-description">
            Manage job openings with intelligent parsing and requirement analysis
          </p>
        </div>

        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M12 16L16 20L24 12M28 16C28 22.6274 22.6274 28 16 28C9.37258 28 4 22.6274 4 16C4 9.37258 9.37258 4 16 4C22.6274 4 28 9.37258 28 16Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h3 className="feature-title">AI Matching</h3>
          <p className="feature-description">
            Smart algorithm matches candidates to jobs based on skills, experience, and requirements
          </p>
        </div>

        <div className="feature-card">
          <div className="feature-icon">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M4 8H28M4 16H28M4 24H28"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h3 className="feature-title">Advanced Filters</h3>
          <p className="feature-description">
            Filter and search through your database with powerful criteria and sorting options
          </p>
        </div>
      </div>

      <div className="stats-section">
        <div className="stat-box">
          <div className="stat-number">AI-Powered</div>
          <div className="stat-label">Analysis Engine</div>
        </div>
        <div className="stat-box">
          <div className="stat-number">Smart</div>
          <div className="stat-label">Matching Algorithm</div>
        </div>
        <div className="stat-box">
          <div className="stat-number">Fast</div>
          <div className="stat-label">Processing Time</div>
        </div>
      </div>

      <div className="getting-started">
        <h2 className="section-title">Getting Started</h2>
        <div className="steps-container">
          <div className="step">
            <div className="step-number">1</div>
            <h3 className="step-title">Upload CVs</h3>
            <p className="step-description">Navigate to "All CVs" to view existing CVs or "Match CV" to upload new ones</p>
          </div>
          <div className="step">
            <div className="step-number">2</div>
            <h3 className="step-title">Add Job Descriptions</h3>
            <p className="step-description">Create job descriptions with detailed requirements and qualifications</p>
          </div>
          <div className="step">
            <div className="step-number">3</div>
            <h3 className="step-title">Get Matches</h3>
            <p className="step-description">Let our AI analyze and match candidates to the best opportunities</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;