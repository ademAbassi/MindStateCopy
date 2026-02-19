import React, { useState, useRef, useEffect, useMemo } from 'react';
import './AllCVs.css';
import { getCVs, getCVById, findOpportunities, uploadMultipleCVs, deleteCV, bulkDeleteCVs } from '../../../api/recruiter/cv';
import { CVSummary, CVDetail, CVListResponse, CVMatchResponse } from './types';
import { CVDetailsModal } from './CvDetailsCard';
import { useRecruiterLanguage } from './recruiterI18n';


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


interface CVData {
  id: number;
  nom: string;
  position: string;
  domaine: string;
  seniorite: string;
  experience: string;
  ajouteLe: string;
}

const cvTranslations = {
  Français: {
    seniorityAll: "Toute séniorité",
    seniorityJunior: "Junior",
    senioritySenior: "Senior",
    domainAll: "Tous les domaines",
    positionAll: "Toutes les positions",
    yearSingle: "1 an",
    yearPlural: "{count} ans",
    toastAnalyzing: "Analyse du CV en cours...",
    toastError: "Une erreur s'est produite. Réessayez.",
    deleteCvError: "Échec de suppression du CV.",
    deleteBulkError: "Échec de suppression des CV sélectionnés.",
    toastCloseLabel: "Fermer",
    deleteBulkTitle: "Supprimer les CVs sélectionnés ?",
    deleteSingleTitle: "Supprimer ce CV ?",
    deleteDescription:
      "Cette action est irréversible et effacera définitivement toutes les analyses et profils associés à ces fichiers.",
    deleteSingleDescription:
      "Cette action est irréversible et effacera définitivement toutes les analyses et profils associés à ce fichier.",
    cancel: "Annuler",
    deleteConfirm: "Oui, Supprimer",
    deleting: "Suppression...",
    filters: "Filtres",
    seniority: "Séniorité",
    domain: "Domaine",
    position: "Position",
    addCv: "Ajouter CV",
    loading: "Chargement des CV...",
    selectionSingle: "{count} élément sélectionné",
    selectionPlural: "{count} éléments sélectionnés",
    selectAll: "Sélectionner tout",
    deleteAll: "Supprimer tout",
    fileName: "Nom de fichier",
    experience: "Expérience",
    addedOn: "Ajouté le",
    findOffers: "Trouver des offres",
    viewDetails: "Consulter les détails de CV",
    deleteCv: "Supprimer CV",
    rowsPerPage: "Lignes par page:",
    paginationOf: "sur",
    prevPage: "Page précédente",
    nextPage: "Page suivante",
    pageTitle: "Tous les CV",
    resultSingle: "résultat",
    resultPlural: "résultats",
    searchPlaceholder: "Rechercher par nom, domaine ou position..",
    downloadUrlMissing: "URL de téléchargement introuvable (file_url / download_url / pdf_url).",
    emptyFilteredTitle: "Aucun CV ne correspond à vos filtres",
    emptyFilteredSubtitle: "Essayez de modifier vos critères de recherche",
    emptyTitle: "Il n'y a pas de CV à afficher !",
    emptySubtitlePrefix: "Commencez et ",
    emptyCta: "ajoutez votre premier CV",
    seniorityLabel: "Séniorité: ",
    domainLabel: "Domaine: ",
    positionLabel: "Position: ",
  },
  English: {
    seniorityAll: "All seniorities",
    seniorityJunior: "Junior",
    senioritySenior: "Senior",
    domainAll: "All domains",
    positionAll: "All positions",
    yearSingle: "1 year",
    yearPlural: "{count} years",
    toastAnalyzing: "Analyzing CV...",
    toastError: "An error occurred. Please try again.",
    deleteCvError: "Failed to delete the CV.",
    deleteBulkError: "Failed to delete selected CVs.",
    toastCloseLabel: "Close",
    deleteBulkTitle: "Delete selected CVs?",
    deleteSingleTitle: "Delete this CV?",
    deleteDescription:
      "This action is irreversible and will permanently remove all analyses and profiles associated with these files.",
    deleteSingleDescription:
      "This action is irreversible and will permanently remove all analyses and profiles associated with this file.",
    cancel: "Cancel",
    deleteConfirm: "Yes, delete",
    deleting: "Deleting...",
    filters: "Filters",
    seniority: "Seniority",
    domain: "Domain",
    position: "Position",
    addCv: "Add CV",
    loading: "Loading CVs...",
    selectionSingle: "{count} item selected",
    selectionPlural: "{count} items selected",
    selectAll: "Select all",
    deleteAll: "Delete all",
    fileName: "File name",
    experience: "Experience",
    addedOn: "Added on",
    findOffers: "Find offers",
    viewDetails: "View CV details",
    deleteCv: "Delete CV",
    rowsPerPage: "Rows per page:",
    paginationOf: "of",
    prevPage: "Previous page",
    nextPage: "Next page",
    pageTitle: "All CVs",
    resultSingle: "result",
    resultPlural: "results",
    searchPlaceholder: "Search by name, domain, or position..",
    downloadUrlMissing: "Download URL not found (file_url / download_url / pdf_url).",
    emptyFilteredTitle: "No CV matches your filters",
    emptyFilteredSubtitle: "Try adjusting your search criteria",
    emptyTitle: "There are no CVs to display!",
    emptySubtitlePrefix: "Get started and ",
    emptyCta: "add your first CV",
    seniorityLabel: "Seniority: ",
    domainLabel: "Domain: ",
    positionLabel: "Position: ",
  },
  Espagnol: {
    seniorityAll: "Todas las senioridades",
    seniorityJunior: "Junior",
    senioritySenior: "Senior",
    domainAll: "Todos los dominios",
    positionAll: "Todas las posiciones",
    yearSingle: "1 año",
    yearPlural: "{count} años",
    toastAnalyzing: "Analizando CV...",
    toastError: "Ocurrió un error. Inténtalo de nuevo.",
    deleteCvError: "No se pudo eliminar el CV.",
    deleteBulkError: "No se pudieron eliminar los CV seleccionados.",
    toastCloseLabel: "Cerrar",
    deleteBulkTitle: "¿Eliminar los CV seleccionados?",
    deleteSingleTitle: "¿Eliminar este CV?",
    deleteDescription:
      "Esta acción es irreversible y eliminará definitivamente todos los análisis y perfiles asociados a estos archivos.",
    deleteSingleDescription:
      "Esta acción es irreversible y eliminará definitivamente todos los análisis y perfiles asociados a este archivo.",
    cancel: "Cancelar",
    deleteConfirm: "Sí, eliminar",
    deleting: "Eliminando...",
    filters: "Filtros",
    seniority: "Senioridad",
    domain: "Dominio",
    position: "Posición",
    addCv: "Agregar CV",
    loading: "Cargando CVs...",
    selectionSingle: "{count} elemento seleccionado",
    selectionPlural: "{count} elementos seleccionados",
    selectAll: "Seleccionar todo",
    deleteAll: "Eliminar todo",
    fileName: "Nombre de archivo",
    experience: "Experiencia",
    addedOn: "Agregado el",
    findOffers: "Buscar ofertas",
    viewDetails: "Ver detalles del CV",
    deleteCv: "Eliminar CV",
    rowsPerPage: "Filas por página:",
    paginationOf: "de",
    prevPage: "Página anterior",
    nextPage: "Página siguiente",
    pageTitle: "Todos los CV",
    resultSingle: "resultado",
    resultPlural: "resultados",
    searchPlaceholder: "Buscar por nombre, dominio o posición..",
    downloadUrlMissing: "URL de descarga no encontrada (file_url / download_url / pdf_url).",
    emptyFilteredTitle: "Ningún CV coincide con tus filtros",
    emptyFilteredSubtitle: "Intenta ajustar tus criterios de búsqueda",
    emptyTitle: "¡No hay CVs para mostrar!",
    emptySubtitlePrefix: "Comienza y ",
    emptyCta: "agrega tu primer CV",
    seniorityLabel: "Senioridad: ",
    domainLabel: "Dominio: ",
    positionLabel: "Posición: ",
  },
  Deutsch: {
    seniorityAll: "Alle Senioritäten",
    seniorityJunior: "Junior",
    senioritySenior: "Senior",
    domainAll: "Alle Bereiche",
    positionAll: "Alle Positionen",
    yearSingle: "1 Jahr",
    yearPlural: "{count} Jahre",
    toastAnalyzing: "CV wird analysiert...",
    toastError: "Ein Fehler ist aufgetreten. Bitte versuchen Sie es erneut.",
    deleteCvError: "CV konnte nicht gelöscht werden.",
    deleteBulkError: "Ausgewählte CVs konnten nicht gelöscht werden.",
    toastCloseLabel: "Schließen",
    deleteBulkTitle: "Ausgewählte CVs löschen?",
    deleteSingleTitle: "Dieses CV löschen?",
    deleteDescription:
      "Diese Aktion ist irreversibel und löscht dauerhaft alle Analysen und Profile, die mit diesen Dateien verbunden sind.",
    deleteSingleDescription:
      "Diese Aktion ist irreversibel und löscht dauerhaft alle Analysen und Profile, die mit dieser Datei verbunden sind.",
    cancel: "Abbrechen",
    deleteConfirm: "Ja, löschen",
    deleting: "Wird gelöscht...",
    filters: "Filter",
    seniority: "Seniorität",
    domain: "Bereich",
    position: "Position",
    addCv: "CV hinzufügen",
    loading: "CVs werden geladen...",
    selectionSingle: "{count} Element ausgewählt",
    selectionPlural: "{count} Elemente ausgewählt",
    selectAll: "Alle auswählen",
    deleteAll: "Alle löschen",
    fileName: "Dateiname",
    experience: "Erfahrung",
    addedOn: "Hinzugefügt am",
    findOffers: "Angebote finden",
    viewDetails: "CV-Details ansehen",
    deleteCv: "CV löschen",
    rowsPerPage: "Zeilen pro Seite:",
    paginationOf: "von",
    prevPage: "Vorherige Seite",
    nextPage: "Nächste Seite",
    pageTitle: "Alle CVs",
    resultSingle: "Ergebnis",
    resultPlural: "Ergebnisse",
    searchPlaceholder: "Suche nach Name, Bereich oder Position..",
    downloadUrlMissing: "Download-URL nicht gefunden (file_url / download_url / pdf_url).",
    emptyFilteredTitle: "Kein CV passt zu Ihren Filtern",
    emptyFilteredSubtitle: "Versuchen Sie, Ihre Suchkriterien anzupassen",
    emptyTitle: "Es gibt keine CVs zum Anzeigen!",
    emptySubtitlePrefix: "Starten Sie und ",
    emptyCta: "fügen Sie Ihr erstes CV hinzu",
    seniorityLabel: "Seniorität: ",
    domainLabel: "Bereich: ",
    positionLabel: "Position: ",
  },
};

