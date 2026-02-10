import React, { useEffect, useMemo, useRef, useState } from 'react';
import './AllJDs.css';

import {
  getJobDescriptions,
  getJobDescriptionById,
  findProfilesForJD,
  bulkDeleteJobDescriptions,
  deleteJobDescription,
  uploadJobDescription,
} from '../../../api/recruiter/jobDescription';

import {
  JobDescriptionSummary,
  JobDescriptionDetail,
  JobDescriptionListResponse,
  JDMatchResponse,
} from './types';

import JDDetailModal from './JDDetailModal';

type PageItem = number | 'ellipsis';

const range = (start: number, end: number) => {
  const len = end - start + 1;
  return Array.from({ length: len }, (_, i) => start + i);
};

const getPageItems = (
    current: number,
    total: number,
    siblingCount = 1,
    boundaryCount = 1
): PageItem[] => {
  if (total <= 0) return [];

  const totalPageNumbers = boundaryCount * 2 + siblingCount * 2 + 3;

  if (total <= totalPageNumbers) return range(1, total);

  const startPages = range(1, boundaryCount);
  const endPages = range(total - boundaryCount + 1, total);

  const leftSiblingIndex = Math.max(current - siblingCount, boundaryCount + 2);
  const rightSiblingIndex = Math.min(current + siblingCount, total - boundaryCount - 1);

  const shouldShowLeftEllipsis = leftSiblingIndex > boundaryCount + 2;
  const shouldShowRightEllipsis = rightSiblingIndex < total - boundaryCount - 1;

  const items: PageItem[] = [];

  items.push(...startPages);

  if (shouldShowLeftEllipsis) items.push('ellipsis');
  else items.push(boundaryCount + 1);

  items.push(...range(leftSiblingIndex, rightSiblingIndex));

  if (shouldShowRightEllipsis) items.push('ellipsis');
  else items.push(total - boundaryCount);

  items.push(...endPages);

  return items.filter((v, i, arr) => i === 0 || v !== arr[i - 1]);
};

interface JDRow {
  id: number;
  nomFichier: string;
  position: string;
  domaine: string;
  stackPrincipal: string;
  senioriteRequise: string;
  ajouteLe: string;
}

interface ActiveFilters {
  seniorite: string | null;
  domaine: string | null;
  position: string | null;
}

interface FilterDropdownState {
  seniorite: boolean;
  domaine: boolean;
  position: boolean;
}

interface AllJDsProps {
  onMatch: (result: JDMatchResponse) => void;
  onNavigate?: () => void;
}

const defaultSenioriteLabel = 'Toute séniorité';
const defaultDomaineLabel = 'Tous les domaines';
const defaultPositionLabel = 'Toutes les positions';

