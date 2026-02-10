import React, { useEffect, useMemo, useState } from "react";
import { CVDetail } from "./types";
import './CvDetailsCard.css';
import { downloadCV } from '../../../api/recruiter/cv';

type CVDetailsModalProps = {
    open: boolean;
    cv: CVDetail | null;
    onClose: () => void;
    onDelete?: (cvId: number) => void;
    onDownload?: (cv: CVDetail) => void;
};

type NormalizedLang = { label: string; level?: string };

const parseLangString = (input: string): NormalizedLang => {
    const s = (input ?? "").trim();
    if (!s) return { label: "-" };

    // Capture "Langue (Niveau)" uniquement si les parenthèses sont à la fin
    const m = s.match(/^(.*?)\s*\((.+)\)\s*$/);
    if (m) {
        const label = m[1].trim();
        const level = m[2].trim();
        return { label: label || s, level: level || undefined };
    }

    return { label: s };
};

const normalizeLangues = (v: any): NormalizedLang[] => {
    const arr = toArray(v);
    if (Array.isArray(v) && v.some((x) => typeof x === "object" && x !== null)) {
        return v
            .map((x: any) => {
                const raw =
                    x?.name ??
                    x?.langue ??
                    x?.language ??
                    x?.label ??
                    (typeof x === "string" ? x : "");

                const fromRaw = typeof raw === "string" ? parseLangString(raw) : { label: "-" };

                const level =
                    x?.niveau ?? x?.level ?? x?.proficiency ?? x?.grade ?? fromRaw.level;

                return {
                    label: fromRaw.label,
                    level: typeof level === "string" ? level.trim() : level,
                };
            })
            .filter((x) => x.label && x.label !== "-");
    }


    return arr.map(parseLangString).filter((x) => x.label && x.label !== "-");
};


const safeText = (v: any, fallback = "-") => {
    if (v === null || v === undefined || v === "") return fallback;
    return String(v);
};

