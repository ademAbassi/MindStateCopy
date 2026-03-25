import React, { useEffect, useMemo, useState } from "react";
import { JobDescriptionDetail } from "./types";
import {
  deleteJobDescription,
  downloadJobDescription,
} from "../../../api/recruiter/jobDescription";
import "./JDDetailModal.css";

interface JDDetailModalProps {
  jd: JobDescriptionDetail;
  onClose: () => void;
  onDelete?: () => void;

  onDownload?: (jd: JobDescriptionDetail) => void | Promise<void>;
}

const safeText = (v: any, fallback = "-") => {
  if (v === null || v === undefined || v === "") return fallback;
  return String(v);
};

const toArray = (v: any): string[] => {
  if (!v) return [];
  if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean);
  if (typeof v === "string") {
    return v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const formatDateTimeFR = (v: any) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const JDDetailModal: React.FC<JDDetailModalProps> = ({
  jd,
  onClose,
  onDelete,
  onDownload,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleDeleteClick = () => {
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await deleteJobDescription((jd as any).id);
      setShowDeleteConfirm(false);
      onClose();
      onDelete?.();
    } catch (error) {
      console.error("Error deleting JD:", error);
      alert("Échec de la suppression de l'offre. Veuillez réessayer.");
      setIsDeleting(false);
    }
  };

  const handleCancelDelete = () => {
    if (isDeleting) return;
    setShowDeleteConfirm(false);
  };

  const handleDownload = async () => {
    try {
      setIsDownloading(true);

      // Si le parent fournit onDownload, on l'utilise
      if (onDownload) {
        await Promise.resolve(onDownload(jd));
        return;
      }

      const id = (jd as any)?.id;
      if (!id) {
        alert("Impossible de télécharger : ID manquant.");
        return;
      }

      await downloadJobDescription(id, fileName);
    } catch (error) {
      console.error("Error downloading JD:", error);
      alert("Failed to download Job Description. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  const domaine =
    (jd as any)?.category_global ??
    (jd as any)?.domaine ??
    (jd as any)?.domain ??
    "-";

  const position =
    (jd as any)?.category_specific ??
    (jd as any)?.position ??
    (jd as any)?.job_title ??
    "-";

  const seniorite =
    (jd as any)?.seniorite_souhaitee ??
    (jd as any)?.seniorite_requise ??
    (jd as any)?.required_seniority ??
    (jd as any)?.seniority ??
    "-";

  const stackPrincipal = toArray(
    (jd as any)?.stack_principal ??
      (jd as any)?.main_stack ??
      (jd as any)?.stackPrincipal
  );

  const skillsBase = toArray(
    (jd as any)?.competences_principales ??
      (jd as any)?.competences_base ??
      (jd as any)?.skills_required
  );

  const skillsPlus = toArray(
    (jd as any)?.competences_peripheriques ??
      (jd as any)?.competences_complementaires ??
      (jd as any)?.additional_skills
  );

  const secteurs = toArray(
    (jd as any)?.secteurs_cibles ??
      (jd as any)?.target_sectors ??
      (jd as any)?.sectors
  );

  const fileName =
    (jd as any)?.filename ??
    (jd as any)?.fileName ??
    (typeof (jd as any)?.file_path === "string"
      ? (jd as any).file_path.split("/").pop()
      : null) ??
    "job_description.txt";
  const isTxtFile = fileName.toLowerCase().trim().endsWith(".txt");

  const fileSize = (jd as any)?.file_size ?? (jd as any)?.size ?? "";

  const createdAt = (jd as any)?.created_at ?? (jd as any)?.createdAt ?? "";

  const resourceId = (jd as any)?.resource_id ?? (jd as any)?.resourceId ?? "";

  const title = useMemo(
    () => `Détails de l'offre : ${safeText(position, "—")}`,
    [position]
  );

  const handleCopyId = async () => {
    const v = safeText(resourceId, "");
    if (!v || v === "-") return;
    try {
      await navigator.clipboard.writeText(v);
    } catch {
      // no-op
    }
  };

  return (
    <div className="jddm-overlay" onClick={onClose} role="dialog" aria-modal="true">
      {showDeleteConfirm && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) handleCancelDelete();
          }}
          style={{ zIndex: 1100 }}
        >
          <div className="modal-card modal-card--bulk" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-icon" aria-hidden="true">
              <div className="warning-badge">!</div>
            </div>
            <div className="modal-title">
              Supprimer cette offre ?
            </div>
            <div className="modal-description">
              Cette action est irréversible et effacera définitivement toutes les analyses et correspondances
              associées à cette offre.
            </div>
            <div className="modal-actions">
              <button className="modal-btn modal-btn-cancel" onClick={handleCancelDelete} disabled={isDeleting}>
                Annuler
              </button>
              <button className="modal-btn modal-btn-confirm" onClick={handleConfirmDelete} disabled={isDeleting}>
                {isDeleting ? 'Suppression...' : 'Oui, Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="jddm-panel" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="jddm-header">
          <div className="jddm-title">{title}</div>

          <div className="jddm-header-actions">
            <button
              className="jddm-icon-btn jddm-icon-btn-danger"
              title="Supprimer"
              onClick={handleDeleteClick}
              disabled={isDeleting}
              type="button"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 6h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M8 6V4h8v2"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M10 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M14 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>

            <button className="jddm-icon-btn" title="Fermer" onClick={onClose} type="button">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <div className="jddm-body">
          {/* Card: Informations de base */}
          <div className="jddm-card">
            <div className="jddm-card-title">Informations de base</div>

            <div className="jddm-grid3">
              <div className="jddm-field">
                <div className="jddm-label">Domaine</div>
                <div className="jddm-value">{safeText(domaine)}</div>
              </div>

              <div className="jddm-field">
                <div className="jddm-label">Position</div>
                <div className="jddm-value">{safeText(position)}</div>
              </div>

              <div className="jddm-field">
                <div className="jddm-label">Séniorité requise</div>
                <div className="jddm-value">{safeText(seniorite)}</div>
              </div>
            </div>

            <div className="jddm-row-between">
              <div className="jddm-row-label">Stack principal</div>
            </div>

            <div className="jddm-chips">
              {stackPrincipal.length ? (
                stackPrincipal.map((s, i) => (
                  <span key={`${s}-${i}`} className="jddm-chip jddm-chip-purple">
                    {s}
                  </span>
                ))
              ) : (
                <span className="jddm-empty">—</span>
              )}
            </div>
          </div>

          {/* Card: skills + secteurs */}
          <div className="jddm-card" style={{ marginTop: 12 }}>
            <div className="jddm-section-title">Compétences de base requises</div>
            <div className="jddm-chips jddm-chips-muted">
              {skillsBase.length ? (
                skillsBase.map((s, i) => (
                  <span key={`${s}-${i}`} className="jddm-chip jddm-chip-gray">
                    {s}
                  </span>
                ))
              ) : (
                <span className="jddm-empty">—</span>
              )}
            </div>

            <div className="jddm-section-title" style={{ marginTop: 14 }}>
              Compétences complémentaires requises
            </div>
            <div className="jddm-chips jddm-chips-muted">
              {skillsPlus.length ? (
                skillsPlus.map((s, i) => (
                  <span key={`${s}-${i}`} className="jddm-chip jddm-chip-gray">
                    {s}
                  </span>
                ))
              ) : (
                <span className="jddm-empty">—</span>
              )}
            </div>

            <div className="jddm-section-title" style={{ marginTop: 14 }}>
              Secteurs cibles
            </div>
            <div className="jddm-chips">
              {secteurs.length ? (
                secteurs.map((s, i) => (
                  <span key={`${s}-${i}`} className="jddm-chip jddm-chip-blue">
                    {s}
                  </span>
                ))
              ) : (
                <span className="jddm-empty">—</span>
              )}
            </div>
          </div>

          {/* Download section */}
          <div className="jddm-download-title">Télécharger la description de l'offre</div>

          <div className="jddm-download-box">
            <div className="jddm-download-row">
              <div className="jddm-file">
                {isTxtFile ? (
                  <div className="jddm-txt-icon" aria-hidden="true">
                    <span>TXT</span>
                  </div>
                ) : (
                  <div className="jddm-pdf-icon" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M7 3h7l3 3v15a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z"
                        fill="currentColor"
                        opacity="0.14"
                      />
                      <path
                        d="M14 3v4a2 2 0 0 0 2 2h4"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8 14h8M8 17h6"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                )}

                <div className="jddm-file-meta">
                  <div className="jddm-file-name" title={fileName}>
                    {safeText(fileName, "—")}
                  </div>
                  <div className="jddm-file-size">{fileSize ? safeText(fileSize) : " "}</div>
                </div>
              </div>

              <button
                className="jddm-download-btn"
                type="button"
                title={isDownloading ? "Téléchargement..." : "Télécharger"}
                onClick={handleDownload}
                disabled={isDownloading}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 3v10m0 0 4-4m-4 4-4-4"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="jddm-download-footer">
              <div className="jddm-id-wrap">
                <div className="jddm-id-pill" title={resourceId ? safeText(resourceId) : ""}>
                  <span className="jddm-id-label">ID:</span>{" "}
                  <span className="jddm-id-value">{resourceId ? safeText(resourceId) : "—"}</span>
                </div>

                <button
                  className="jddm-copy-btn"
                  type="button"
                  title="Copier l'ID"
                  onClick={handleCopyId}
                  disabled={!resourceId}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M9 9h10v10H9V9Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>

              <div className="jddm-added-at">
                {createdAt ? `Ajouté le ${formatDateTimeFR(createdAt)}` : ""}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default JDDetailModal;
