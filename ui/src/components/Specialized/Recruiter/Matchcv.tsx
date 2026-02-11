import React, { useState, useEffect, useMemo, useRef } from "react";
import { uploadAndMatch } from "../../../api/recruiter/cv";
import { CVMatchResponse } from "./types";
import MatchResults from "./Matchresults";
import "./MatchCV.css";
import { useRecruiterLanguage } from "./recruiterI18n";

interface MatchCVProps {
  result: CVMatchResponse | null;
  onReset: () => void;
}

const MIN_OFFERS = 1;
const MAX_OFFERS = 10;

const matchCvTranslations = {
  Français: {
    unsupportedFormat: "Format non pris en charge. Veuillez télécharger un PDF.",
    matchError: "Une erreur s'est produite lors de l'analyse.",
    backLabel: "Retour",
    pageTitle: "Télécharger un CV et trouver les meilleures offres",
    uploadTitle: "Glissez un CV ici ou cliquez pour parcourir",
    uploadSubtitle: "Format pris en charge : PDF (10 Mo max)",
    deleteLabel: "Supprimer",
    sliderLabel: "Nombre de meilleures offres",
    sliderDescription: "L'IA va identifier les {count} meilleures offres pour ce profil",
    analyzing: "Analyse en cours",
    startAnalysis: "Lancer l’analyse",
  },
  English: {
    unsupportedFormat: "Unsupported format. Please upload a PDF.",
    matchError: "An error occurred during analysis.",
    backLabel: "Back",
    pageTitle: "Upload a CV and find the best offers",
    uploadTitle: "Drop a CV here or click to browse",
    uploadSubtitle: "Supported format: PDF (max 10 MB)",
    deleteLabel: "Remove",
    sliderLabel: "Number of top offers",
    sliderDescription: "The AI will identify the top {count} offers for this profile",
    analyzing: "Analysis in progress",
    startAnalysis: "Start analysis",
  },
  Espagnol: {
    unsupportedFormat: "Formato no compatible. Sube un PDF.",
    matchError: "Ocurrió un error durante el análisis.",
    backLabel: "Volver",
    pageTitle: "Sube un CV y encuentra las mejores ofertas",
    uploadTitle: "Arrastra un CV aquí o haz clic para buscar",
    uploadSubtitle: "Formato compatible: PDF (máx. 10 MB)",
    deleteLabel: "Eliminar",
    sliderLabel: "Número de mejores ofertas",
    sliderDescription: "La IA identificará las {count} mejores ofertas para este perfil",
    analyzing: "Análisis en curso",
    startAnalysis: "Iniciar análisis",
  },
  Deutsch: {
    unsupportedFormat: "Nicht unterstütztes Format. Bitte laden Sie ein PDF hoch.",
    matchError: "Beim Analysieren ist ein Fehler aufgetreten.",
    backLabel: "Zurück",
    pageTitle: "CV hochladen und die besten Angebote finden",
    uploadTitle: "CV hier ablegen oder klicken, um auszuwählen",
    uploadSubtitle: "Unterstütztes Format: PDF (max. 10 MB)",
    deleteLabel: "Entfernen",
    sliderLabel: "Anzahl der Top-Angebote",
    sliderDescription: "Die KI identifiziert die besten {count} Angebote für dieses Profil",
    analyzing: "Analyse läuft",
    startAnalysis: "Analyse starten",
  },
};

const getMatchCvTranslations = (language: string) => {
  return matchCvTranslations[language as keyof typeof matchCvTranslations] || matchCvTranslations.Français;
};

