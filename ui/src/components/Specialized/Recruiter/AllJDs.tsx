import React, { useState, useEffect } from 'react';
import {
  getJobDescriptions,
  getJobDescriptionById,
  findProfilesForJD,
} from '../../../api/recruiter/jobDescription';
import {
  JobDescriptionSummary,
  JobDescriptionDetail,
  JobDescriptionListResponse,
  JDMatchResponse,
} from './types';
import JDCard from './Jdcard';
import JDDetailModal from './JDDetailModal';
import './AllJDs.css';

interface AllJDsProps {
  onMatch: (result: JDMatchResponse) => void;
}

const AllJDs: React.FC<AllJDsProps> = ({ onMatch }) => {
  const [matchingJdId, setMatchingJdId] = useState<number | null>(null);
  const [jds, setJds] = useState<JobDescriptionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedJD, setSelectedJD] = useState<JobDescriptionDetail | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [filters, setFilters] = useState({
    seniorite_souhaitee: '',
    category_global: '',
    category_specific: '',
  });

  useEffect(() => {
    loadJDs();
  }, []);

  const loadJDs = async () => {
    try {
      setLoading(true);
      const data: JobDescriptionListResponse = await getJobDescriptions();
      setJds(data.job_descriptions);
      setTotal(data.total);
    } catch (error) {
      console.error('Error loading Job Descriptions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewJD = async (jdId: number) => {
    try {
      const jdDetail: JobDescriptionDetail = await getJobDescriptionById(jdId);
      setSelectedJD(jdDetail);
      setShowModal(true);
    } catch (error) {
      console.error('Error loading JD details:', error);
    }
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedJD(null);
  };

  // JD → CV matching using /api/job-descriptions/{jdId}/find-profiles
  const handleMatch = async (jdId: number) => {
  console.log('CALLING FIND PROFILES API FOR JD:', jdId);
  try {
    setMatchingJdId(jdId);                             // ⬅️ start loading
    const results: JDMatchResponse = await findProfilesForJD(jdId);
    console.log('PROFILE MATCH RESULT:', results);
    onMatch(results);
  } catch (error) {
    console.error('PROFILE MATCH ERROR:', error);
  } finally {
    setMatchingJdId(null);                             // ⬅️ stop loading
  }
};
  const filteredJDs = jds.filter((jd) => {
    const matchesSearch =
      searchTerm === '' ||
      jd.filename?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      jd.category_specific?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      jd.category_global?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      jd.stack_principal?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesSeniorite =
      filters.seniorite_souhaitee === '' || jd.seniorite_souhaitee === filters.seniorite_souhaitee;

    const matchesCategoryGlobal =
      filters.category_global === '' || jd.category_global === filters.category_global;

    const matchesCategorySpecific =
      filters.category_specific === '' || jd.category_specific === filters.category_specific;

    return matchesSearch && matchesSeniorite && matchesCategoryGlobal && matchesCategorySpecific;
  });

  const uniqueSeniorite = Array.from(
    new Set(jds.map((jd) => jd.seniorite_souhaitee).filter(Boolean))
  );
  const uniqueCategoryGlobal = Array.from(
    new Set(jds.map((jd) => jd.category_global).filter(Boolean))
  );
  const uniqueCategorySpecific = Array.from(
    new Set(jds.map((jd) => jd.category_specific).filter(Boolean))
  );

  return (
    <div className="all-jds-container">
      <div className="page-header">
        <div className="header-content">
          <h1 className="page-title">All Job Descriptions</h1>
          <p className="page-subtitle">Manage and review all job opportunities</p>
        </div>
        <div className="header-stats">
          <div className="stat-card">
            <div className="stat-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M12 4C10.8954 4 10 4.89543 10 6V8H6C4.89543 8 4 8.89543 4 10V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V10C20 8.89543 19.1046 8 18 8H14V6C14 4.89543 13.1046 4 12 4Z" stroke="currentColor" strokeWidth="2" />
              </svg>
            </div>
            <div className="stat-info">
              <p className="stat-label">Total JDs</p>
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
              <p className="stat-value">{filteredJDs.length}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="filters-container">
        <div className="search-bar">
          <svg className="search-icon" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4ZM2 8C2 4.68629 4.68629 2 8 2C11.3137 2 14 4.68629 14 8C14 9.29583 13.5892 10.4957 12.8907 11.4765L17.7071 16.2929C18.0976 16.6834 18.0976 17.3166 17.7071 17.7071C17.3166 18.0976 16.6834 18.0976 16.2929 17.7071L11.4765 12.8907C10.4957 13.5892 9.29583 14 8 14C4.68629 14 2 11.3137 2 8Z"
            />
          </svg>
          <input
            type="text"
            placeholder="Search by filename, position, category, stack..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
        </div>

        <div className="filter-group">
          <select
            value={filters.seniorite_souhaitee}
            onChange={(e) => setFilters({ ...filters, seniorite_souhaitee: e.target.value })}
            className="filter-select"
          >
            <option value="">All Seniority Levels</option>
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

          {(filters.seniorite_souhaitee || filters.category_global || filters.category_specific || searchTerm) && (
            <button
              className="clear-filters-btn"
              onClick={() => {
                setFilters({ seniorite_souhaitee: '', category_global: '', category_specific: '' });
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
          <p>Loading Job Descriptions...</p>
        </div>
      ) : filteredJDs.length === 0 ? (
        <div className="empty-state">
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="32" fill="#f0f4f8" />
            <path d="M24 16C22.8954 16 22 16.8954 22 18V20H18C16.8954 20 16 20.8954 16 22V46C16 47.1046 16.8954 48 18 48H46C47.1046 48 48 47.1046 48 46V22C48 20.8954 47.1046 20 46 20H42V18C42 16.8954 41.1046 16 40 16H24Z" stroke="#cbd5e0" strokeWidth="2" />
          </svg>
          <h3>No Job Descriptions Found</h3>
          <p>Try adjusting your search or filters</p>
        </div>
      ) : (
        <div className="jds-grid">
  {filteredJDs.map((jd) => (
    <JDCard
      key={jd.id}
      jd={jd}
      onView={handleViewJD}
      onDelete={loadJDs}
      onMatch={handleMatch}
      isMatching={matchingJdId === jd.id}   // ⬅️ AJOUT
    />
  ))}
</div>
      )}

      {showModal && selectedJD && (
        <JDDetailModal jd={selectedJD} onClose={handleCloseModal} onDelete={loadJDs} />
      )}
    </div>
  );
};

export default AllJDs;
