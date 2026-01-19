import React, { useState , useEffect } from 'react';
import { uploadAndMatch } from '../../../api/recruiter/cv';
import { CVMatchResponse } from './types';
import MatchResults from './Matchresults';
import './MatchCV.css';

interface MatchCVProps {
  result: CVMatchResponse | null;
  onReset: () => void;
}

const MatchCV: React.FC<MatchCVProps> = ({ result, onReset }) => {

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [topN, setTopN] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [matchResults, setMatchResults] = useState<CVMatchResponse | null>(null);
  const [error, setError] = useState<string>('');
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

   useEffect(() => {
    if (result) {
      setMatchResults(result);
    }
  }, [result]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === 'application/pdf') {
        setSelectedFile(file);
        setError('');
      } else {
        setError('Please upload a PDF file');
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.type === 'application/pdf') {
        setSelectedFile(file);
        setError('');
      } else {
        setError('Please upload a PDF file');
      }
    }
  };

  const handleMatch = async () => {
    if (!selectedFile) {
      setError('Please select a CV file first');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const results = await uploadAndMatch(selectedFile, topN);
      setMatchResults(results);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to match CV. Please try again.');
      console.error('Match error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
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
      <div className="match-cv-container">
        <MatchResults results={matchResults} onReset={() => {
          setMatchResults(null);
          onReset();
        }}/>
      </div>
    );
  }

  return (
    <div className="match-cv-container">
      <div className="page-header">
        <div className="header-content">
          <h1 className="page-title">Match CV</h1>
          <p className="page-subtitle">Upload a CV and find the best matching job opportunities</p>
        </div>
      </div>

      <div className="upload-section">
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
            <h2 className="upload-title">Upload CV</h2>
            <p className="upload-description">Upload a PDF file to find matching opportunities</p>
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
                <h3 className="drop-title">Drag & drop your CV here</h3>
                <p className="drop-subtitle">or</p>
                <label className="browse-btn">
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                  />
                  Browse Files
                </label>
                <p className="drop-hint">Supported format: PDF (Max 10MB)</p>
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
            onClick={handleMatch}
            disabled={!selectedFile || loading}
          >
            {loading ? (
              <>
                <div className="button-spinner"></div>
                <span>Analyzing CV...</span>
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
              <h4>AI-Powered Analysis</h4>
              <p>Advanced algorithms analyze skills, experience, and qualifications</p>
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
              <p>Get matched with relevant opportunities in seconds</p>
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
              <h4>High Accuracy</h4>
              <p>Precise matching based on multiple criteria and scoring</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MatchCV;