const AllJDs: React.FC<AllJDsProps> = ({ onMatch, onNavigate }) => {
  const [activeTab, setActiveTab] = useState<'cv' | 'offres' | 'historique'>('offres');

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<JDRow[]>([]);
  const [matchingJdId, setMatchingJdId] = useState<number | null>(null);

  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [singleDeleteId, setSingleDeleteId] = useState<number | null>(null);
  const [isSingleDeleting, setIsSingleDeleting] = useState(false);

  const [isUploading, setIsUploading] = useState(false);

  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    visible: boolean;
  }>({
    open: false,
    message: '',
    visible: false,
  });

  const showToast = (message: string) => {
    setToast({ open: true, visible: true, message });
  };

  const hideToast = () => {
    setToast((prev) => ({ ...prev, open: false }));
    window.setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 180);
  };

  const [enabledFilters, setEnabledFilters] = useState({
    seniorite: false,
    domaine: false,
    position: false,
  });

  const [activeFilters, setActiveFilters] = useState<ActiveFilters>({
    seniorite: null,
    domaine: null,
    position: null,
  });

  const [filterDropdownState, setFilterDropdownState] = useState<FilterDropdownState>({
    seniorite: false,
    domaine: false,
    position: false,
  });

  const [activeRowMenu, setActiveRowMenu] = useState<number | null>(null);

  const [selectedJD, setSelectedJD] = useState<JobDescriptionDetail | null>(null);
  const [showJDModal, setShowJDModal] = useState(false);

  const filterRef = useRef<HTMLDivElement>(null);
  const senioriteChipRef = useRef<HTMLDivElement>(null);
  const domaineChipRef = useRef<HTMLDivElement>(null);
  const positionChipRef = useRef<HTMLDivElement>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);

  const openOfferPicker = (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (loading || isUploading) return;
    uploadInputRef.current?.click();
  };

  const formatAjouteLe = (dt: any) => {
    if (!dt) return '-';
    try {
      return new Date(dt).toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });
    } catch {
      return '-';
    }
  };

  const mapJDToRow = (jd: JobDescriptionSummary): JDRow => {
    const filename =
        (jd as any).filename ??
        (jd as any).fileName ??
        (jd as any).nom_fichier ??
        `JD_${(jd as any).id}.txt`;

    const position = (jd as any).category_specific ?? (jd as any).position ?? '-';
    const domaine = (jd as any).category_global ?? (jd as any).domaine ?? '-';
    const stackPrincipal = (jd as any).stack_principal ?? (jd as any).stack ?? '-';
    const senioriteRequise = (jd as any).seniorite_souhaitee ?? (jd as any).seniorite ?? '-';

    const createdAt =
        (jd as any).created_at ?? (jd as any).createdAt ?? (jd as any).ajoute_le ?? null;

    return {
      id: (jd as any).id,
      nomFichier: String(filename),
      position: String(position),
      domaine: String(domaine),
      stackPrincipal: String(stackPrincipal),
      senioriteRequise: String(senioriteRequise),
      ajouteLe: formatAjouteLe(createdAt),
    };
  };

  const loadJDs = async () => {
    try {
      setLoading(true);
      const data: JobDescriptionListResponse = await getJobDescriptions();
      const mapped = (data.job_descriptions || []).map(mapJDToRow);
      setRows(mapped);
    } catch (e) {
      console.error('Error loading Job Descriptions:', e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJDs();
  }, []);

  const handleViewJD = async (jdId: number) => {
    try {
      const jdDetail: JobDescriptionDetail = await getJobDescriptionById(jdId);
      setSelectedJD(jdDetail);
      setShowJDModal(true);
    } catch (e) {
      console.error('Error loading JD details:', e);
    }
  };

  const handleMatch = async (jdId: number) => {
    try {
      setMatchingJdId(jdId);
      showToast("Analyse de l'offre en cours...");
      const results: JDMatchResponse = await findProfilesForJD(jdId);
      onMatch(results);
    } catch (e) {
      console.error('PROFILE MATCH ERROR:', e);
      showToast("Une erreur s'est produite. Réessayez.");
      window.setTimeout(() => hideToast(), 3000);
    } finally {
      setMatchingJdId(null);
      hideToast();
    }
  };

  const handleDeleteJDLocal = (jdId: number) => {
    setSingleDeleteId(jdId);
  };

  const handleConfirmSingleDelete = async () => {
    if (singleDeleteId === null) return;
    try {
      setIsSingleDeleting(true);
      await deleteJobDescription(singleDeleteId);
      setRows((prev) => prev.filter((r) => r.id !== singleDeleteId));
      setSelectedRows((prev) => prev.filter((id) => id !== singleDeleteId));
      setSingleDeleteId(null);
    } catch (error) {
      console.error('DELETE JD ERROR:', error);
      alert('Échec de suppression de l\'offre.');
    } finally {
      setIsSingleDeleting(false);
    }
  };

  const handleCancelSingleDelete = () => {
    if (isSingleDeleting) return;
    setSingleDeleteId(null);
  };

  const senioriteOptions = useMemo(() => {
    const uniques = Array.from(new Set(rows.map((r) => r.senioriteRequise).filter(Boolean)));
    return [defaultSenioriteLabel, ...uniques];
  }, [rows]);

  const domaineOptions = useMemo(() => {
    const uniques = Array.from(new Set(rows.map((r) => r.domaine).filter(Boolean)));
    return [defaultDomaineLabel, ...uniques];
  }, [rows]);

  const positionOptions = useMemo(() => {
    const uniques = Array.from(new Set(rows.map((r) => r.position).filter(Boolean)));
    return [defaultPositionLabel, ...uniques];
  }, [rows]);

  const filteredData = useMemo(() => {
    return rows.filter((item) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matches =
            item.nomFichier.toLowerCase().includes(q) ||
            item.position.toLowerCase().includes(q) ||
            item.domaine.toLowerCase().includes(q) ||
            item.stackPrincipal.toLowerCase().includes(q) ||
            item.senioriteRequise.toLowerCase().includes(q) ||
            String(item.id).includes(q);
        if (!matches) return false;
      }

      if (activeFilters.seniorite && activeFilters.seniorite !== defaultSenioriteLabel) {
        if (item.senioriteRequise !== activeFilters.seniorite) return false;
      }

      if (activeFilters.domaine && activeFilters.domaine !== defaultDomaineLabel) {
        if (item.domaine !== activeFilters.domaine) return false;
      }

      if (activeFilters.position && activeFilters.position !== defaultPositionLabel) {
        if (item.position !== activeFilters.position) return false;
      }

      return true;
    });
  }, [rows, searchQuery, activeFilters]);

  const hasData = filteredData.length > 0;
  const totalItems = filteredData.length;

  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const startIndex = (safeCurrentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems);

  const paginatedData = useMemo(() => {
    return filteredData.slice(startIndex, endIndex);
  }, [filteredData, startIndex, endIndex]);

  const pageItems = useMemo(() => {
    return getPageItems(safeCurrentPage, totalPages, 1, 1);
  }, [safeCurrentPage, totalPages]);

  useEffect(() => {
    setSelectedRows([]);
    setCurrentPage(1);
  }, [activeFilters, searchQuery, rowsPerPage]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      if (filterRef.current && !filterRef.current.contains(target)) {
        setShowFilterDropdown(false);
      }
      if (senioriteChipRef.current && !senioriteChipRef.current.contains(target)) {
        setFilterDropdownState((prev) => ({ ...prev, seniorite: false }));
      }
      if (domaineChipRef.current && !domaineChipRef.current.contains(target)) {
        setFilterDropdownState((prev) => ({ ...prev, domaine: false }));
      }
      if (positionChipRef.current && !positionChipRef.current.contains(target)) {
        setFilterDropdownState((prev) => ({ ...prev, position: false }));
      }

      const clickedElement = event.target as HTMLElement;
      if (!clickedElement.closest('.row-actions-container')) {
        setActiveRowMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) setSelectedRows(filteredData.map((i) => i.id));
    else setSelectedRows([]);
  };

  const handleSelectRow = (id: number) => {
    setSelectedRows((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const isAllSelected = selectedRows.length === filteredData.length && filteredData.length > 0;
  const hasSelection = selectedRows.length > 0;

  const handleSelectAllClick = () => setSelectedRows(filteredData.map((i) => i.id));
  const handleClearSelection = () => setSelectedRows([]);

  const handleDeleteClick = () => setShowDeleteModal(true);

  const handleCancelDelete = () => {
    if (isBulkDeleting) return;
    setShowDeleteModal(false);
  };

  const handleConfirmDelete = async () => {
    if (selectedRows.length === 0) {
      setShowDeleteModal(false);
      return;
    }

    try {
      setIsBulkDeleting(true);
      await bulkDeleteJobDescriptions(selectedRows);
      setRows((prev) => prev.filter((r) => !selectedRows.includes(r.id)));
      setSelectedRows([]);
      setShowDeleteModal(false);
    } catch (error) {
      console.error('BULK DELETE ERROR:', error);
      alert('Échec de suppression des offres sélectionnées.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleFilterToggle = () => setShowFilterDropdown((prev) => !prev);

  const handleEnableFilter = (filterName: keyof typeof enabledFilters) => {
    setEnabledFilters((prev) => ({ ...prev, [filterName]: !prev[filterName] }));

    if (!enabledFilters[filterName]) {
      if (filterName === 'seniorite')
        setActiveFilters((prev) => ({ ...prev, seniorite: defaultSenioriteLabel }));
      if (filterName === 'domaine')
        setActiveFilters((prev) => ({ ...prev, domaine: defaultDomaineLabel }));
      if (filterName === 'position')
        setActiveFilters((prev) => ({ ...prev, position: defaultPositionLabel }));
    }
  };

  const handleFilterChipClick = (filterName: keyof FilterDropdownState) => {
    setFilterDropdownState((prev) => ({
      seniorite: false,
      domaine: false,
      position: false,
      [filterName]: !prev[filterName],
    }));
  };

  const handleFilterValueSelect = (filterName: keyof ActiveFilters, value: string) => {
    setActiveFilters((prev) => ({ ...prev, [filterName]: value }));
    setFilterDropdownState((prev) => ({ ...prev, [filterName]: false }));
  };

  const handleRemoveFilter = (filterName: keyof typeof enabledFilters) => {
    setEnabledFilters((prev) => ({ ...prev, [filterName]: false }));
    setActiveFilters((prev) => ({ ...prev, [filterName]: null }));
  };

  const getFilterDisplayValue = (filterName: keyof ActiveFilters) => activeFilters[filterName] || '';
  const isDefaultFilter = (filterName: keyof ActiveFilters) => {
    const v = activeFilters[filterName];
    return v === defaultSenioriteLabel || v === defaultDomaineLabel || v === defaultPositionLabel;
  };

  const getActiveFilterCount = () => {
    let count = 0;
    if (activeFilters.seniorite && activeFilters.seniorite !== defaultSenioriteLabel) count++;
    if (activeFilters.domaine && activeFilters.domaine !== defaultDomaineLabel) count++;
    if (activeFilters.position && activeFilters.position !== defaultPositionLabel) count++;
    return count;
  };

  const activeFilterCount = getActiveFilterCount();

  const handleRowMenuToggle = (e: React.MouseEvent, rowId: number) => {
    e.stopPropagation();
    setActiveRowMenu((prev) => (prev === rowId ? null : rowId));
  };

  const handleRowAction = (action: string, rowId: number) => {
    if (action === 'match') handleMatch(rowId);
    else if (action === 'view-details') handleViewJD(rowId);
    else if (action === 'delete') handleDeleteJDLocal(rowId);
    setActiveRowMenu(null);
  };

  const handleTopMatch = () => {
    if (selectedRows.length > 0) {
      handleMatch(selectedRows[0]);
    } else {
      if (onNavigate) onNavigate();
    }
  };

  const handleUploadOffers = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);

    try {
      setIsUploading(true);
      await Promise.all(fileList.map((file) => uploadJobDescription(file, true)));
      await loadJDs();
    } catch (err) {
      console.error('UPLOAD OFFERS ERROR:', err);
      alert("Échec de l'ajout de l'offre.");
    } finally {
      e.target.value = '';
      setIsUploading(false);
    }
  };

  return (
      <div className="all-cvs-test">
        <input
            ref={uploadInputRef}
            type="file"
            multiple
            accept=".txt,.pdf,.doc,.docx"
            onChange={handleUploadOffers}
            style={{ display: 'none' }}
        />

        {toast.visible && (
            <div className={`custom-toast ${toast.open ? 'toast-enter' : 'toast-exit'}`} role="status" aria-live="polite">
              <div className="custom-toast-spinner" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M12 2v3" />
                    <path d="M12 19v3" />
                    <path d="M4.22 4.22l2.12 2.12" />
                    <path d="M17.66 17.66l2.12 2.12" />
                    <path d="M2 12h3" />
                    <path d="M19 12h3" />
                    <path d="M4.22 19.78l2.12-2.12" />
                    <path d="M17.66 6.34l2.12-2.12" />
                  </g>
                </svg>
              </div>
              <span className="custom-toast-text">{toast.message}</span>
              <button
                  type="button"
                  className="custom-toast-close"
                  onClick={hideToast}
                  aria-label="Fermer"
              >
                ×
              </button>
            </div>
        )}

        {showDeleteModal && (
            <div
                className="modal-overlay"
                role="dialog"
                aria-modal="true"
                aria-labelledby="bulk-delete-title"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) handleCancelDelete();
                }}
            >
              <div className="modal-card modal-card--bulk" onMouseDown={(e) => e.stopPropagation()}>
                <div className="modal-icon" aria-hidden="true">
                  <div className="warning-badge">!</div>
                </div>
                <div id="bulk-delete-title" className="modal-title">
                  Supprimer les offres sélectionnées ?
                </div>
                <div className="modal-description">
                  Cette action est irréversible et effacera définitivement toutes les analyses et correspondances associées à
                  ces offres.
                </div>
                <div className="modal-actions">
                  <button className="modal-btn modal-btn-cancel" onClick={handleCancelDelete} disabled={isBulkDeleting}>
                    Annuler
                  </button>
                  <button className="modal-btn modal-btn-confirm" onClick={handleConfirmDelete} disabled={isBulkDeleting}>
                    {isBulkDeleting ? 'Suppression...' : 'Oui, Supprimer'}
                  </button>
                </div>
              </div>
            </div>
        )}

        {singleDeleteId !== null && (
            <div
                className="modal-overlay"
                role="dialog"
                aria-modal="true"
                aria-labelledby="single-delete-title"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) handleCancelSingleDelete();
                }}
            >
              <div className="modal-card modal-card--bulk" onMouseDown={(e) => e.stopPropagation()}>
                <div className="modal-icon" aria-hidden="true">
                  <div className="warning-badge">!</div>
                </div>
                <div id="single-delete-title" className="modal-title">
                  Supprimer cette offre ?
                </div>
                <div className="modal-description">
                  Cette action est irréversible et effacera définitivement toutes les analyses et correspondances
                  associées à cette offre.
                </div>
                <div className="modal-actions">
                  <button className="modal-btn modal-btn-cancel" onClick={handleCancelSingleDelete} disabled={isSingleDeleting}>
                    Annuler
                  </button>
                  <button className="modal-btn modal-btn-confirm" onClick={handleConfirmSingleDelete} disabled={isSingleDeleting}>
                    {isSingleDeleting ? 'Suppression...' : 'Oui, Supprimer'}
                  </button>
                </div>
              </div>
            </div>
        )}

        {showJDModal && selectedJD && (
            <JDDetailModal jd={selectedJD} onClose={() => setShowJDModal(false)} onDelete={loadJDs} />
        )}

        {/* Header */}
        <div className="header-section">
          <div className="title-row">
            <h1 className="page-title">
              Toutes les offres
              <span className="info-icon">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="7" stroke="#9CA3AF" strokeWidth="1.5" />
                  <path d="M8 7V11" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="8" cy="5" r="0.75" fill="#9CA3AF" />
                </svg>
              </span>
              {isUploading && <span className="results-count">(ajout en cours...)</span>}
            </h1>

            <button className="btn-primary" onClick={handleTopMatch} disabled={loading || isUploading || matchingJdId !== null}>
              Matcher offre
            </button>
          </div>

          <div className="search-filter-row">
            <div className="search-boxx">
              <svg className="search-icon" width="14" height="14" viewBox="0 0 16 16" fill="none">
                <circle cx="7" cy="7" r="5" stroke="#9CA3AF" strokeWidth="1.5" />
                <path d="M11 11L14 14" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                  type="text"
                  placeholder="Rechercher par nom fichier, domaine, ID..."
                  className="search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                  <button className="search-clear" onClick={() => setSearchQuery('')}>
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
              )}
            </div>

            <div className="filter-container" ref={filterRef}>
              <button className="btn-filter" onClick={handleFilterToggle}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M2 4H14" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M4 8H12" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M6 12H10" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                Filtres
                {activeFilterCount > 0 && <span className="filter-counter">{activeFilterCount}</span>}
              </button>

              {showFilterDropdown && (
                  <div className="filter-dropdown">
                    <label className={`filter-option ${enabledFilters.seniorite ? 'selected' : ''}`}>
                      <input
                          type="checkbox"
                          checked={enabledFilters.seniorite}
                          onChange={() => handleEnableFilter('seniorite')}
                          className="filter-checkbox"
                      />
                      <span>Séniorité</span>
                    </label>
                    <label className={`filter-option ${enabledFilters.domaine ? 'selected' : ''}`}>
                      <input
                          type="checkbox"
                          checked={enabledFilters.domaine}
                          onChange={() => handleEnableFilter('domaine')}
                          className="filter-checkbox"
                      />
                      <span>Domaine</span>
                    </label>
                    <label className={`filter-option ${enabledFilters.position ? 'selected' : ''}`}>
                      <input
                          type="checkbox"
                          checked={enabledFilters.position}
                          onChange={() => handleEnableFilter('position')}
                          className="filter-checkbox"
                      />
                      <span>Position</span>
                    </label>
                  </div>
              )}
            </div>

            {/* Chips */}
            {enabledFilters.seniorite && (
                <div className="filter-chip-container" ref={senioriteChipRef}>
                  <div
                      className={`filter-chip ${!isDefaultFilter('seniorite') ? 'has-value' : ''}`}
                      onClick={() => handleFilterChipClick('seniorite')}
                  >
                    {!isDefaultFilter('seniorite') && <span className="filter-chip-label">Séniorité: </span>}
                    <span className="filter-chip-value">{getFilterDisplayValue('seniorite')}</span>
                    <button
                        className="filter-chip-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFilter('seniorite');
                        }}
                    >
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>

                  {filterDropdownState.seniorite && (
                      <div className="filter-chip-dropdown">
                        {senioriteOptions.map((opt) => (
                            <div
                                key={opt}
                                className={`filter-chip-option ${activeFilters.seniorite === opt ? 'selected' : ''}`}
                                onClick={() => handleFilterValueSelect('seniorite', opt)}
                            >
                              {opt}
                            </div>
                        ))}
                      </div>
                  )}
                </div>
            )}

            {enabledFilters.domaine && (
                <div className="filter-chip-container" ref={domaineChipRef}>
                  <div
                      className={`filter-chip ${!isDefaultFilter('domaine') ? 'has-value' : ''}`}
                      onClick={() => handleFilterChipClick('domaine')}
                  >
                    {!isDefaultFilter('domaine') && <span className="filter-chip-label">Domaine: </span>}
                    <span className="filter-chip-value">{getFilterDisplayValue('domaine')}</span>
                    <button
                        className="filter-chip-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFilter('domaine');
                        }}
                    >
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>

                  {filterDropdownState.domaine && (
                      <div className="filter-chip-dropdown">
                        {domaineOptions.map((opt) => (
                            <div
                                key={opt}
                                className={`filter-chip-option ${activeFilters.domaine === opt ? 'selected' : ''}`}
                                onClick={() => handleFilterValueSelect('domaine', opt)}
                            >
                              {opt}
                            </div>
                        ))}
                      </div>
                  )}
                </div>
            )}

            {enabledFilters.position && (
                <div className="filter-chip-container" ref={positionChipRef}>
                  <div
                      className={`filter-chip ${!isDefaultFilter('position') ? 'has-value' : ''}`}
                      onClick={() => handleFilterChipClick('position')}
                  >
                    {!isDefaultFilter('position') && <span className="filter-chip-label">Position: </span>}
                    <span className="filter-chip-value">{getFilterDisplayValue('position')}</span>
                    <button
                        className="filter-chip-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFilter('position');
                        }}
                    >
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>

                  {filterDropdownState.position && (
                      <div className="filter-chip-dropdown filter-chip-dropdown-wide">
                        {positionOptions.map((opt) => (
                            <div
                                key={opt}
                                className={`filter-chip-option ${activeFilters.position === opt ? 'selected' : ''}`}
                                onClick={() => handleFilterValueSelect('position', opt)}
                            >
                              {opt}
                            </div>
                        ))}
                      </div>
                  )}
                </div>
            )}

            {/* Ajouter offre */}
            <button className="btn-add" onClick={openOfferPicker} disabled={loading || isUploading}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M8 3V13" stroke="#7C3AED" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M3 8H13" stroke="#7C3AED" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              {isUploading ? 'Ajout...' : 'Ajouter offre'}
            </button>
          </div>
        </div>

        {/* ─── Loading state (même style que AllMatches) ─── */}
        {loading ? (
            <div className="jd-loading-state">
              <div className="jd-loading-spinner" />
              <div className="jd-loading-text">Chargement des offres...</div>
            </div>
        ) : hasData ? (
            <>
              {/* Selection bar */}
              {hasSelection && (
                  <div className="selection-bar">
                    <div className="selection-info">
                      <input type="checkbox" className="checkbox selection-indicator" checked readOnly tabIndex={-1} />
                      <span>
                        {selectedRows.length} élément{selectedRows.length > 1 ? 's' : ''} sélectionné
                        {selectedRows.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    <button className="selection-action" onClick={handleSelectAllClick}>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <rect x="2" y="2" width="12" height="12" rx="3" stroke="#8C8C8C" strokeWidth="1.5" />
                      </svg>
                      <span>Sélectionner tout</span>
                    </button>
                    <button className="selection-action selection-action-delete" onClick={handleDeleteClick}>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path
                            d="M4 6V13C4 13.5523 4.44772 14 5 14H11C11.5523 14 12 13.5523 12 13V6"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                        <path d="M3 4H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path
                            d="M6 4V3C6 2.44772 6.44772 2 7 2H9C9.55228 2 10 2.44772 10 3V4"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                      </svg>
                      <span>Supprimer tout</span>
                    </button>
                    <button className="selection-close" onClick={handleClearSelection}>
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
              )}

              {/* Table */}
              <div className="table-container">
                <table className="cv-table">
                  <thead>
                  <tr>
                    <th className="col-nom">
                      <div className="jd-name-header">
                        <input type="checkbox" checked={isAllSelected} onChange={handleSelectAll} className="checkbox" />
                        <span>Nom de fichier</span>
                      </div>
                    </th>
                    <th className="col-position">Position</th>
                    <th className="col-domaine">Domaine</th>
                    <th className="col-stack">Stack principal</th>
                    <th className="col-seniorite-req">Séniorité requise</th>
                    <th className="col-date">Ajouté le</th>
                    <th className="col-actions" />
                  </tr>
                  </thead>

                  <tbody>
                  {paginatedData.map((row) => (
                      <tr key={row.id} className={selectedRows.includes(row.id) ? 'selected' : ''}>
                        <td className="col-nom">
                          <div className="jd-name-cell">
                            <input
                                type="checkbox"
                                checked={selectedRows.includes(row.id)}
                                onChange={() => handleSelectRow(row.id)}
                                className="checkbox"
                            />
                            <span className="jd-file-icon" aria-hidden="true">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                <path
                                    d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"
                                    stroke="#9CA3AF"
                                    strokeWidth="1.5"
                                    strokeLinejoin="round"
                                />
                                <path d="M14 3v6h6" stroke="#9CA3AF" strokeWidth="1.5" strokeLinejoin="round" />
                              </svg>
                            </span>
                            <span className="file-name-text">{row.nomFichier}</span>
                          </div>
                        </td>

                        <td className="col-position">{row.position}</td>
                        <td className="col-domaine">{row.domaine}</td>
                        <td className="col-stack">{row.stackPrincipal}</td>
                        <td className="col-seniorite-req">{row.senioriteRequise}</td>
                        <td className="col-date">{row.ajouteLe}</td>

                        <td className="col-actions">
                          <div className="row-actions-container" onMouseDown={(e) => e.stopPropagation()}>
                            <button className="btn-more" onClick={(e) => handleRowMenuToggle(e, row.id)}>
                              <svg width="4" height="16" viewBox="0 0 4 16" fill="none">
                                <circle cx="2" cy="2" r="1.5" fill="#9CA3AF" />
                                <circle cx="2" cy="8" r="1.5" fill="#9CA3AF" />
                                <circle cx="2" cy="14" r="1.5" fill="#9CA3AF" />
                              </svg>
                            </button>

                            {activeRowMenu === row.id && (
                                <div className="row-actions-dropdown">
                                  <button
                                      className="row-action-item row-action-find"
                                      onClick={() => handleRowAction('match', row.id)}
                                      disabled={matchingJdId === row.id}
                                  >
                                    <span>{matchingJdId === row.id ? 'Matching...' : 'Matcher offre'}</span>
                                  </button>

                                  <button className="row-action-item row-action-view" onClick={() => handleRowAction('view-details', row.id)}>
                                    <span>Consulter les détails de l'offre</span>
                                  </button>

                                  <button className="row-action-item row-action-delete" onClick={() => handleRowAction('delete', row.id)}>
                                    <span>Supprimer offre</span>
                                  </button>
                                </div>
                            )}
                          </div>
                        </td>
                      </tr>
                  ))}

                  {Array.from({ length: Math.max(0, rowsPerPage - paginatedData.length) }).map((_, i) => (
                      <tr key={`empty-${safeCurrentPage}-${i}`} className="empty-row" aria-hidden="true">
                        <td className="col-nom">&nbsp;</td>
                        <td className="col-position">&nbsp;</td>
                        <td className="col-domaine">&nbsp;</td>
                        <td className="col-stack">&nbsp;</td>
                        <td className="col-seniorite-req">&nbsp;</td>
                        <td className="col-date">&nbsp;</td>
                        <td className="col-actions" />
                      </tr>
                  ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="pagination">
                <div className="pagination-info">
                  <span>{totalItems === 0 ? '0-0' : `${startIndex + 1}-${endIndex}`} sur {totalItems}</span>

                  <div className="rows-per-page">
                    <span>Lignes par page:</span>
                    <select value={rowsPerPage} onChange={(e) => setRowsPerPage(Number(e.target.value))} className="rows-select">
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                  </div>
                </div>

                <div className="pagination-controls">
                  <button
                      className="pagination-btn"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safeCurrentPage === 1}
                      aria-label="Page précédente"
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M10 4L6 8L10 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>

                  {pageItems.map((it, idx) =>
                      it === 'ellipsis' ? (
                          <span key={`e-${idx}`} className="pagination-ellipsis">
                                …
                              </span>
                      ) : (
                          <button
                              key={it}
                              className={`pagination-num ${it === safeCurrentPage ? 'active' : ''}`}
                              onClick={() => setCurrentPage(it)}
                          >
                            {it}
                          </button>
                      )
                  )}

                  <button
                      className="pagination-btn"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safeCurrentPage === totalPages}
                      aria-label="Page suivante"
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              </div>
            </>
        ) : (
            <div className="empty-state">
              <div className="empty-icon">
                <svg width="40" height="40" viewBox="0 0 48 48" fill="none">
                  <rect x1="8" y="4" width="32" height="40" rx="4" stroke="#D1D5DB" strokeWidth="2" />
                  <path d="M16 16H32" stroke="#D1D5DB" strokeWidth="2" strokeLinecap="round" />
                  <path d="M16 24H32" stroke="#D1D5DB" strokeWidth="2" strokeLinecap="round" />
                  <path d="M16 32H26" stroke="#D1D5DB" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>

              <p className="empty-title">Il n&apos;y a pas d'offres à afficher !</p>
              <p className="empty-subtitle">
                Commencez et{' '}
                <a href="#" className="link" onClick={openOfferPicker}>
                  ajoutez votre première offre
                </a>
              </p>
            </div>
        )}
      </div>
  );
};

export default AllJDs;