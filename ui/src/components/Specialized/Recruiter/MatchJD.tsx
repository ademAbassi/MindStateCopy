import React, { useState } from 'react';
import { uploadJDAndMatch, createJDFromTextAndMatch } from '../../../api/recruiter/jobDescription';
import { JDMatchResponse } from './types';
import ProfileMatchResults from './ProfileMatchResults';
import './MatchJD.css';

const MatchJD: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [jobText, setJobText] = useState<string>('');
  const [topN, setTopN] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [matchResults, setMatchResults] = useState<JDMatchResponse | null>(null);
  const [error, setError] = useState<string>('');
  const [dragActive, setDragActive] = useState(false);
  const [activeTab, setActiveTab] = useState<'file' | 'text'>('file');

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
      
      if (allowedTypes.includes(file.type)) {
        setSelectedFile(file);
        setError('');
      } else {
        setError('Please upload a PDF, DOCX, or TXT file');
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
      
      if (allowedTypes.includes(file.type)) {
        setSelectedFile(file);
        setError('');
      } else {
        setError('Please upload a PDF, DOCX, or TXT file');
      }
    }
  };

  const handleFileMatch = async () => {
    if (!selectedFile) {
      setError('Please select a file first');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const results = await uploadJDAndMatch(selectedFile, topN);
      setMatchResults(results);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to match Job Description. Please try again.');
      console.error('Match error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTextMatch = async () => {
    if (!jobText.trim() || jobText.trim().length < 50) {
      setError('Please enter at least 50 characters of job description text');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const results = await createJDFromTextAndMatch(jobText, topN);
      setMatchResults(results);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to match Job Description. Please try again.');
      console.error('Match error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setJobText('');
    setMatchResults(null);
    setError('');
    setTopN(10);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  if (matchResults) {
    return (
      <div className="match-jd-container">
        <ProfileMatchResults results={matchResults} onReset={handleReset} />
      </div>
    );
  }

  return (
    <div className="match-jd-container">
      <div className="page-header">
        <div className="header-content">
          <h1 className="page-title">Match Job Description</h1>
          <p className="page-subtitle">Upload a job description or paste text to find matching candidates</p>
        </div>
      </div>

      <div className="tab-container">
        <button
          className={`tab-btn ${activeTab === 'file' ? 'active' : ''}`}
          onClick={() => setActiveTab('file')}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M4 4C4 2.89543 4.89543 2 6 2H14C15.1046 2 16 2.89543 16 4V16C16 17.1046 15.1046 18 14 18H6C4.89543 18 4 17.1046 4 16V4Z" />
          </svg>
          <span>Upload File</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'text' ? 'active' : ''}`}
          onClick={() => setActiveTab('text')}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M3 5C3 3.89543 3.89543 3 5 3H15C16.1046 3 17 3.89543 17 5V15C17 16.1046 16.1046 17 15 17H5C3.89543 17 3 16.1046 3 15V5Z" />
            <path d="M6 7H14M6 10H14M6 13H11" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span>Paste Text</span>
        </button>
      </div>

      <div className="match-section">
        {activeTab === 'file' ? (
          <div className="upload-card">
            <div className="upload-header">
              <div className="upload-icon-container">
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <path
                    d="M24 8V28M24 8L16 16M24 8L32 16"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M8 32V38C8 39.1046 8.89543 40 10 40H38C39.1046 40 40 39.1046 40 38V32"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <h2 className="upload-title">Upload Job Description</h2>
              <p className="upload-description">Upload a PDF, DOCX, or TXT file to find matching candidates</p>
            </div>

            <div
              className={`drop-zone ${dragActive ? 'drag-active' : ''} ${selectedFile ? 'has-file' : ''}`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              {selectedFile ? (
                <div className="file-preview">
                  <div className="file-icon">
                    <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                      <path
                        d="M15 20H25M15 26.6667H25M28.3333 35H11.6667C9.82572 35 8.33333 33.5076 8.33333 31.6667V8.33333C8.33333 6.49238 9.82572 5 11.6667 5H20.976C21.4391 5 21.8832 5.18405 22.2115 5.51149L31.2356 14.5356C31.5631 14.8631 31.7471 15.3072 31.7471 15.7703V31.6667C31.7471 33.5076 30.2547 35 28.4138 35H28.3333Z"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <div className="file-info">
                    <p className="file-name">{selectedFile.name}</p>
                    <p className="file-size">{formatFileSize(selectedFile.size)}</p>
                  </div>
                  <button className="remove-file-btn" onClick={() => setSelectedFile(null)}>
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M6 6L14 14M6 14L14 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ) : (
                <>
                  <div className="drop-icon">
                    <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                      <circle cx="32" cy="32" r="32" fill="url(#uploadGradient)" opacity="0.1" />
                      <path
                        d="M32 20V40M32 20L24 28M32 20L40 28"
                        stroke="url(#uploadGradient)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M18 40V46C18 47.1046 18.8954 48 20 48H44C45.1046 48 46 47.1046 46 46V40"
                        stroke="url(#uploadGradient)"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <defs>
                        <linearGradient id="uploadGradient" x1="0" y1="0" x2="64" y2="64">
                          <stop offset="0%" stopColor="#667eea" />
                          <stop offset="100%" stopColor="#764ba2" />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                  <h3 className="drop-title">Drag & drop your job description here</h3>
                  <p className="drop-subtitle">or</p>
                  <label className="browse-btn">
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                      onChange={handleFileChange}
                      style={{ display: 'none' }}
                    />
                    Browse Files
                  </label>
                  <p className="drop-hint">Supported formats: PDF, DOCX, TXT (Max 10MB)</p>
                </>
              )}
            </div>

            {error && (
              <div className="error-message">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18ZM8.70711 7.29289C8.31658 6.90237 7.68342 6.90237 7.29289 7.29289C6.90237 7.68342 6.90237 8.31658 7.29289 8.70711L8.58579 10L7.29289 11.2929C6.90237 11.6834 6.90237 12.3166 7.29289 12.7071C7.68342 13.0976 8.31658 13.0976 8.70711 12.7071L10 11.4142L11.2929 12.7071C11.6834 13.0976 12.3166 13.0976 12.7071 12.7071C13.0976 12.3166 13.0976 11.6834 12.7071 11.2929L11.4142 10L12.7071 8.70711C13.0976 8.31658 13.0976 7.68342 12.7071 7.29289C12.3166 6.90237 11.6834 6.90237 11.2929 7.29289L10 8.58579L8.70711 7.29289Z"
                  />
                </svg>
                <span>{typeof error === 'string' ? error : JSON.stringify(error)}</span>
              </div>
            )}

            <div className="settings-section">
              <label className="settings-label">
                <span>Number of Top Matches</span>
                <div className="input-with-slider">
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={topN}
                    onChange={(e) => setTopN(Number(e.target.value))}
                    className="number-input"
                  />
                  <input
                    type="range"
                    min="1"
                    max="50"
                    value={topN}
                    onChange={(e) => setTopN(Number(e.target.value))}
                    className="slider-input"
                  />
                </div>
              </label>
            </div>

            <button
              className="match-button"
              onClick={handleFileMatch}
              disabled={!selectedFile || loading}
            >
              {loading ? (
                <>
                  <div className="button-spinner"></div>
                  <span>Analyzing Job Description...</span>
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M10 2L12.5 7.5L18 8.5L14 13L15.5 18.5L10 15.5L4.5 18.5L6 13L2 8.5L7.5 7.5L10 2Z" />
                  </svg>
                  <span>Find Matches</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="text-card">
            <div className="text-header">
              <div className="text-icon-container">
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <path
                    d="M8 12C8 9.79086 9.79086 8 12 8H36C38.2091 8 40 9.79086 40 12V36C40 38.2091 38.2091 40 36 40H12C9.79086 40 8 38.2091 8 36V12Z"
                    stroke="currentColor"
                    strokeWidth="3"
                  />
                  <path d="M14 16H34M14 24H34M14 32H26" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </div>
              <h2 className="text-title">Paste Job Description</h2>
              <p className="text-description">Enter or paste the job description text directly</p>
            </div>

            <div className="text-input-container">
              <textarea
                className="text-input"
                placeholder="Paste your job description here... (minimum 50 characters)

Example:
We are looking for a Senior Full Stack Developer with 5+ years of experience in React, Node.js, and PostgreSQL. The ideal candidate should have strong problem-solving skills and experience with cloud platforms like AWS or Azure..."
                value={jobText}
                onChange={(e) => setJobText(e.target.value)}
                rows={15}
              />
              <div className="char-count">
                {jobText.length} / 50 minimum characters
              </div>
            </div>

            {error && (
              <div className="error-message">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18ZM8.70711 7.29289C8.31658 6.90237 7.68342 6.90237 7.29289 7.29289C6.90237 7.68342 6.90237 8.31658 7.29289 8.70711L8.58579 10L7.29289 11.2929C6.90237 11.6834 6.90237 12.3166 7.29289 12.7071C7.68342 13.0976 8.31658 13.0976 8.70711 12.7071L10 11.4142L11.2929 12.7071C11.6834 13.0976 12.3166 13.0976 12.7071 12.7071C13.0976 12.3166 13.0976 11.6834 12.7071 11.2929L11.4142 10L12.7071 8.70711C13.0976 8.31658 13.0976 7.68342 12.7071 7.29289C12.3166 6.90237 11.6834 6.90237 11.2929 7.29289L10 8.58579L8.70711 7.29289Z"
                  />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <div className="settings-section">
              <label className="settings-label">
                <span>Number of Top Matches</span>
                <div className="input-with-slider">
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={topN}
                    onChange={(e) => setTopN(Number(e.target.value))}
                    className="number-input"
                  />
                  <input
                    type="range"
                    min="1"
                    max="50"
                    value={topN}
                    onChange={(e) => setTopN(Number(e.target.value))}
                    className="slider-input"
                  />
                </div>
              </label>
            </div>

            <button
              className="match-button"
              onClick={handleTextMatch}
              disabled={!jobText.trim() || jobText.trim().length < 50 || loading}
            >
              {loading ? (
                <>
                  <div className="button-spinner"></div>
                  <span>Analyzing Job Description...</span>
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M10 2L12.5 7.5L18 8.5L14 13L15.5 18.5L10 15.5L4.5 18.5L6 13L2 8.5L7.5 7.5L10 2Z" />
                  </svg>
                  <span>Find Matches</span>
                </>
              )}
            </button>
          </div>
        )}

        <div className="info-cards">
          <div className="info-card">
            <div className="info-card-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M9 12L11 14L15 10M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="info-card-content">
              <h4>AI-Powered Matching</h4>
              <p>Advanced algorithms match candidates based on skills and requirements</p>
            </div>
          </div>

          <div className="info-card">
            <div className="info-card-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M13 10V3L4 14H11V21L20 10H13Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="info-card-content">
              <h4>Instant Results</h4>
              <p>Get matched candidates in seconds with detailed scores</p>
            </div>
          </div>

          <div className="info-card">
            <div className="info-card-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M9 12L11 14L15 10M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="info-card-content">
              <h4>High Precision</h4>
              <p>Multiple criteria ensure accurate candidate matching</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MatchJD;