const toArray = (v: any): string[] => {
    if (!v) return [];
    if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean);
    if (typeof v === "string") {
        return v.split(",").map((s) => s.trim()).filter(Boolean);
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

const extractYear = (v: any): string => {
    if (v === null || v === undefined || v === "") return "";
    const s = String(v);
    const m = s.match(/\b(19|20)\d{2}\b/);
    return m ? m[0] : "";
};

const isCertificationItem = (ed: any) => {
    if (!ed || typeof ed !== "object") return false;
    return Boolean(ed.certificat || ed.certificate || ed.certification);
};

const getEducationYear = (ed: any): string => {
    if (!ed) return "";
    if (typeof ed === "string") return extractYear(ed);

    const candidates = [
        ed.annee_obtention,
        ed["année_obtention"],
        ed.annee,
        ed["année"],
        ed.year,
        ed.graduation_year,
        ed.obtained_year,
        ed.date_obtention,
        ed.obtained_at,
        ed.date,
        ed.period,
        ed.duration,
    ].filter(Boolean);

    for (const c of candidates) {
        const y = extractYear(c);
        if (y) return y;
    }

    const fallbackText = `${ed.title ?? ""} ${ed.name ?? ""} ${ed.description ?? ""}`;
    return extractYear(fallbackText);
};


export const CVDetailsModal: React.FC<CVDetailsModalProps> = ({
                                                                  open,
                                                                  cv,
                                                                  onClose,
                                                                  onDelete,
                                                                  onDownload,
                                                              }) => {
    const [tab, setTab] = useState<"competences" | "experiences" | "education" | "langues">("competences");
    const [openExpIndexes, setOpenExpIndexes] = useState<number[]>([]);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const toggleExperience = (idx: number) => {
        setOpenExpIndexes((prev) =>
            prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
        );
    };

    const isExperienceOpen = (idx: number) => openExpIndexes.includes(idx);
    useEffect(() => {
        if (tab !== "experiences") setOpenExpIndexes([]);
    }, [tab]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    useEffect(() => {
        if (open) setTab("competences");
    }, [open]);

    const cvId = (cv as any)?.id as number | undefined;

    const candidateName =
        (cv as any)?.candidate_name ??
        (cv as any)?.full_name ??
        (cv as any)?.name ??
        (cv as any)?.nom ??
        (typeof (cv as any)?.raw_text === "string" ? (cv as any).raw_text.split("\n")[0]?.trim() : null) ??
        "—";

    const domaine =
        (cv as any)?.category_global ??
        (cv as any)?.domaine ??
        (cv as any)?.domain ??
        "-";

    const position =
        (cv as any)?.category_specific ??
        (cv as any)?.position ??
        (cv as any)?.job_title ??
        "-";

    const seniorite =
        (cv as any)?.seniorite ??
        (cv as any)?.seniority ??
        "-";

    const experience =
        (cv as any)?.experience ??
        (cv as any)?.annee_experience ??
        (cv as any)?.years_experience ??
        "-";

    const lastActivity =
        (cv as any)?.last_activity ??
        (cv as any)?.derniere_activite ??
        (cv as any)?.lastActivity ??
        "";

    const stackPrincipal =
        toArray((cv as any)?.stack_principal) ||
        toArray((cv as any)?.main_stack);

    const fileName =
        (cv as any)?.filename ??
        (cv as any)?.fileName ??
        (cv as any)?.nom ??
        (typeof (cv as any)?.file_path === "string" ? (cv as any).file_path.split("/").pop() : null) ??
        "CV.pdf";


    const fileSize =
        (cv as any)?.file_size ??
        (cv as any)?.size ??
        "";

    const createdAt =
        (cv as any)?.created_at ??
        (cv as any)?.createdAt ??
        (cv as any)?.ajouteLe ??
        "";


    const skillsKey =
        toArray((cv as any)?.competences_principales) ||
        toArray((cv as any)?.competences_cles) ||
        toArray((cv as any)?.key_skills) ||
        toArray((cv as any)?.skills);

    const skillsPlus =
        toArray((cv as any)?.competences_peripheriques) ||
        toArray((cv as any)?.competences_complementaires) ||
        toArray((cv as any)?.additional_skills);

    const experiences = (cv as any)?.experiences_precedentes ?? (cv as any)?.experiences ?? [];
    const education =
        (cv as any)?.diplomes_formations_certificats ??
        (cv as any)?.education ??
        (cv as any)?.certifications ??
        [];

    const langues = (cv as any)?.languages ?? (cv as any)?.langues ?? [];

    const languesRaw = (cv as any)?.languages ?? (cv as any)?.langues ?? [];
    const normalizedLangues = useMemo(() => normalizeLangues(languesRaw), [languesRaw]);


    const secteursExperience =
        toArray((cv as any)?.secteur_experience) ||
        toArray((cv as any)?.secteurs_experience) ||
        toArray((cv as any)?.experience_sectors) ||
        [];

    const headerTitle = useMemo(
        () => `Détails de CV : ${safeText(candidateName, "—")}`,
        [candidateName]
    );

    const normalizedEducation = useMemo(() => {
        if (!Array.isArray(education)) return [];

        return education.map((ed: any) => {
            if (typeof ed === "string") {
                const year = extractYear(ed) || "-";
                return { isCert: false, title: ed, year, establishment: "" };
            }

            const isCert = isCertificationItem(ed);

            const title =
                ed?.diplome ??
                ed?.degree ??
                ed?.formation ??
                ed?.certificat ??
                ed?.certificate ??
                ed?.certification ??
                ed?.title ??
                ed?.name ??
                "Élément";

            const year = getEducationYear(ed) || "-";

            const establishment =
                !isCert
                    ? safeText(
                        ed?.etablissement ??
                        ed?.établissement ??
                        ed?.school ??
                        ed?.institution ??
                        ed?.university ??
                        ed?.ecole ??
                        ed?.organisation,
                        ""
                    )
                    : "";

            return { isCert, title, year, establishment };
        });
    }, [education]);


    if (!open || !cv) return null;

    return (
        <div className="cvdetails-overlay" onClick={onClose} role="dialog" aria-modal="true">
            {showDeleteConfirm && (
                <div
                    className="modal-overlay"
                    role="dialog"
                    aria-modal="true"
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) {
                            if (!isDeleting) setShowDeleteConfirm(false);
                        }
                    }}
                    style={{ zIndex: 1100 }}
                >
                    <div className="modal-card modal-card--bulk" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="modal-icon" aria-hidden="true">
                            <div className="warning-badge">!</div>
                        </div>
                        <div className="modal-title">
                            Supprimer ce CV ?
                        </div>
                        <div className="modal-description">
                            Cette action est irréversible et effacera définitivement toutes les analyses
                            et profils associés à ce fichier.
                        </div>
                        <div className="modal-actions">
                            <button
                                className="modal-btn modal-btn-cancel"
                                onClick={() => !isDeleting && setShowDeleteConfirm(false)}
                                disabled={isDeleting}
                            >
                                Annuler
                            </button>
                            <button
                                className="modal-btn modal-btn-confirm"
                                onClick={() => {
                                    if (cvId) {
                                        setIsDeleting(true);
                                        onDelete?.(cvId);
                                    }
                                }}
                                disabled={isDeleting}
                            >
                                {isDeleting ? 'Suppression...' : 'Oui, Supprimer'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <div className="cvdetails-modal" onClick={(e) => e.stopPropagation()}>
                <div className="cvdetails-header">
                    <div className="cvdetails-title">{headerTitle}</div>

                    <div className="cvdetails-header-actions">
                        <button
                            className="cvdetails-icon-btn cvdetails-icon-btn-danger"
                            title="Supprimer"
                            onClick={() => cvId && setShowDeleteConfirm(true)}
                            disabled={!cvId || isDeleting}
                            type="button"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M3 6h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                <path d="M8 6V4h8v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                                      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                <path d="M10 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                <path d="M14 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                            </svg>
                        </button>

                        <button className="cvdetails-icon-btn" title="Fermer" onClick={onClose} type="button">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                <path d="M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                            </svg>
                        </button>
                    </div>
                </div>

                <div className="cvdetails-body">
                    <div className="cvdetails-card">
                        <div className="cvdetails-card-title">Informations de base</div>

                        <div className="cvdetails-grid4">
                            <div className="cvdetails-field">
                                <div className="cvdetails-label">Domaine</div>
                                <div className="cvdetails-value">{safeText(domaine)}</div>
                            </div>

                            <div className="cvdetails-field">
                                <div className="cvdetails-label">Position</div>
                                <div className="cvdetails-value">{safeText(position)}</div>
                            </div>

                            <div className="cvdetails-field">
                                <div className="cvdetails-label">Séniorité</div>
                                <div className="cvdetails-value">{safeText(seniorite)}</div>
                            </div>

                            <div className="cvdetails-field">
                                <div className="cvdetails-label">Expérience</div>
                                <div className="cvdetails-value">
                                    {typeof experience === "number" ? `${experience} an${experience > 1 ? "s" : ""}` : safeText(experience)}
                                </div>
                            </div>
                        </div>

                        <div className="cvdetails-stack-row">
                            <div className="cvdetails-stack-label">Stack principal</div>
                            <div className="cvdetails-last-activity">
                                {lastActivity ? `Dernière activité: ${safeText(lastActivity)}` : ""}
                            </div>
                        </div>

                        <div className="cvdetails-chips">
                            {(stackPrincipal?.length ? stackPrincipal : skillsKey.slice(0, 8)).map((s, i) => (
                                <span key={`${s}-${i}`} className="cvdetails-chip cvdetails-chip-purple">
                  {s}
                </span>
                            ))}
                            {!stackPrincipal?.length && !skillsKey.length && (
                                <span className="cvdetails-empty">—</span>
                            )}
                        </div>
                    </div>

                    <div className="cvdetails-section-title">Télécharger le CV</div>
                    <div className="cvdetails-download-row">
                        <div className="cvdetails-file">
                            <div className="cvdetails-pdf-icon">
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

                            <div className="cvdetails-file-meta">
                                <div className="cvdetails-file-name">{fileName}</div>
                                <div className="cvdetails-file-size">{fileSize ? safeText(fileSize) : " "}</div>
                            </div>
                        </div>

                        <div className="cvdetails-download-right">
                            <div className="cvdetails-added-at">
                                {createdAt ? `Ajouté le ${formatDateTimeFR(createdAt)}` : ""}
                            </div>

                            <button
                                className="cvdetails-download-btn"
                                type="button"
                                title="Télécharger"
                                onClick={() => cvId && downloadCV(cvId, fileName)}
                                disabled={!cvId}
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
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
                    </div>

                    <div className="cvdetails-tabs">
                        <button
                            className={`cvdetails-tab ${tab === "competences" ? "active" : ""}`}
                            onClick={() => setTab("competences")}
                            type="button"
                        >
                            Compétences
                        </button>
                        <button
                            className={`cvdetails-tab ${tab === "experiences" ? "active" : ""}`}
                            onClick={() => setTab("experiences")}
                            type="button"
                        >
                            Expériences
                        </button>
                        <button
                            className={`cvdetails-tab ${tab === "education" ? "active" : ""}`}
                            onClick={() => setTab("education")}
                            type="button"
                        >
                            Education et certifications
                        </button>
                        <button
                            className={`cvdetails-tab ${tab === "langues" ? "active" : ""}`}
                            onClick={() => setTab("langues")}
                            type="button"
                        >
                            Langages
                        </button>
                    </div>

                    {tab === "competences" && (
                        <div className="cvdetails-tabpanel">
                            <div className="cvdetails-subtitle">Compétences clés</div>
                            <div className="cvdetails-chips cvdetails-chips-gray">
                                {(skillsKey.length ? skillsKey : stackPrincipal).map((s, i) => (
                                    <span key={`${s}-${i}`} className="cvdetails-chip cvdetails-chip-gray">
                    {s}
                  </span>
                                ))}
                                {!skillsKey.length && !stackPrincipal.length && <span className="cvdetails-empty">—</span>}
                            </div>

                            <div className="cvdetails-subtitle" style={{ marginTop: 14 }}>
                                Compétences complémentaires
                            </div>
                            <div className="cvdetails-chips cvdetails-chips-gray">
                                {skillsPlus.map((s, i) => (
                                    <span key={`${s}-${i}`} className="cvdetails-chip cvdetails-chip-gray">
                    {s}
                  </span>
                                ))}
                                {!skillsPlus.length && <span className="cvdetails-empty">—</span>}
                            </div>
                        </div>
                    )}

                    {tab === "experiences" && (
                        <div className="cvdetails-tabpanel">
                            {secteursExperience.length > 0 && (
                                <div className="cvdetails-exp-sectors">
                                    <div className="cvdetails-exp-sectors-label">Secteurs d’expériences:</div>
                                    <div className="cvdetails-exp-sectors-chips">
                                        {secteursExperience.map((s, i) => (
                                            <span key={`${s}-${i}`} className="cvdetails-exp-sector-chip">
              {s}
            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {Array.isArray(experiences) && experiences.length ? (
                                <div className="cvdetails-exp-list">
                                    {experiences.map((ex: any, i: number) => {
                                        const title = safeText(
                                            ex?.poste ?? ex?.position ?? ex?.job_title ?? ex?.title,
                                            "Poste"
                                        );

                                        const company = safeText(
                                            ex?.société ?? ex?.societe ?? ex?.company ?? ex?.entreprise,
                                            ""
                                        );

                                        const duration = safeText(ex?.durée ?? ex?.duree ?? ex?.duration, "");
                                        const sector = safeText(ex?.secteur ?? ex?.sector, "");

                                        const technologies = toArray(ex?.technologies ?? ex?.stack ?? ex?.techs);
                                        const open = isExperienceOpen(i);

                                        return (
                                            <div key={i} className="cvdetails-exp-item">
                                                <button
                                                    type="button"
                                                    className="cvdetails-exp-trigger"
                                                    onClick={() => toggleExperience(i)}
                                                    aria-expanded={open}
                                                >
                                                    <span className="cvdetails-exp-title">{title}</span>

                                                    <span className={`cvdetails-exp-chevron ${open ? "open" : ""}`} aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                        d="M6 9l6 6 6-6"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                  </svg>
                </span>
                                                </button>

                                                {open && (
                                                    <div className="cvdetails-exp-body">
                                                        <div className="cvdetails-exp-meta">
                                                            {duration && (
                                                                <span className="cvdetails-exp-meta-item">
                        <span className="cvdetails-exp-meta-label">Durée:</span>{" "}
                                                                    <span className="cvdetails-exp-meta-value">{duration}</span>
                      </span>
                                                            )}

                                                            {company && (
                                                                <span className="cvdetails-exp-meta-item">
                        <span className="cvdetails-exp-meta-label">Société:</span>{" "}
                                                                    <span className="cvdetails-exp-meta-value">{company}</span>
                      </span>
                                                            )}

                                                            {sector && (
                                                                <span className="cvdetails-exp-meta-item">
                        <span className="cvdetails-exp-meta-label">Secteur:</span>{" "}
                                                                    <span className="cvdetails-exp-meta-value">{sector}</span>
                      </span>
                                                            )}
                                                        </div>

                                                        {technologies.length > 0 && (
                                                            <>
                                                                <div className="cvdetails-exp-tech-label">Technologies</div>

                                                                <div className="cvdetails-chips cvdetails-chips-gray">
                                                                    {technologies.map((t, k) => (
                                                                        <span key={`${t}-${k}`} className="cvdetails-chip cvdetails-chip-gray">
                            {t}
                          </span>
                                                                    ))}
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="cvdetails-empty-block">Aucune expérience disponible.</div>
                            )}
                        </div>
                    )}

                    {tab === "education" && (
                        <div className="cvdetails-tabpanel">
                            {normalizedEducation.length ? (
                                <div className="cvdetails-edu-list">
                                    {normalizedEducation.map((ed, i) => (
                                        <div key={i} className="cvdetails-edu-item">
                                            <div className="cvdetails-edu-title">{safeText(ed.title)}</div>

                                            <div className="cvdetails-edu-meta">
                                                <span className="cvdetails-edu-meta-label">Année:</span>
                                                <span className="cvdetails-edu-meta-value">{ed.year}</span>

                                                {!ed.isCert && ed.establishment ? (
                                                    <>
                                                        <span className="cvdetails-edu-meta-gap" />
                                                        <span className="cvdetails-edu-meta-label">Etablissement:</span>
                                                        <span className="cvdetails-edu-meta-value">{ed.establishment}</span>
                                                    </>
                                                ) : null}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="cvdetails-empty-block">
                                    Aucune information d’éducation/certification.
                                </div>
                            )}
                        </div>
                    )}

                    {tab === "langues" && (
                        <div className="cvdetails-tabpanel">
                            {normalizedLangues.length ? (
                                <div className="cvdetails-lang-list">
                                    {normalizedLangues.map((l, i) => (
                                        <div key={i} className="cvdetails-lang-item">
                                            <span className="cvdetails-lang-name">{safeText(l.label)}</span>
                                            {l.level ? <span className="cvdetails-lang-level">{safeText(l.level)}</span> : null}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="cvdetails-empty-block">Aucune langue renseignée.</div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
export default CVDetailsModal;


