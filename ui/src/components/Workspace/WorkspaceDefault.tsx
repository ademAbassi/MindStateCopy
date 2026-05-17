import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import keycloak from "../../auth/keycloak";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { createWorkspace } from "../../api/workspaces";
import { getUser, updateOwnProfile, uploadUserImage } from "../../api/users";
import "./WorkspaceDefault.css";

interface WorkspaceIn {
  name: string;
  description?: string;
  user_id: string;
  default?: boolean;
}

const WORKSPACE_CREATE_PENDING_SESSION_KEY = "mindstate:workspace-create-pending";

const translations = {
  Français: {
    connectedAs: "Connecté en tant que",
    logout: "Se déconnecter",
    step1Eyebrow: "Étape 1 sur 2",
    step2Eyebrow: "Étape 2 sur 2",
    step1Title: "Complétez votre profil",
    step1Subtitle: "Quelques informations pour personnaliser votre expérience. Les champs facultatifs peuvent être remplis plus tard.",
    step2Title: "Créez votre premier espace",
    step2Subtitle: "Un espace de travail pour structurer vos agents et démarrer l'automatisation.",
    firstNameLabel: "Prénom",
    firstNamePlaceholder: "John",
    lastNameLabel: "Nom",
    lastNamePlaceholder: "Smith",
    phoneLabel: "Téléphone",
    phoneOptional: "facultatif",
    phonePlaceholder: "+216 12 345 678",
    jobTitleLabel: "Poste / Fonction",
    jobTitleOptional: "facultatif",
    jobTitlePlaceholder: "Directeur Marketing",
    photoLabel: "Photo de profil",
    photoOptional: "facultatif",
    photoHint: "PNG ou JPG, max 4 Mo",
    photoChange: "Changer",
    photoRemove: "Retirer",
    photoChoose: "Choisir une photo",
    workspaceNameLabel: "Nom de l'espace de travail",
    workspaceNamePlaceholder: "Ex : Marketing 2026",
    workspaceDescLabel: "Description",
    workspaceDescOptional: "facultatif",
    workspaceDescPlaceholder: "Décrivez brièvement l'objectif de cet espace…",
    continue: "Continuer",
    saving: "Enregistrement…",
    back: "Retour",
    create: "Créer mon espace",
    creating: "Création…",
    unauthenticated: "Utilisateur non authentifié.",
    nameRequired: "Le prénom et le nom sont obligatoires.",
    workspaceNameRequired: "Le nom de l'espace est obligatoire.",
    photoTooLarge: "Image trop volumineuse (4 Mo max).",
    photoBadType: "Format invalide. Utilisez PNG ou JPG.",
    profileError: "Impossible d'enregistrer le profil.",
    workspaceError: "Erreur lors de la création de l'espace.",
  },
  English: {
    connectedAs: "Signed in as",
    logout: "Log out",
    step1Eyebrow: "Step 1 of 2",
    step2Eyebrow: "Step 2 of 2",
    step1Title: "Complete your profile",
    step1Subtitle: "A few details to personalize your experience. Optional fields can be filled later.",
    step2Title: "Create your first workspace",
    step2Subtitle: "A workspace to structure your agents and start automation.",
    firstNameLabel: "First name",
    firstNamePlaceholder: "John",
    lastNameLabel: "Last name",
    lastNamePlaceholder: "Smith",
    phoneLabel: "Phone",
    phoneOptional: "optional",
    phonePlaceholder: "+216 12 345 678",
    jobTitleLabel: "Job title",
    jobTitleOptional: "optional",
    jobTitlePlaceholder: "Marketing Director",
    photoLabel: "Profile picture",
    photoOptional: "optional",
    photoHint: "PNG or JPG, 4 MB max",
    photoChange: "Change",
    photoRemove: "Remove",
    photoChoose: "Choose a picture",
    workspaceNameLabel: "Workspace name",
    workspaceNamePlaceholder: "e.g. Marketing 2026",
    workspaceDescLabel: "Description",
    workspaceDescOptional: "optional",
    workspaceDescPlaceholder: "Briefly describe the purpose of this workspace…",
    continue: "Continue",
    saving: "Saving…",
    back: "Back",
    create: "Create my workspace",
    creating: "Creating…",
    unauthenticated: "User not authenticated.",
    nameRequired: "First name and last name are required.",
    workspaceNameRequired: "Workspace name is required.",
    photoTooLarge: "Image too large (4 MB max).",
    photoBadType: "Invalid format. Use PNG or JPG.",
    profileError: "Could not save profile.",
    workspaceError: "Could not create workspace.",
  },
  Español: {
    connectedAs: "Conectado como",
    logout: "Cerrar sesión",
    step1Eyebrow: "Paso 1 de 2",
    step2Eyebrow: "Paso 2 de 2",
    step1Title: "Completa tu perfil",
    step1Subtitle: "Algunos datos para personalizar tu experiencia. Los campos opcionales pueden completarse luego.",
    step2Title: "Crea tu primer espacio",
    step2Subtitle: "Un espacio de trabajo para estructurar tus agentes y empezar la automatización.",
    firstNameLabel: "Nombre",
    firstNamePlaceholder: "John",
    lastNameLabel: "Apellido",
    lastNamePlaceholder: "Smith",
    phoneLabel: "Teléfono",
    phoneOptional: "opcional",
    phonePlaceholder: "+216 12 345 678",
    jobTitleLabel: "Puesto",
    jobTitleOptional: "opcional",
    jobTitlePlaceholder: "Director de Marketing",
    photoLabel: "Foto de perfil",
    photoOptional: "opcional",
    photoHint: "PNG o JPG, 4 MB máx",
    photoChange: "Cambiar",
    photoRemove: "Eliminar",
    photoChoose: "Elegir una foto",
    workspaceNameLabel: "Nombre del espacio",
    workspaceNamePlaceholder: "Ej.: Marketing 2026",
    workspaceDescLabel: "Descripción",
    workspaceDescOptional: "opcional",
    workspaceDescPlaceholder: "Describe brevemente el propósito de este espacio…",
    continue: "Continuar",
    saving: "Guardando…",
    back: "Atrás",
    create: "Crear mi espacio",
    creating: "Creando…",
    unauthenticated: "Usuario no autenticado.",
    nameRequired: "Nombre y apellido son obligatorios.",
    workspaceNameRequired: "El nombre del espacio es obligatorio.",
    photoTooLarge: "Imagen demasiado grande (4 MB máx).",
    photoBadType: "Formato inválido. Use PNG o JPG.",
    profileError: "No se pudo guardar el perfil.",
    workspaceError: "No se pudo crear el espacio.",
  },
  Deutsch: {
    connectedAs: "Angemeldet als",
    logout: "Abmelden",
    step1Eyebrow: "Schritt 1 von 2",
    step2Eyebrow: "Schritt 2 von 2",
    step1Title: "Profil vervollständigen",
    step1Subtitle: "Einige Angaben, um Ihre Erfahrung anzupassen. Optionale Felder können später ausgefüllt werden.",
    step2Title: "Ersten Arbeitsbereich erstellen",
    step2Subtitle: "Ein Arbeitsbereich, um Ihre Agenten zu strukturieren und die Automatisierung zu starten.",
    firstNameLabel: "Vorname",
    firstNamePlaceholder: "John",
    lastNameLabel: "Nachname",
    lastNamePlaceholder: "Smith",
    phoneLabel: "Telefon",
    phoneOptional: "optional",
    phonePlaceholder: "+216 12 345 678",
    jobTitleLabel: "Position",
    jobTitleOptional: "optional",
    jobTitlePlaceholder: "Marketingleiter",
    photoLabel: "Profilbild",
    photoOptional: "optional",
    photoHint: "PNG oder JPG, max. 4 MB",
    photoChange: "Ändern",
    photoRemove: "Entfernen",
    photoChoose: "Foto auswählen",
    workspaceNameLabel: "Name des Arbeitsbereichs",
    workspaceNamePlaceholder: "z. B. Marketing 2026",
    workspaceDescLabel: "Beschreibung",
    workspaceDescOptional: "optional",
    workspaceDescPlaceholder: "Beschreiben Sie kurz den Zweck dieses Arbeitsbereichs…",
    continue: "Weiter",
    saving: "Speichern…",
    back: "Zurück",
    create: "Arbeitsbereich erstellen",
    creating: "Wird erstellt…",
    unauthenticated: "Benutzer nicht authentifiziert.",
    nameRequired: "Vor- und Nachname sind erforderlich.",
    workspaceNameRequired: "Name des Arbeitsbereichs ist erforderlich.",
    photoTooLarge: "Bild zu groß (max. 4 MB).",
    photoBadType: "Ungültiges Format. PNG oder JPG verwenden.",
    profileError: "Profil konnte nicht gespeichert werden.",
    workspaceError: "Arbeitsbereich konnte nicht erstellt werden.",
  },
} as const;

