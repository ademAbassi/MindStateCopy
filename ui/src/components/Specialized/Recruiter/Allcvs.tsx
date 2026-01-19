import React, { useState, useEffect } from 'react';
import { getCVs, getCVById ,findOpportunities} from '../../../api/recruiter/cv'
import { CVSummary, CVDetail, CVListResponse } from './types';
import CVCard from './CVCard';
import CVDetailModal from './CVDetailModal';
import './AllCVs.css';
import { uploadMultipleCVs } from '../../../api/recruiter/cv';  // ⬅ NEW
import { CVMatchResponse } from './types';  // ⬅ NEW
interface AllCVsProps {
  onMatch: (result: CVMatchResponse) => void;  // ⬅ NEW
}

const AllCVs: React.FC<AllCVsProps> = ({ onMatch }) => {
  const [matchingCvId, setMatchingCvId] = useState<number | null>(null);
  const [cvs, setCvs] = useState<CVSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCV, setSelectedCV] = useState<CVDetail | null>(null);
  const [showModal, setShowModal] = useState(false);
  
  const [filters, setFilters] = useState({
    seniorite: '',
    category_global: '',
    category_specific: '',
  });

  useEffect(() => {
    loadCVs();
  }, []);

  const loadCVs = async () => {
    try {
      setLoading(true);
      const data: CVListResponse = await getCVs();
      setCvs(data.cvs);
      setTotal(data.total);
    } catch (error) {
      console.error('Error loading CVs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewCV = async (cvId: number) => {
    try {
      const cvDetail: CVDetail = await getCVById(cvId);
      setSelectedCV(cvDetail);
      setShowModal(true);
    } catch (error) {
      console.error('Error loading CV details:', error);
    }
  };

  const handleUploadCVs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
        setLoading(true);

        await uploadMultipleCVs(Array.from(files));

        // Reload all CVs after upload
        await loadCVs();

    } catch (error) {
        console.error("Upload failed:", error);
        alert("Failed to upload some CVs.");
    } finally {
        setLoading(false);
        e.target.value = ""; // reset input
    }
};


  const handleMatch = async (cvId: number) => {
  console.log("CALLING MATCH API FOR:", cvId);

  try {
    setMatchingCvId(cvId);            // ⬅️ start loading pour ce CV
    const results = await findOpportunities(cvId);
    console.log("MATCH RESULT:", results);
    onMatch(results);
  } catch (error) {
    console.error("MATCH ERROR:", error);
  } finally {
    setMatchingCvId(null);            // ⬅️ stop loading
  }
};

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedCV(null);
  };

  const filteredCVs = cvs.filter((cv) => {
    const matchesSearch =
      searchTerm === '' ||
      cv.filename?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      cv.category_specific?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      cv.category_global?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesSeniorite =
      filters.seniorite === '' || cv.seniorite === filters.seniorite;
    
    const matchesCategoryGlobal =
      filters.category_global === '' || cv.category_global === filters.category_global;
    
    const matchesCategorySpecific =
      filters.category_specific === '' || cv.category_specific === filters.category_specific;

    return matchesSearch && matchesSeniorite && matchesCategoryGlobal && matchesCategorySpecific;
  });

  const uniqueSeniorite = Array.from(new Set(cvs.map((cv) => cv.seniorite).filter(Boolean)));
  const uniqueCategoryGlobal = Array.from(new Set(cvs.map((cv) => cv.category_global).filter(Boolean)));
  const uniqueCategorySpecific = Array.from(new Set(cvs.map((cv) => cv.category_specific).filter(Boolean)));

  return (
    <div className="all-cvs-container">
      <div className="page-header">
        <div className="header-content">
          <h1 className="page-title">All CVs</h1>
          <p className="page-subtitle">Manage and review all candidate CVs</p>
        </div>
        <div className="header-actions">
  <label className="browse-btn">
    <input
      type="file"
      accept="application/pdf"
      multiple
      onChange={handleUploadCVs}
      style={{ display: "none" }}
    />
    Upload CVs
  </label>
</div>

        <div className="header-stats">
          <div className="stat-card">
            <div className="stat-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M9 12H15M9 16H15M17 21H7C5.89543 21 5 20.1046 5 19V5C5 3.89543 5.89543 3 7 3H12.5858C12.851 3 13.1054 3.10536 13.2929 3.29289L18.7071 8.70711C18.8946 8.89464 19 9.149 19 9.41421V19C19 20.1046 18.1046 21 17 21Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div className="stat-info">
              <p className="stat-label">Total CVs</p>
              <p className="stat-value">{total}</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M3 4C3 3.44772 3.44772 3 4 3H20C20.5523 3 21 3.44772 21 4V8C21 8.55228 20.5523 9 20 9H4C3.44772 9 3 8.55228 3 8V4Z" stroke="currentColor" strokeWidth="2" />
                <path d="M3 14C3 13.4477 3.44772 13 4 13H20C20.5523 13 21 13.4477 21 14V20C21 20.5523 20.5523 21 20 21H4C3.44772 21 3 20.5523 3 20V14Z" stroke="currentColor" strokeWidth="2" />
              </svg>
            </div>
            <div className="stat-info">
              <p className="stat-label">Filtered</p>
              <p className="stat-value">{filteredCVs.length}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="filters-container">
        <div className="search-bar">
          <svg className="search-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" clipRule="evenodd" d="M8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4ZM2 8C2 4.68629 4.68629 2 8 2C11.3137 2 14 4.68629 14 8C14 9.29583 13.5892 10.4957 12.8907 11.4765L17.7071 16.2929C18.0976 16.6834 18.0976 17.3166 17.7071 17.7071C17.3166 18.0976 16.6834 18.0976 16.2929 17.7071L11.4765 12.8907C10.4957 13.5892 9.29583 14 8 14C4.68629 14 2 11.3137 2 8Z" />
          </svg>
          <input
            type="text"
            placeholder="Search by filename, category, skills..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
        </div>

        <div className="filter-group">
          <select
            value={filters.seniorite}
            onChange={(e) => setFilters({ ...filters, seniorite: e.target.value })}
            className="filter-select"
          >
            <option value="">All Seniority</option>
            {uniqueSeniorite.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.category_global}
            onChange={(e) => setFilters({ ...filters, category_global: e.target.value })}
            className="filter-select"
          >
            <option value="">All Global Categories</option>
            {uniqueCategoryGlobal.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filters.category_specific}
            onChange={(e) => setFilters({ ...filters, category_specific: e.target.value })}
            className="filter-select"
          >
            <option value="">All Specific Categories</option>
            {uniqueCategorySpecific.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {(filters.seniorite || filters.category_global || filters.category_specific || searchTerm) && (
            <button
              className="clear-filters-btn"
              onClick={() => {
                setFilters({ seniorite: '', category_global: '', category_specific: '' });
                setSearchTerm('');
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="loading-container">
          <div className="loader"></div>
          <p>Loading CVs...</p>
        </div>
      ) : filteredCVs.length === 0 ? (
        <div className="empty-state">
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
            <path d="M24 22H40C41.1046 22 42 22.8954 42 24V40C42 41.1046 41.1046 42 40 42H24C22.8954 42 22 41.1046 22 40V24C22 22.8954 22.8954 22 24 22Z" stroke="#cbd5e0" strokeWidth="2" />
            <path d="M28 28H36M28 32H36M28 36H32" stroke="#cbd5e0" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <h3>No CVs Found</h3>
          <p>Try adjusting your search or filters</p>
        </div>
      ) : (
          <div className="cvs-grid">
  {filteredCVs.map((cv) => (
    <CVCard
      key={cv.id}
      cv={cv}
      onView={handleViewCV}
      onMatch={handleMatch}
      onDelete={loadCVs}
      isMatching={matchingCvId === cv.id}   // ⬅️ AJOUT
    />
  ))}
</div>
      )}

      {showModal && selectedCV && (
        <CVDetailModal cv={selectedCV} onClose={handleCloseModal} onDelete={loadCVs}/>
      )}
    </div>
  );
};

export default AllCVs;