const getCvTranslations = (language: string) => {
  return cvTranslations[language as keyof typeof cvTranslations] || cvTranslations.Français;
};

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

interface AllCVsProps {
  onMatch?: (result: CVMatchResponse) => void;
  onNavigate?: () => void;
}

const AllCVs: React.FC<AllCVsProps> = ({ onMatch, onNavigate }) => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getCvTranslations(currentLanguage), [currentLanguage]);
  const [activeTab, setActiveTab] = useState('cv');
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [singleDeleteId, setSingleDeleteId] = useState<number | null>(null);
  const [isSingleDeleting, setIsSingleDeleting] = useState(false);
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRowMenu, setActiveRowMenu] = useState<number | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [matchingCvId, setMatchingCvId] = useState<number | null>(null);

  const [rows, setRows] = useState<CVData[]>([]);

  const [selectedCV, setSelectedCV] = useState<CVDetail | null>(null);
  const [showCVModal, setShowCVModal] = useState(false);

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

  const uploadInputRef = useRef<HTMLInputElement>(null);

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

  const filterRef = useRef<HTMLDivElement>(null);
  const senioriteChipRef = useRef<HTMLDivElement>(null);
  const domaineChipRef = useRef<HTMLDivElement>(null);
  const positionChipRef = useRef<HTMLDivElement>(null);

  const senioriteOptions = useMemo(
      () => [t.seniorityAll, t.seniorityJunior, t.senioritySenior],
      [t]
  );

  const domaineOptions = useMemo(
      () => [t.domainAll, ...Array.from(new Set(rows.map((r) => r.domaine).filter(Boolean)))],
      [rows, t.domainAll]
  );

  const positionOptions = useMemo(
      () => [t.positionAll, ...Array.from(new Set(rows.map((r) => r.position).filter(Boolean)))],
      [rows, t.positionAll]
  );

  const formatExperience = (years: unknown) => {
    const n = Number(years);
    if (!Number.isFinite(n) || n <= 0) return '-';
    if (n === 1) return t.yearSingle;
    return t.yearPlural.replace("{count}", String(n));
  };

  const mapSummaryToRow = (cv: CVSummary): CVData => {
    const filename = (cv as any).filename ?? (cv as any).fileName ?? `CV_${cv.id}.pdf`;
    const categorySpecific = (cv as any).category_specific ?? (cv as any).position ?? '-';
    const categoryGlobal = (cv as any).category_global ?? (cv as any).domaine ?? '-';
    const seniorite = (cv as any).seniorite ?? '-';

    const createdAt = (cv as any).created_at ?? (cv as any).createdAt ?? null;
    const ajouteLe = createdAt ? new Date(createdAt).toLocaleDateString() : '-';

    const experience = formatExperience((cv as any).annee_experience);

    return {
      id: cv.id,
      nom: filename,
      position: categorySpecific,
      domaine: categoryGlobal,
      seniorite,
      experience,
      ajouteLe,
    };
  };

  const loadCVs = async () => {
    try {
      setLoading(true);
      const data: CVListResponse = await getCVs();
      const mapped = data.cvs.map(mapSummaryToRow);
      setRows(mapped);
    } catch (error) {
      console.error('Error loading CVs:', error);
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const handleViewCV = async (cvId: number) => {
    try {
      const cvDetail: CVDetail = await getCVById(cvId);
      setSelectedCV(cvDetail);
      setShowCVModal(true);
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
      await loadCVs();
    } catch (error) {
      console.error('Upload failed:', error);
      alert('Failed to upload some CVs.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleDeleteCV = (cvId: number) => {
    setSingleDeleteId(cvId);
  };

  const handleConfirmSingleDelete = async () => {
    if (singleDeleteId === null) return;
    try {
      setIsSingleDeleting(true);
      await deleteCV(singleDeleteId);
      setRows((prev) => prev.filter((r) => r.id !== singleDeleteId));
      setSelectedRows((prev) => prev.filter((id) => id !== singleDeleteId));
      setSingleDeleteId(null);
    } catch (error) {
      console.error('DELETE CV ERROR:', error);
      alert(t.deleteCvError);
    } finally {
      setIsSingleDeleting(false);
    }
  };

  const handleCancelSingleDelete = () => {
    if (isSingleDeleting) return;
    setSingleDeleteId(null);
  };

  const handleMatch = async (cvId: number) => {
    try {
      setMatchingCvId(cvId);
      showToast(t.toastAnalyzing);
      const results = await findOpportunities(cvId);
      if (onMatch) onMatch(results);
    } catch (error) {
      showToast(t.toastError);
      window.setTimeout(() => hideToast(), 3000);
    } finally {
      setMatchingCvId(null);
      hideToast();
    }
  };

  useEffect(() => {
    loadCVs();
  }, []);

  const filteredData = useMemo(() => {
    return rows.filter((item) => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesSearch =
            item.nom.toLowerCase().includes(query) ||
            item.position.toLowerCase().includes(query) ||
            item.domaine.toLowerCase().includes(query) ||
            item.seniorite.toLowerCase().includes(query);
        if (!matchesSearch) return false;
      }

      if (activeFilters.seniorite && activeFilters.seniorite !== t.seniorityAll) {
        if (item.seniorite !== activeFilters.seniorite) return false;
      }

      if (activeFilters.domaine && activeFilters.domaine !== t.domainAll) {
        if (item.domaine !== activeFilters.domaine) return false;
      }

      if (activeFilters.position && activeFilters.position !== t.positionAll) {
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

  useEffect(() => {
    setSelectedRows([]);
    setCurrentPage(1);
  }, [activeFilters, searchQuery, rowsPerPage]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedRows(filteredData.map((item) => item.id));
    } else {
      setSelectedRows([]);
    }
  };

  const handleSelectRow = (id: number) => {
    setSelectedRows((prev) => (prev.includes(id) ? prev.filter((rowId) => rowId !== id) : [...prev, id]));
  };

  const handleSelectAllClick = () => setSelectedRows(filteredData.map((item) => item.id));
  const handleClearSelection = () => setSelectedRows([]);

  const handleDeleteClick = () => setShowDeleteModal(true);
  const handleConfirmDelete = async () => {
    if (selectedRows.length === 0) {
      setShowDeleteModal(false);
      return;
    }

    try {
      setIsBulkDeleting(true);

      try {
        await bulkDeleteCVs(selectedRows);
      } catch (e) {
        await Promise.all(selectedRows.map((id) => deleteCV(id)));
      }

      setRows((prev) => prev.filter((r) => !selectedRows.includes(r.id)));
      setSelectedRows([]);
      setShowDeleteModal(false);
    } catch (error) {
      console.error('BULK DELETE ERROR:', error);
      alert(t.deleteBulkError);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleCancelDelete = () => {
    if (isBulkDeleting) return;
    setShowDeleteModal(false);
  };

  const handleFilterToggle = () => setShowFilterDropdown((prev) => !prev);

  const handleEnableFilter = (filterName: keyof typeof enabledFilters) => {
    setEnabledFilters((prev) => ({ ...prev, [filterName]: !prev[filterName] }));

    if (!enabledFilters[filterName]) {
      if (filterName === 'seniorite') setActiveFilters((prev) => ({ ...prev, seniorite: t.seniorityAll }));
      if (filterName === 'domaine') setActiveFilters((prev) => ({ ...prev, domaine: t.domainAll }));
      if (filterName === 'position') setActiveFilters((prev) => ({ ...prev, position: t.positionAll }));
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

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value);

  const handleRowMenuToggle = (e: React.MouseEvent, rowId: number) => {
    e.stopPropagation();
    setActiveRowMenu((prev) => (prev === rowId ? null : rowId));
  };

  const handleRowAction = (action: string, rowId: number) => {
    if (action === 'find-offers') {
      handleMatch(rowId);
    } else if (action === 'view-details') {
      handleViewCV(rowId);
    } else if (action === 'delete') {
      handleDeleteCV(rowId);
    } else {
      console.log(`Action: ${action} on row: ${rowId}`);
    }
    setActiveRowMenu(null);
  };

  const isAllSelected = selectedRows.length === filteredData.length && filteredData.length > 0;
  const hasSelection = selectedRows.length > 0;

  const getFilterDisplayValue = (filterName: keyof ActiveFilters) => activeFilters[filterName] || '';
  const isDefaultFilter = (filterName: keyof ActiveFilters) => {
    const value = activeFilters[filterName];
    return value === t.seniorityAll || value === t.domainAll || value === t.positionAll;
  };

  const hasActiveFilters =
      (activeFilters.seniorite && activeFilters.seniorite !== t.seniorityAll) ||
      (activeFilters.domaine && activeFilters.domaine !== t.domainAll) ||
      (activeFilters.position && activeFilters.position !== t.positionAll) ||
      searchQuery !== '';

  const getActiveFilterCount = () => {
    let count = 0;
    if (activeFilters.seniorite && activeFilters.seniorite !== t.seniorityAll) count++;
    if (activeFilters.domaine && activeFilters.domaine !== t.domainAll) count++;
    if (activeFilters.position && activeFilters.position !== t.positionAll) count++;
    return count;
  };

  const activeFilterCount = getActiveFilterCount();

  return (
      <div className="all-cvs-test">
        <input
            ref={uploadInputRef}
            type="file"
            accept="application/pdf"
            multiple
            onChange={handleUploadCVs}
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
                  aria-label={t.toastCloseLabel}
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
                  {t.deleteBulkTitle}
                </div>
                <div className="modal-description">
                  {t.deleteDescription}
                </div>
                <div className="modal-actions">
                  <button
                      className="modal-btn modal-btn-cancel"
                      onClick={handleCancelDelete}
                      disabled={isBulkDeleting}
                  >
                    {t.cancel}
                  </button>
                  <button
                      className="modal-btn modal-btn-confirm"
                      onClick={handleConfirmDelete}
                      disabled={isBulkDeleting}
                  >
                    {isBulkDeleting ? t.deleting : t.deleteConfirm}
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
                  {t.deleteSingleTitle}
                </div>
                <div className="modal-description">
                  {t.deleteSingleDescription}
                </div>
                <div className="modal-actions">
                  <button
                      className="modal-btn modal-btn-cancel"
                      onClick={handleCancelSingleDelete}
                      disabled={isSingleDeleting}
                  >
                    {t.cancel}
                  </button>
                  <button
                      className="modal-btn modal-btn-confirm"
                      onClick={handleConfirmSingleDelete}
                      disabled={isSingleDeleting}
                  >
                    {isSingleDeleting ? t.deleting : t.deleteConfirm}
                  </button>
                </div>
              </div>
            </div>
        )}

        {showCVModal && selectedCV && (
            <CVDetailsModal
                open={showCVModal}
                cv={selectedCV}
                onClose={() => setShowCVModal(false)}
                onDelete={(id) => {
                  setShowCVModal(false);
                  handleDeleteCV(id);
                }}
                onDownload={(cv) => {
                  const url = (cv as any)?.file_url || (cv as any)?.download_url || (cv as any)?.pdf_url;
                  if (url) {
                    window.open(url, '_blank');
                  } else {
                    alert(t.downloadUrlMissing);
                  }
                }}
            />
        )}

        <div className="header-section">
          <div className="title-row">
            <h1 className="page-title">
              {t.pageTitle}
              <span className="info-icon">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="7" stroke="#9CA3AF" strokeWidth="1.5" />
                  <path d="M8 7V11" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="8" cy="5" r="0.75" fill="#9CA3AF" />
                </svg>
              </span>
              {hasActiveFilters && !loading && (
                  <span className="results-count">
                    ({totalItems} {totalItems === 1 ? t.resultSingle : t.resultPlural})
                  </span>
              )}
            </h1>

            <button
                className="btn-primary"
                onClick={() => {
                  if (selectedRows.length > 0) {
                    handleMatch(selectedRows[0]);
                  } else {
                    if (onNavigate) onNavigate();
                  }
                }}
                disabled={loading || matchingCvId !== null}
            >
              {t.findOffers}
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
                  placeholder={t.searchPlaceholder}
                  className="search-input"
                  value={searchQuery}
                  onChange={handleSearchChange}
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
                {t.filters}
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
                      <span>{t.seniority}</span>
                    </label>
                    <label className={`filter-option ${enabledFilters.domaine ? 'selected' : ''}`}>
                      <input
                          type="checkbox"
                          checked={enabledFilters.domaine}
                          onChange={() => handleEnableFilter('domaine')}
                          className="filter-checkbox"
                      />
                      <span>{t.domain}</span>
                    </label>
                    <label className={`filter-option ${enabledFilters.position ? 'selected' : ''}`}>
                      <input
                          type="checkbox"
                          checked={enabledFilters.position}
                          onChange={() => handleEnableFilter('position')}
                          className="filter-checkbox"
                      />
                      <span>{t.position}</span>
                    </label>
                  </div>
              )}
            </div>

            {enabledFilters.seniorite && (
                <div className="filter-chip-container" ref={senioriteChipRef}>
                  <div
                      className={`filter-chip ${!isDefaultFilter('seniorite') ? 'has-value' : ''}`}
                      onClick={() => handleFilterChipClick('seniorite')}
                  >
                    {!isDefaultFilter('seniorite') && <span className="filter-chip-label">{t.seniorityLabel}</span>}
                    <span className="filter-chip-value">{getFilterDisplayValue('seniorite')}</span>
                    <svg className="filter-chip-arrow" width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <button className="filter-chip-remove" onClick={(e) => { e.stopPropagation(); handleRemoveFilter('seniorite'); }}>
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
                  {filterDropdownState.seniorite && (
                      <div className="filter-chip-dropdown">
                        {senioriteOptions.map((option) => (
                            <div key={option} className={`filter-chip-option ${activeFilters.seniorite === option ? 'selected' : ''}`} onClick={() => handleFilterValueSelect('seniorite', option)}>
                              {option}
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
                    {!isDefaultFilter('domaine') && <span className="filter-chip-label">{t.domainLabel}</span>}
                    <span className="filter-chip-value">{getFilterDisplayValue('domaine')}</span>
                    <svg className="filter-chip-arrow" width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <button className="filter-chip-remove" onClick={(e) => { e.stopPropagation(); handleRemoveFilter('domaine'); }}>
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
                  {filterDropdownState.domaine && (
                      <div className="filter-chip-dropdown">
                        {domaineOptions.map((option) => (
                            <div key={option} className={`filter-chip-option ${activeFilters.domaine === option ? 'selected' : ''}`} onClick={() => handleFilterValueSelect('domaine', option)}>
                              {option}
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
                    {!isDefaultFilter('position') && <span className="filter-chip-label">{t.positionLabel}</span>}
                    <span className="filter-chip-value">{getFilterDisplayValue('position')}</span>
                    <svg className="filter-chip-arrow" width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <button className="filter-chip-remove" onClick={(e) => { e.stopPropagation(); handleRemoveFilter('position'); }}>
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
                  {filterDropdownState.position && (
                      <div className="filter-chip-dropdown filter-chip-dropdown-wide">
                        {positionOptions.map((option) => (
                            <div key={option} className={`filter-chip-option ${activeFilters.position === option ? 'selected' : ''}`} onClick={() => handleFilterValueSelect('position', option)}>
                              {option}
                            </div>
                        ))}
                      </div>
                  )}
                </div>
            )}

            <button className="btn-add" onClick={() => uploadInputRef.current?.click()} disabled={loading}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M8 3V13" stroke="#7C3AED" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M3 8H13" stroke="#7C3AED" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              {t.addCv}
            </button>
          </div>
        </div>

        {/* ─── Loading state (même style que AllMatches / AllJDs) ─── */}
        {loading ? (
            <div className="cv-loading-state">
              <div className="cv-loading-spinner" />
              <div className="cv-loading-text">{t.loading}</div>
            </div>
        ) : hasData ? (
            <>
              {hasSelection && (
                  <div className="selection-bar">
                    <div className="selection-info">
                      <input type="checkbox" className="checkbox selection-indicator" checked readOnly tabIndex={-1} />
                      <span>
                        {(selectedRows.length === 1 ? t.selectionSingle : t.selectionPlural).replace("{count}", String(selectedRows.length))}
                      </span>
                    </div>
                    <button className="selection-action" onClick={handleSelectAllClick}>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <rect x="2" y="2" width="12" height="12" rx="3" stroke="#8C8C8C" strokeWidth="1.5" />
                      </svg>
                      <span>{t.selectAll}</span>
                    </button>
                    <button className="selection-action selection-action-delete" onClick={handleDeleteClick}>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path d="M4 6V13C4 13.5523 4.44772 14 5 14H11C11.5523 14 12 13.5523 12 13V6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M3 4H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M6 4V3C6 2.44772 6.44772 2 7 2H9C9.55228 2 10 2.44772 10 3V4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span>{t.deleteAll}</span>
                    </button>
                    <button className="selection-close" onClick={handleClearSelection}>
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M4 4L12 12" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M12 4L4 12" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
              )}

              <div className="table-container">
                <table className="cv-table">
                  <thead>
                  <tr>
                    <th className="col-nom">
                      <div className="cv-name-header">
                        <input type="checkbox" checked={isAllSelected} onChange={handleSelectAll} className="checkbox" />
                        <span>{t.fileName}</span>
                      </div>
                    </th>
                    <th className="col-position">{t.position}</th>
                    <th className="col-domaine">{t.domain}</th>
                    <th className="col-seniorite">{t.seniority}</th>
                    <th className="col-experience">{t.experience}</th>
                    <th className="col-date">{t.addedOn}</th>
                    <th className="col-actions"></th>
                  </tr>
                  </thead>

                  <tbody>
                  {paginatedData.map((row) => (
                      <tr key={row.id} className={selectedRows.includes(row.id) ? 'selected' : ''}>
                        <td className="col-nom">
                          <div className="cv-name-cell">
                            <input type="checkbox" checked={selectedRows.includes(row.id)} onChange={() => handleSelectRow(row.id)} className="checkbox" />
                            <span className="cv-file-icon" aria-hidden="true">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" stroke="#9CA3AF" strokeWidth="1.5" strokeLinejoin="round" />
                                <path d="M14 3v6h6" stroke="#9CA3AF" strokeWidth="1.5" strokeLinejoin="round" />
                              </svg>
                            </span>
                            <span className="file-name-text">{row.nom}</span>
                          </div>
                        </td>
                        <td className="col-position">{row.position}</td>
                        <td className="col-domaine">{row.domaine}</td>
                        <td className="col-seniorite">
                          <span className={`badge1 ${row.seniorite.toLowerCase?.() ?? ''}`}>
                            {row.seniorite.toUpperCase?.() ?? row.seniorite}
                          </span>
                        </td>
                        <td className="col-experience">{row.experience}</td>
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
                                  <button className="row-action-item row-action-find" onClick={() => handleRowAction('find-offers', row.id)} disabled={matchingCvId === row.id}>
                                    <span>{t.findOffers}</span>
                                  </button>
                                  <button className="row-action-item row-action-view" onClick={() => handleRowAction('view-details', row.id)}>
                                    <span>{t.viewDetails}</span>
                                  </button>
                                  <button className="row-action-item row-action-delete" onClick={() => handleRowAction('delete', row.id)}>
                                    <span>{t.deleteCv}</span>
                                  </button>
                                </div>
                            )}
                          </div>
                        </td>
                      </tr>
                  ))}

                  {Array.from({ length: Math.max(0, rowsPerPage - paginatedData.length) }).map((_, i) => (
                      <tr key={`empty-${safeCurrentPage}-${i}`} className="empty-row" aria-hidden="true">
                        <td className="col-nom"><div className="cv-name-cell"><span className="cv-file-icon" aria-hidden="true" />&nbsp;</div></td>
                        <td className="col-position">&nbsp;</td>
                        <td className="col-domaine">&nbsp;</td>
                        <td className="col-seniorite">&nbsp;</td>
                        <td className="col-experience">&nbsp;</td>
                        <td className="col-date">&nbsp;</td>
                        <td className="col-actions" />
                      </tr>
                  ))}
                  </tbody>
                </table>
              </div>

              <div className="pagination">
                <div className="pagination-info">
                  <span>{totalItems === 0 ? '0-0' : `${startIndex + 1}-${endIndex}`} {t.paginationOf} {totalItems}</span>
                  <div className="rows-per-page">
                    <span>{t.rowsPerPage}</span>
                    <select value={rowsPerPage} onChange={(e) => setRowsPerPage(Number(e.target.value))} className="rows-select">
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                  </div>
                </div>

                <div className="pagination-controls">
                  <button className="pagination-btn" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={safeCurrentPage === 1} aria-label={t.prevPage}>
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                      <path d="M10 4L6 8L10 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>

                  {pageItems.map((item, idx) =>
                      item === 'ellipsis' ? (
                          <span key={`e-${idx}`} className="pagination-ellipsis">…</span>
                      ) : (
                          <button key={item} className={`pagination-num ${item === safeCurrentPage ? 'active' : ''}`} onClick={() => setCurrentPage(item)}>
                            {item}
                          </button>
                      )
                  )}

                  <button className="pagination-btn" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={safeCurrentPage === totalPages} aria-label={t.nextPage}>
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
                  <rect x="8" y="4" width="32" height="40" rx="4" stroke="#D1D5DB" strokeWidth="2" />
                  <path d="M16 16H32" stroke="#D1D5DB" strokeWidth="2" strokeLinecap="round" />
                  <path d="M16 24H32" stroke="#D1D5DB" strokeWidth="2" strokeLinecap="round" />
                  <path d="M16 32H26" stroke="#D1D5DB" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
              {hasActiveFilters ? (
                  <>
                    <p className="empty-title">{t.emptyFilteredTitle}</p>
                    <p className="empty-subtitle">{t.emptyFilteredSubtitle}</p>
                  </>
              ) : (
                  <>
                    <p className="empty-title">{t.emptyTitle}</p>
                    <p className="empty-subtitle">
                      {t.emptySubtitlePrefix}
                      <a href="#" className="link" onClick={(e) => { e.preventDefault(); uploadInputRef.current?.click(); }}>
                        {t.emptyCta}
                      </a>
                    </p>
                  </>
              )}
            </div>
        )}
      </div>
  );
};

export default AllCVs;