type Lang = keyof typeof translations;

const WorkspaceDefault: React.FC = () => {
  const { userId, email, isAuthenticated } = useKeycloakUser();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentLanguage, setCurrentLanguage] = useState<Lang>(() => {
    return (localStorage.getItem("selectedLanguage") as Lang) || "Français";
  });
  const t = useMemo(
    () => translations[currentLanguage] || translations.Français,
    [currentLanguage]
  );

  // Step wizard
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 — profile
  const [profile, setProfile] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    jobTitle: "",
  });
  const [profileImage, setProfileImage] = useState<File | null>(null);
  const [profileImagePreview, setProfileImagePreview] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Step 2 — workspace
  const [workspace, setWorkspace] = useState({ name: "", description: "" });
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);

  const [error, setError] = useState<string | null>(null);

  // Sync language with localStorage changes
  useEffect(() => {
    const interval = setInterval(() => {
      const lang = (localStorage.getItem("selectedLanguage") as Lang) || "Français";
      if (lang !== currentLanguage) setCurrentLanguage(lang);
    }, 500);
    return () => clearInterval(interval);
  }, [currentLanguage]);

  // Prefill profile from existing user data (firstName/lastName come from Keycloak registration)
  useEffect(() => {
    if (!userId) return;
    getUser(userId)
      .then((u: any) => {
        setProfile({
          firstName: u?.first_name || "",
          lastName: u?.last_name || "",
          phone: u?.phone || "",
          jobTitle: u?.job_title || "",
        });
        if (u?.profile_image_url) {
          setProfileImagePreview(u.profile_image_url);
        }
      })
      .catch(() => {});
  }, [userId]);

  const handleLogout = () => keycloak.logout();

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
      setError(t.photoBadType);
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(t.photoTooLarge);
      return;
    }
    setError(null);
    setProfileImage(file);
    const reader = new FileReader();
    reader.onload = (ev) => setProfileImagePreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handlePhotoRemove = () => {
    setProfileImage(null);
    setProfileImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const goToWorkspaceStep = async () => {
    if (!userId) {
      setError(t.unauthenticated);
      return;
    }
    if (!profile.firstName.trim() || !profile.lastName.trim()) {
      setError(t.nameRequired);
      return;
    }

    setSavingProfile(true);
    setError(null);
    try {
      await updateOwnProfile(userId, {
        first_name: profile.firstName.trim(),
        last_name: profile.lastName.trim(),
        phone: profile.phone.trim() || undefined,
        job_title: profile.jobTitle.trim() || undefined,
      } as any);
      if (profileImage) {
        await uploadUserImage(userId, profileImage);
      }
      setStep(2);
    } catch (err) {
      console.error("[onboarding] profile save error:", err);
      setError(t.profileError);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      setError(t.unauthenticated);
      return;
    }
    if (!workspace.name.trim()) {
      setError(t.workspaceNameRequired);
      return;
    }

    setCreatingWorkspace(true);
    setError(null);
    try {
      try {
        sessionStorage.setItem(WORKSPACE_CREATE_PENDING_SESSION_KEY, "1");
      } catch {
        // ignore
      }
      const payload: WorkspaceIn = {
        name: workspace.name.trim(),
        description: workspace.description.trim() || undefined,
        user_id: userId,
        default: true,
      };
      await createWorkspace(payload);
      navigate("/home", { replace: true });
    } catch (err) {
      try {
        sessionStorage.removeItem(WORKSPACE_CREATE_PENDING_SESSION_KEY);
      } catch {
        // ignore
      }
      console.error("[onboarding] workspace create error:", err);
      setError(t.workspaceError);
    } finally {
      setCreatingWorkspace(false);
    }
  };

  const initials = useMemo(() => {
    const a = (profile.firstName?.[0] || "").toUpperCase();
    const b = (profile.lastName?.[0] || "").toUpperCase();
    return (a + b) || (email?.[0]?.toUpperCase() ?? "?");
  }, [profile.firstName, profile.lastName, email]);

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="onb-page">
      <div className="onb-bg" aria-hidden="true" />

      <header className="onb-top">
        <div className="onb-brand">
          <span className="onb-brand-mark">Intelligo<em>!</em></span>
          <span className="onb-brand-sub">by Mindstate AI</span>
        </div>
        <div className="onb-account">
          <div className="onb-account-info">
            <span className="onb-account-label">{t.connectedAs}</span>
            <span className="onb-account-email">{email}</span>
          </div>
          <button type="button" className="onb-logout" onClick={handleLogout}>
            {t.logout}
          </button>
        </div>
      </header>

      <main className="onb-main">
        <section className="onb-card">
          <div className="onb-stepper" aria-label={step === 1 ? t.step1Eyebrow : t.step2Eyebrow}>
            <div className={`onb-step ${step >= 1 ? "is-active" : ""} ${step > 1 ? "is-done" : ""}`}>
              <span className="onb-step-num">1</span>
              <span className="onb-step-label">{t.step1Title}</span>
            </div>
            <div className={`onb-step-bar ${step > 1 ? "is-done" : ""}`} />
            <div className={`onb-step ${step >= 2 ? "is-active" : ""}`}>
              <span className="onb-step-num">2</span>
              <span className="onb-step-label">{t.step2Title}</span>
            </div>
          </div>

          {step === 1 ? (
            <>
              <div className="onb-header">
                <span className="onb-eyebrow">{t.step1Eyebrow}</span>
                <h1>{t.step1Title}</h1>
                <p>{t.step1Subtitle}</p>
              </div>

              <form
                className="onb-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  goToWorkspaceStep();
                }}
              >
                <div className="onb-row">
                  <label className="onb-field">
                    <span className="onb-label">{t.firstNameLabel}</span>
                    <input
                      type="text"
                      value={profile.firstName}
                      onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                      placeholder={t.firstNamePlaceholder}
                      autoComplete="given-name"
                      required
                    />
                  </label>
                  <label className="onb-field">
                    <span className="onb-label">{t.lastNameLabel}</span>
                    <input
                      type="text"
                      value={profile.lastName}
                      onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                      placeholder={t.lastNamePlaceholder}
                      autoComplete="family-name"
                      required
                    />
                  </label>
                </div>

                <label className="onb-field">
                  <span className="onb-label">
                    {t.phoneLabel} <em className="onb-opt">· {t.phoneOptional}</em>
                  </span>
                  <input
                    type="tel"
                    value={profile.phone}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    placeholder={t.phonePlaceholder}
                    autoComplete="tel"
                  />
                </label>

                <label className="onb-field">
                  <span className="onb-label">
                    {t.jobTitleLabel} <em className="onb-opt">· {t.jobTitleOptional}</em>
                  </span>
                  <input
                    type="text"
                    value={profile.jobTitle}
                    onChange={(e) => setProfile({ ...profile, jobTitle: e.target.value })}
                    placeholder={t.jobTitlePlaceholder}
                    autoComplete="organization-title"
                  />
                </label>

                <div className="onb-field">
                  <span className="onb-label">
                    {t.photoLabel} <em className="onb-opt">· {t.photoOptional}</em>
                  </span>
                  <div className="onb-photo">
                    <div className="onb-photo-avatar" aria-hidden="true">
                      {profileImagePreview ? (
                        <img src={profileImagePreview} alt="" />
                      ) : (
                        <span>{initials}</span>
                      )}
                    </div>
                    <div className="onb-photo-actions">
                      <button
                        type="button"
                        className="onb-photo-btn"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {profileImagePreview ? t.photoChange : t.photoChoose}
                      </button>
                      {profileImagePreview && (
                        <button type="button" className="onb-photo-btn ghost" onClick={handlePhotoRemove}>
                          {t.photoRemove}
                        </button>
                      )}
                      <span className="onb-photo-hint">{t.photoHint}</span>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      style={{ display: "none" }}
                      onChange={handlePhotoPick}
                    />
                  </div>
                </div>

                {error && <div className="onb-error">{error}</div>}

                <button type="submit" className="onb-submit" disabled={savingProfile}>
                  {savingProfile ? t.saving : `${t.continue} →`}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="onb-header">
                <span className="onb-eyebrow">{t.step2Eyebrow}</span>
                <h1>{t.step2Title}</h1>
                <p>{t.step2Subtitle}</p>
              </div>

              <form className="onb-form" onSubmit={handleSubmitWorkspace}>
                <label className="onb-field">
                  <span className="onb-label">{t.workspaceNameLabel}</span>
                  <input
                    type="text"
                    value={workspace.name}
                    onChange={(e) => setWorkspace({ ...workspace, name: e.target.value })}
                    placeholder={t.workspaceNamePlaceholder}
                    autoFocus
                    required
                  />
                </label>

                <label className="onb-field">
                  <span className="onb-label">
                    {t.workspaceDescLabel} <em className="onb-opt">· {t.workspaceDescOptional}</em>
                  </span>
                  <textarea
                    rows={3}
                    value={workspace.description}
                    onChange={(e) => setWorkspace({ ...workspace, description: e.target.value })}
                    placeholder={t.workspaceDescPlaceholder}
                  />
                </label>

                {error && <div className="onb-error">{error}</div>}

                <div className="onb-actions">
                  <button
                    type="button"
                    className="onb-back"
                    onClick={() => {
                      setError(null);
                      setStep(1);
                    }}
                    disabled={creatingWorkspace}
                  >
                    ← {t.back}
                  </button>
                  <button type="submit" className="onb-submit" disabled={creatingWorkspace}>
                    {creatingWorkspace ? t.creating : t.create}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
};

export default WorkspaceDefault;