const MatchCV: React.FC<MatchCVProps> = ({ result, onReset }) => {
  const currentLanguage = useRecruiterLanguage();
  const t = useMemo(() => getMatchCvTranslations(currentLanguage), [currentLanguage]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [topN, setTopN] = useState<number>(2); // sur ta capture c’est 2
  const [loading, setLoading] = useState(false);
  const [matchResults, setMatchResults] = useState<CVMatchResponse | null>(null);
  const [error, setError] = useState<string>("");
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (result) setMatchResults(result);
  }, [result]);

  const percentage = useMemo(() => {
    return ((topN - MIN_OFFERS) / (MAX_OFFERS - MIN_OFFERS)) * 100;
  }, [topN]);

  const getSliderBackground = () => {
    return `linear-gradient(to right, rgba(156, 73, 228, 1) ${percentage}%, #e5e7eb ${percentage}%)`;
  };

  const validateAndSetFile = (file: File) => {
    if (file.type === "application/pdf") {
      setSelectedFile(file);
      setError("");
      return;
    }
    setError(t.unsupportedFormat);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleZoneClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) validateAndSetFile(e.target.files[0]);
    if (e.target.value) e.target.value = "";
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedFile(null);
    setError("");
  };

  const handleMatch = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedFile) return;

    try {
      setLoading(true);
      setError("");
      const results = await uploadAndMatch(selectedFile, topN);
      setMatchResults(results);
    } catch (err: any) {
      setError(err.response?.data?.detail || t.matchError);
      console.error("Match error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setMatchResults(null);
    setError("");
    setTopN(2);
    onReset();
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  if (matchResults) {
    return (
      <MatchResults results={matchResults} onReset={handleReset} />
    );
  }

  return (
    <div className="mcv-page">
      <div className="mcv-wrapper">
        <div className="mcv-header">
          <button className="mcv-back-button" onClick={onReset} type="button" aria-label={t.backLabel}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <h1>{t.pageTitle}</h1>
        </div>

        <div className="mcv-card">
          {/* Upload Zone */}
          <div
            className={`mcv-upload-zone ${dragActive ? "mcv-drag-active" : ""}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={handleZoneClick}
            role="button"
            tabIndex={0}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept="application/pdf"
              onChange={handleFileChange}
              className="mcv-hidden-input"
            />

            {/* Toujours visible (comme sur la capture) */}
            <div className="mcv-upload-empty-state">
              <div className="mcv-upload-icon">
                <svg width="26" height="32" viewBox="0 0 27 34" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M13.3333 0L13.5283 0.0116666C13.9004 0.0555397 14.2468 0.223465 14.5116 0.488352C14.7765 0.753238 14.9445 1.09964 14.9883 1.47167L15 1.66667V8.33333L15.0083 8.58333C15.068 9.37695 15.4096 10.123 15.9714 10.6867C16.5333 11.2504 17.2782 11.5944 18.0717 11.6567L18.3333 11.6667H25L25.195 11.6783C25.567 11.7222 25.9134 11.8901 26.1783 12.155C26.4432 12.4199 26.6111 12.7663 26.655 13.1383L26.6667 13.3333V28.3333C26.6667 29.6087 26.1795 30.8359 25.3045 31.7638C24.4296 32.6917 23.2332 33.2502 21.96 33.325L21.6667 33.3333H5C3.72465 33.3334 2.49748 32.8461 1.56957 31.9712C0.641655 31.0963 0.0831541 29.8998 0.00833353 28.6267L7.76741e-09 28.3333V5C-7.10362e-05 3.72465 0.487209 2.49748 1.36214 1.56957C2.23707 0.641655 3.43351 0.0831541 4.70667 0.00833352L5 0H13.3333ZM18.3317 1.665L25 8.33333H18.3333L18.3317 1.665Z"
                    fill="#BB8DFE"
                  />
                </svg>
              </div>

              <div className="mcv-upload-text">
                <div className="mcv-upload-title">{t.uploadTitle}</div>
                <div className="mcv-upload-subtitle">{t.uploadSubtitle}</div>
              </div>
            </div>
          </div>

          {/* Chip fichier (en dessous, à gauche) */}
          {selectedFile && (
            <div className="mcv-file-chip" onClick={(e) => e.stopPropagation()}>
              <div className="mcv-file-chip-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M3.59961 3.6C3.59961 2.64522 3.97889 1.72955 4.65402 1.05442C5.32916 0.379285 6.24483 0 7.19961 0L21.5996 0L32.3996 10.8V32.4C32.3996 33.3548 32.0203 34.2705 31.3452 34.9456C30.6701 35.6207 29.7544 36 28.7996 36H7.19961C6.24483 36 5.32916 35.6207 4.65402 34.9456C3.97889 34.2705 3.59961 33.3548 3.59961 32.4V3.6Z"
                    fill="#D92D20"
                  />
                  <path
                    opacity="0.3"
                    d="M21.5996 0L32.3996 10.8H25.1996C24.2448 10.8 23.3292 10.4207 22.654 9.74558C21.9789 9.07045 21.5996 8.15478 21.5996 7.2V0Z"
                    fill="white"
                  />
                </svg>
              </div>

              <div className="mcv-file-chip-meta">
                <div className="mcv-file-chip-name">{selectedFile.name}</div>
                <div className="mcv-file-chip-size">{formatFileSize(selectedFile.size)}</div>
              </div>

              <button className="mcv-file-chip-delete" type="button" onClick={handleDelete} aria-label={t.deleteLabel}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path
                    d="M19 7L18.1327 19.1425C18.0579 20.1891 17.187 21 16.1378 21H7.86224C6.81296 21 5.94208 20.1891 5.86732 19.1425L5 7M10 11V17M14 11V17M15 7V4C15 3.44772 14.5523 3 14 3H10C9.44772 3 9 3.44772 9 4V7M4 7H20"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          )}

          {error && <div className="mcv-error-text">{error}</div>}

          {/* Footer controls */}
          <div className="mcv-controls-footer">
            <div className="mcv-slider-group">
              <div className="mcv-slider-text">
                <div className="mcv-slider-label">{t.sliderLabel}</div>
                <div className="mcv-slider-description">{t.sliderDescription.replace("{count}", String(topN))}</div>
              </div>

              <div className="mcv-slider-stack" onClick={(e) => e.stopPropagation()}>
                <div className="mcv-slider-badge" style={{ left: `calc(${percentage}% - 10px)` }}>
                  {topN}
                </div>
                <input
                  type="range"
                  min={MIN_OFFERS}
                  max={MAX_OFFERS}
                  value={topN}
                  onChange={(e) => setTopN(Number(e.target.value))}
                  className="mcv-custom-range"
                  style={{ background: getSliderBackground() }}
                />
              </div>
            </div>

            <button
              className={`mcv-analyze-btn ${selectedFile ? "active" : ""} ${loading ? "loading" : ""}`}
              onClick={handleMatch}
              disabled={!selectedFile || loading}
              type="button"
            >
              {loading && <div className="mcv-loader" />}
              <span>{loading ? t.analyzing : t.startAnalysis}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MatchCV;
