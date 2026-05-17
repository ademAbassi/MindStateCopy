import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Brain, Loader2 } from "lucide-react";
import "./profile.css";
import { getUser, updateOwnProfile, uploadUserImage } from "../../api/users";
import { listWorkspaces } from "../../api/workspaces";
import { getLLMs, setDefaultLLM, getUserEffectiveDefault } from "../../api/llms";
import { getProfile, updateProfile, getMicrosoftConnectUrl, getMicrosoftStatus, disconnectMicrosoft } from "../../api/profile";
import { User, Workspace, LLM } from "../../types";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import keycloak from "../../auth/keycloak";

interface Option {
    value: string;
    label: string;
}

export default function ProfilePage() {
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isWorkspaceDropdownOpen, setIsWorkspaceDropdownOpen] = useState(false);
    const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
    const [isLanguageDropdownOpen, setIsLanguageDropdownOpen] = useState(false);
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [showSuccessAlert, setShowSuccessAlert] = useState(false);
    const { userId, roles } = useKeycloakUser();

    const [phone, setPhone] = useState<string>("");
    const [jobTitle, setJobTitle] = useState<string>("");
    const [givenName, setGivenName] = useState<string>("");
    const [familyName, setFamilyName] = useState<string>("");
    const [email, setEmail] = useState<string>("");
    const [defaultModel, setDefaultModel] = useState<string>("");
    const [defaultWorkspaceId, setDefaultWorkspaceId] = useState<string>("");
    const [preferOriginalLanguage, setPreferOriginalLanguage] = useState<boolean>(true);
    const [availableLLMs, setAvailableLLMs] = useState<LLM[]>([]);
    const [workspaces, setWorkspaces] = useState<{ workspaces: Workspace[] }>({ workspaces: [] });
    const [profile, setProfile] = useState<User | null>(null);
    const [selectedLanguage, setSelectedLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Eng";
    });
    const [isChecked, setIsChecked] = useState(true);
    const [locale, setLocale] = useState<string>("fr-FR");
    const [publicIp, setPublicIp] = useState<string>("");

    // Connectors state
    const [connectors, setConnectors] = useState({
        connector_outlook: false,
        connector_teams: false,
        connector_sharepoint: false,
        connector_slack: false,
        connector_github: false,
        connector_google_drive: false,
        connector_gmail: false,
    });

    // Microsoft 365 OAuth state
    const [microsoftConnected, setMicrosoftConnected] = useState(false);
    const [microsoftEmail, setMicrosoftEmail] = useState<string | null>(null);
    const [isConnectingMicrosoft, setIsConnectingMicrosoft] = useState(false);

    const workspaceDropdownRef = useRef<HTMLDivElement>(null);
    const modelDropdownRef = useRef<HTMLDivElement>(null);
    const languageDropdownRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Options de langue
    const languageOptions: Option[] = [
        { value: "fr-FR", label: "Français" },
        { value: "en-US", label: "English (US)" },
        { value: "en-GB", label: "English (UK)" },
        { value: "es-ES", label: "Español" },
        { value: "de-DE", label: "Deutsch" }
    ];

    // Traductions
    const translations = {
        "Eng": {
            pageTitle: "Profile & Settings",
            userInfoTitle: "User information",
            userNameLabel: "User name",
            firstNamePlaceholder: "First name",
            lastNamePlaceholder: "Last name",
            roleLabel: "Role",
            emailLabel: "Email",
            userIdLabel: "User ID",
            copyIdTitle: "Copy ID",
            phoneLabel: "Phone",
            phonePlaceholder: "Phone",
            jobTitleLabel: "Job Title / Function",
            jobTitlePlaceholder: "e.g. CEO, CFO, Sales Director...",
            lastConnectionLabel: "Last connection",
            ipAddressLabel: "IP address",
            defaultPreferencesTitle: "Default preferences",
            languageLabel: "Language",
            defaultModelLabel: "Default AI model",
            defaultWorkspaceLabel: "Default workspace",
            selectWorkspacePlaceholder: "-- Select a workspace --",
            saveChanges: "Save changes",
            saving: "Saving...",
            updateSuccess: "Updated successfully",
            uploadFailed: "Image upload failed.",
            updateFailed: "Update failed.",
            imageTooLarge: "The image is too large. Maximum 5MB.",
            imageInvalid: "Please select a valid image.",
            copySuccess: "ID copied to clipboard!",
            unableToLoadProfile: "Unable to load profile",
            selectModelPlaceholder: "Select a model",
            preferOriginalLanguageLabel: "Keep original language for AI responses",
            logout: "Log Out",
            connectorsTitle: "Connectors",
            connectorsSubtitle: "Select the services you want to connect to your assistant",
            connectorOutlook: "Outlook",
            connectorTeams: "Microsoft Teams",
            connectorSharepoint: "SharePoint",
            connectorSlack: "Slack",
            connectorGithub: "GitHub",
            connectorGoogleDrive: "Google Drive",
            connectorGmail: "Gmail",
        },
        "Français": {
            pageTitle: "Profil et Paramètres",
            userInfoTitle: "Informations d'utilisateur",
            userNameLabel: "Nom de l'utilisateur",
            firstNamePlaceholder: "Prénom",
            lastNamePlaceholder: "Nom",
            roleLabel: "Rôle",
            emailLabel: "Email",
            userIdLabel: "ID de l'utilisateur",
            copyIdTitle: "Copier ID",
            phoneLabel: "Téléphone",
            phonePlaceholder: "Téléphone",
            jobTitleLabel: "Fonction / Titre",
            jobTitlePlaceholder: "ex: CEO, CFO, Directeur Commercial...",
            lastConnectionLabel: "Dernière connexion",
            ipAddressLabel: "Adresse IP",
            defaultPreferencesTitle: "Préférences par défaut",
            languageLabel: "Langue",
            defaultModelLabel: "Modèle d'IA par défaut",
            defaultWorkspaceLabel: "Espace de travail par défaut",
            selectWorkspacePlaceholder: "-- Sélectionner un espace de travail --",
            saveChanges: "Enregistrer les modifications",
            saving: "Sauvegarde...",
            updateSuccess: "Mise à jour avec succès",
            uploadFailed: "L'upload de l'image a échoué.",
            updateFailed: "La mise à jour a échoué.",
            imageTooLarge: "L'image est trop volumineuse. Maximum 5MB.",
            imageInvalid: "Veuillez sélectionner une image valide.",
            copySuccess: "ID copié dans le presse-papier !",
            unableToLoadProfile: "Impossible de charger le profil",
            selectModelPlaceholder: "Sélectionner un modèle",
            preferOriginalLanguageLabel: "Garder la langue d'origine pour les réponses IA",
            logout: "Se déconnecter",
            connectorsTitle: "Connecteurs",
            connectorsSubtitle: "Sélectionnez les services à connecter à votre assistant",
            connectorOutlook: "Outlook",
            connectorTeams: "Microsoft Teams",
            connectorSharepoint: "SharePoint",
            connectorSlack: "Slack",
            connectorGithub: "GitHub",
            connectorGoogleDrive: "Google Drive",
            connectorGmail: "Gmail",
        },
        "Español": {
            pageTitle: "Perfil y configuración",
            userInfoTitle: "Información del usuario",
            userNameLabel: "Nombre del usuario",
            firstNamePlaceholder: "Nombre",
            lastNamePlaceholder: "Apellido",
            roleLabel: "Rol",
            emailLabel: "Correo",
            userIdLabel: "ID de usuario",
            copyIdTitle: "Copiar ID",
            phoneLabel: "Teléfono",
            phonePlaceholder: "Teléfono",
            jobTitleLabel: "Cargo / Función",
            jobTitlePlaceholder: "ej: CEO, CFO, Director Comercial...",
            lastConnectionLabel: "Última conexión",
            ipAddressLabel: "Dirección IP",
            defaultPreferencesTitle: "Preferencias predeterminadas",
            languageLabel: "Idioma",
            defaultModelLabel: "Modelo de IA predeterminado",
            defaultWorkspaceLabel: "Espacio de trabajo predeterminado",
            selectWorkspacePlaceholder: "-- Seleccionar un espacio de trabajo --",
            saveChanges: "Guardar cambios",
            saving: "Guardando...",
            updateSuccess: "Actualizado con éxito",
            uploadFailed: "La carga de la imagen falló.",
            updateFailed: "La actualización falló.",
            imageTooLarge: "La imagen es demasiado grande. Máximo 5MB.",
            imageInvalid: "Seleccione una imagen válida.",
            copySuccess: "¡ID copiado al portapapeles!",
            unableToLoadProfile: "No se pudo cargar el perfil",
            selectModelPlaceholder: "Seleccionar un modelo",
            preferOriginalLanguageLabel: "Mantener el idioma original para las respuestas de IA",
            logout: "Cerrar sesión",
            connectorsTitle: "Conectores",
            connectorsSubtitle: "Seleccione los servicios que desea conectar a su asistente",
            connectorOutlook: "Outlook",
            connectorTeams: "Microsoft Teams",
            connectorSharepoint: "SharePoint",
            connectorSlack: "Slack",
            connectorGithub: "GitHub",
            connectorGoogleDrive: "Google Drive",
            connectorGmail: "Gmail",
        },
        "Deutsch": {
            pageTitle: "Profil und Einstellungen",
            userInfoTitle: "Benutzerinformationen",
            userNameLabel: "Benutzername",
            firstNamePlaceholder: "Vorname",
            lastNamePlaceholder: "Nachname",
            roleLabel: "Rolle",
            emailLabel: "E-Mail",
            userIdLabel: "Benutzer-ID",
            copyIdTitle: "ID kopieren",
            phoneLabel: "Telefon",
            phonePlaceholder: "Telefon",
            jobTitleLabel: "Funktion / Titel",
            jobTitlePlaceholder: "z.B. CEO, CFO, Vertriebsleiter...",
            lastConnectionLabel: "Letzte Verbindung",
            ipAddressLabel: "IP-Adresse",
            defaultPreferencesTitle: "Standardeinstellungen",
            languageLabel: "Sprache",
            defaultModelLabel: "Standard-KI-Modell",
            defaultWorkspaceLabel: "Standard-Arbeitsbereich",
            selectWorkspacePlaceholder: "-- Arbeitsbereich auswählen --",
            saveChanges: "Änderungen speichern",
            saving: "Speichern...",
            updateSuccess: "Erfolgreich aktualisiert",
            uploadFailed: "Bildupload fehlgeschlagen.",
            updateFailed: "Aktualisierung fehlgeschlagen.",
            imageTooLarge: "Das Bild ist zu groß. Maximum 5MB.",
            imageInvalid: "Bitte wählen Sie ein gültiges Bild aus.",
            copySuccess: "ID in die Zwischenablage kopiert!",
            unableToLoadProfile: "Profil konnte nicht geladen werden",
            selectModelPlaceholder: "Modell auswählen",
            preferOriginalLanguageLabel: "Originalsprache der KI-Antworten beibehalten",
            logout: "Abmelden",
            connectorsTitle: "Konnektoren",
            connectorsSubtitle: "Wählen Sie die Dienste aus, die Sie mit Ihrem Assistenten verbinden möchten",
            connectorOutlook: "Outlook",
            connectorTeams: "Microsoft Teams",
            connectorSharepoint: "SharePoint",
            connectorSlack: "Slack",
            connectorGithub: "GitHub",
            connectorGoogleDrive: "Google Drive",
            connectorGmail: "Gmail",
        },
    };

    const t = translations[selectedLanguage as keyof typeof translations] || translations["Eng"];

    useEffect(() => {
        loadProfile();
    }, [userId]);

    useEffect(() => {
        const controller = new AbortController();
        fetch("https://api.ipify.org?format=json", { signal: controller.signal })
            .then(r => r.ok ? r.json() : Promise.reject(r.status))
            .then(d => setPublicIp(d?.ip || ""))
            .catch(() => { /* silent: leave dash placeholder */ });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (workspaceDropdownRef.current && !workspaceDropdownRef.current.contains(event.target as Node)) {
                setIsWorkspaceDropdownOpen(false);
            }
            if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target as Node)) {
                setIsModelDropdownOpen(false);
            }
            if (languageDropdownRef.current && !languageDropdownRef.current.contains(event.target as Node)) {
                setIsLanguageDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (showSuccessAlert) {
            const timer = setTimeout(() => setShowSuccessAlert(false), 3000);
            return () => clearTimeout(timer);
        }
    }, [showSuccessAlert]);

    // Synchroniser la langue avec localStorage
    useEffect(() => {
        const savedLanguage = localStorage.getItem("selectedLanguage");
        if (savedLanguage) {
            setSelectedLanguage(savedLanguage);
        }
    }, []);

    const loadProfile = async () => {
        if (!userId) return;
        try {
            setIsLoading(true);
            const [data, llmsData, defaultLLMData, profileData] = await Promise.all([
                getUser(userId),
                getLLMs(),
                getUserEffectiveDefault(userId).catch(() => ({ model: "", source: "fallback" } as any)),
                getProfile(userId).catch(() => null)
            ]);

            setProfile(data);
            setGivenName(data.first_name ?? "");
            setFamilyName(data.last_name ?? "");
            setEmail(data.email ?? "");
            setPhone(data?.phone || "");
            setJobTitle(data?.job_title || "");
            const llms = llmsData.llms || [];
            setAvailableLLMs(llms);
            // If saved model is no longer in the available list, fall back to first available
            const savedModel = defaultLLMData.model;
            const isKnown = llms.some((m: LLM) => m.id === savedModel);
            setDefaultModel(isKnown ? savedModel : (llms[0]?.id ?? ""));
            setDefaultWorkspaceId(data.default_workspace_id ?? "");

            if (data.profile_image_url) {
                setProfileImage(data.profile_image_url);
            }

            if (profileData) {
                if (profileData.locale) {
                    setLocale(profileData.locale);
                }
                if (profileData.prefer_original_language !== undefined) {
                    setPreferOriginalLanguage(profileData.prefer_original_language);
                    setIsChecked(profileData.prefer_original_language);
                }
                setConnectors({
                    connector_outlook: profileData.connector_outlook || false,
                    connector_teams: profileData.connector_teams || false,
                    connector_sharepoint: profileData.connector_sharepoint || false,
                    connector_slack: profileData.connector_slack || false,
                    connector_github: profileData.connector_github || false,
                    connector_google_drive: profileData.connector_google_drive || false,
                    connector_gmail: profileData.connector_gmail || false,
                });
            }

            // Load Microsoft 365 connection status
            try {
                const msStatus = await getMicrosoftStatus(userId);
                setMicrosoftConnected(msStatus.connected);
                setMicrosoftEmail(msStatus.email || null);
            } catch { /* ignore */ }

            const ws = await listWorkspaces(userId);
            setWorkspaces(ws || { workspaces: [] });
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSave = async () => {
        if (!userId) return;
        try {
            setIsSaving(true);
            if (imageFile) {
                await uploadUserImage(userId, imageFile);
            }
            await updateOwnProfile(userId, {
                first_name: givenName,
                last_name: familyName,
                email: email,
                phone: phone,
                job_title: jobTitle,
                default_workspace_id: defaultWorkspaceId,
            });
            await updateProfile(userId, {
                user_id: userId,
                locale: locale,
                default_workspace_id: defaultWorkspaceId,
                prefer_original_language: isChecked,
                ...connectors,
            });
            // Save default LLM separately — don't let it block the profile save
            if (defaultModel) {
                try {
                    await setDefaultLLM({
                        scope: "user",
                        scope_id: userId,
                        model: defaultModel
                    });
                } catch (llmErr) {
                    console.warn("[ProfilePage] setDefaultLLM failed:", llmErr);
                }
            }
            setShowSuccessAlert(true);
            setImageFile(null);
        } catch (err) {
            console.error(err);
            alert(t.updateFailed);
        } finally {
            setIsSaving(false);
        }
    };

    const handleLanguageSelect = (langValue: string, langLabel: string) => {
        setSelectedLanguage(langLabel);
        setLocale(langValue);
        setIsLanguageDropdownOpen(false);
        localStorage.setItem("selectedLanguage", langLabel);
    };

    const handleLogout = () => {
        console.log("Déconnexion...");
        keycloak.logout();
    };

    const handleMicrosoftConnect = async () => {
        if (!userId) return;
        setIsConnectingMicrosoft(true);
        try {
            const authUrl = await getMicrosoftConnectUrl(userId);
            // Open popup for Microsoft login
            const popup = window.open(authUrl, "microsoft-auth", "width=600,height=700,scrollbars=yes");

            // Listen for message from popup
            const handler = (event: MessageEvent) => {
                if (event.data?.type === 'microsoft-auth') {
                    window.removeEventListener('message', handler);
                    setIsConnectingMicrosoft(false);
                    if (event.data.success) {
                        setMicrosoftConnected(true);
                        setMicrosoftEmail(event.data.email || null);
                        setConnectors(prev => ({
                            ...prev,
                            connector_outlook: true,
                            connector_teams: true,
                            connector_sharepoint: true,
                        }));
                        setShowSuccessAlert(true);
                    }
                }
            };
            window.addEventListener('message', handler);

            // Fallback: poll popup closed
            const pollTimer = setInterval(() => {
                if (popup?.closed) {
                    clearInterval(pollTimer);
                    setIsConnectingMicrosoft(false);
                    // Reload status in case it worked
                    getMicrosoftStatus(userId).then(s => {
                        setMicrosoftConnected(s.connected);
                        setMicrosoftEmail(s.email || null);
                        if (s.connected) {
                            setConnectors(prev => ({
                                ...prev,
                                connector_outlook: true,
                                connector_teams: true,
                                connector_sharepoint: true,
                            }));
                        }
                    }).catch(() => {});
                }
            }, 1000);
        } catch (err) {
            console.error("Microsoft connect error:", err);
            setIsConnectingMicrosoft(false);
        }
    };

    const handleMicrosoftDisconnect = async () => {
        if (!userId) return;
        try {
            await disconnectMicrosoft(userId);
            setMicrosoftConnected(false);
            setMicrosoftEmail(null);
            setConnectors(prev => ({
                ...prev,
                connector_outlook: false,
                connector_teams: false,
                connector_sharepoint: false,
            }));
        } catch (err) {
            console.error("Microsoft disconnect error:", err);
        }
    };

    const getSelectedModelLabel = () => {
        if (!defaultModel) return t.selectModelPlaceholder;
        const model = availableLLMs.find(m => m.id === defaultModel);
        return model?.name || defaultModel;
    };

    const getSelectedWorkspaceLabel = () => {
        if (!defaultWorkspaceId) return t.selectWorkspacePlaceholder;
        const ws = workspaces.workspaces.find(w => w.id === defaultWorkspaceId);
        return ws?.name || defaultWorkspaceId;
    };

    const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                alert(t.imageTooLarge);
                return;
            }
            setImageFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setProfileImage(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const getInitials = () => {
        const first = givenName.charAt(0) || '';
        const last = familyName.charAt(0) || '';
        return (first + last).toUpperCase();
    };

    const formatLastConnection = (iso?: string | null) => {
        if (!iso) return "—";
        try {
            return new Date(iso).toLocaleString();
        } catch {
            return iso;
        }
    };

    const displayName = [givenName, familyName].filter(Boolean).join(" ").trim() || email || "Utilisateur";
    const activeConnectorsCount = Object.values(connectors).filter(Boolean).length;

    if (isLoading) {
        return (
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: "60vh",
                    gap: 12,
                    color: "#64748B",
                }}
            >
                <Loader2
                    size={36}
                    style={{
                        color: "var(--brand-primary, #C43A92)",
                        animation: "spin 0.9s linear infinite",
                    }}
                />
                <span style={{ fontSize: 13, fontWeight: 500 }}>Chargement…</span>
                <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
            </div>
        );
    }

    if (!profile) return <div className="error">Impossible de charger le profil</div>;

    return (
        <div className="profile-container">
            <header className="profile-top-bar">
                <div className="profile-top-brand">
                    <span className="profile-top-brand-mark">Intelligo<em>!</em></span>
                    <span className="profile-top-brand-sub">by Mindstate AI</span>
                </div>
                <div className="profile-top-account">
                    <div className="profile-top-account-info">
                        <span className="profile-top-account-label">
                            {selectedLanguage === "Eng" ? "Signed in as" : selectedLanguage === "De" ? "Angemeldet als" : selectedLanguage === "Es" ? "Conectado como" : "Connecté en tant que"}
                        </span>
                        <span className="profile-top-account-email">{email || ""}</span>
                    </div>
                    <button
                        type="button"
                        className="profile-top-logout"
                        onClick={handleLogout}
                    >
                        {t.logout || "Se déconnecter"}
                    </button>
                </div>
            </header>

            <section className="profile-hero">
                <div className="profile-hero-main">
                    <button
                        type="button"
                        className="profile-hero-avatar"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="Changer la photo de profil"
                    >
                        {profileImage ? (
                            <img src={profileImage} alt="Profile" />
                        ) : (
                            <span>{getInitials() || "U"}</span>
                        )}
                    </button>
                    <div className="profile-hero-copy">
                        <p className="profile-eyebrow">{t.pageTitle}</p>
                        <h1>{displayName}</h1>
                        <div className="profile-hero-meta">
                            <span>{profile.role || "Admin"}</span>
                            {jobTitle && <span>{jobTitle}</span>}
                        </div>
                    </div>
                </div>

                <div className="profile-hero-panel">
                    <div className="profile-stat">
                        <span>Modèle</span>
                        <strong>{getSelectedModelLabel()}</strong>
                    </div>
                    <div className="profile-stat">
                        <span>Workspace</span>
                        <strong>{getSelectedWorkspaceLabel()}</strong>
                    </div>
                    <div className="profile-stat">
                        <span>Connecteurs</span>
                        <strong>{activeConnectorsCount} actifs</strong>
                    </div>
                </div>
            </section>

            {/* Première ligne avec deux cartes */}
            <div className="cards-row">
                {/* Carte 1 - Workspace (à gauche) */}
                <div className="card workspace-card">
                    <div className="card-header profile-card-header">
                        <div>
                            <p className="profile-card-kicker">Préférences</p>
                            <h2>Environnement par défaut</h2>
                        </div>
                    </div>
                    <div className="card-content">
                        {/* Modèle d'IA par défaut */}
                        <div className="field">
                            <div className="field-label">{t.defaultModelLabel}</div>
                            <div className={`dropdown ${isModelDropdownOpen ? "open" : ""}`} ref={modelDropdownRef}>
                                <div
                                    className="dropdown-trigger"
                                    onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
                                >
                                    <span>{getSelectedModelLabel()}</span>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                        <path d="M7 10L12 15L17 10" stroke="#8c8c8c" strokeWidth="2" strokeLinecap="round"/>
                                    </svg>
                                </div>
                                {isModelDropdownOpen && (
                                    <div className="dropdown-menu">
                                        {availableLLMs.map(model => (
                                            <div
                                                key={model.id}
                                                className={`dropdown-item ${defaultModel === model.id ? 'selected' : ''}`}
                                                onClick={() => {
                                                    setDefaultModel(model.id);
                                                    setIsModelDropdownOpen(false);
                                                }}
                                            >
                                                {defaultModel === model.id && (
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="check-icon">
                                                        <path d="M20 6L9 17L4 12" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round"/>
                                                    </svg>
                                                )}
                                                {model.name}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Switch style Windows */}
                        <div className="windows-switch-wrapper">
                            <label className="windows-switch">
                                <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => setIsChecked(e.target.checked)}
                                />
                                <span className="windows-switch-slider"></span>
                            </label>
                            <span className="windows-switch-label">{t.preferOriginalLanguageLabel}</span>
                        </div>

                        {/* Language avec dropdown */}
                        <div className="field">
                            <div className="field-label">{t.languageLabel}</div>
                            <div className={`dropdown ${isLanguageDropdownOpen ? "open" : ""}`} ref={languageDropdownRef}>
                                <div
                                    className="dropdown-trigger"
                                    onClick={() => setIsLanguageDropdownOpen(!isLanguageDropdownOpen)}
                                >
                                    <span>{selectedLanguage}</span>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                        <path d="M7 10L12 15L17 10" stroke="#8c8c8c" strokeWidth="2" strokeLinecap="round"/>
                                    </svg>
                                </div>
                                {isLanguageDropdownOpen && (
                                    <div className="dropdown-menu right-aligned">
                                        {languageOptions.map(lang => (
                                            <div
                                                key={lang.value}
                                                className={`dropdown-item ${locale === lang.value ? 'selected' : ''}`}
                                                onClick={() => handleLanguageSelect(lang.value, lang.label)}
                                            >
                                                {locale === lang.value && (
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="check-icon">
                                                        <path d="M20 6L9 17L4 12" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round"/>
                                                    </svg>
                                                )}
                                                {lang.label}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Espace de travail par défaut - avec icône à côté */}
                        <div className="field">
                            <div className="field-label with-icon">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M20 21C20 19.6044 20 18.9067 19.8278 18.3389C19.44 17.0605 18.4395 16.06 17.1611 15.6722C16.5933 15.5 15.8956 15.5 14.5 15.5H9.5C8.10444 15.5 7.40665 15.5 6.83886 15.6722C5.56045 16.06 4.56004 17.0605 4.17224 18.3389C4 18.9067 4 19.6044 4 21M16.5 7.5C16.5 9.98528 14.4853 12 12 12C9.51472 12 7.5 9.98528 7.5 7.5C7.5 5.01472 9.51472 3 12 3C14.4853 3 16.5 5.01472 16.5 7.5Z" stroke="black" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                                {t.defaultWorkspaceLabel}
                            </div>
                            <div className={`dropdown ${isWorkspaceDropdownOpen ? "open" : ""}`} ref={workspaceDropdownRef}>
                                <div
                                    className="dropdown-trigger"
                                    onClick={() => setIsWorkspaceDropdownOpen(!isWorkspaceDropdownOpen)}
                                >
                                    <span>{getSelectedWorkspaceLabel()}</span>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                        <path d="M7 10L12 15L17 10" stroke="#8c8c8c" strokeWidth="2" strokeLinecap="round"/>
                                    </svg>
                                </div>
                                {isWorkspaceDropdownOpen && (
                                    <div className="dropdown-menu right-aligned">
                                        {workspaces.workspaces.map(ws => (
                                            <div
                                                key={ws.id}
                                                className={`dropdown-item ${defaultWorkspaceId === ws.id ? 'selected' : ''}`}
                                                onClick={() => {
                                                    setDefaultWorkspaceId(ws.id);
                                                    setIsWorkspaceDropdownOpen(false);
                                                }}
                                            >
                                                {defaultWorkspaceId === ws.id && (
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="check-icon">
                                                        <path d="M20 6L9 17L4 12" stroke="var(--brand-primary, #C43A92)" strokeWidth="2" strokeLinecap="round"/>
                                                    </svg>
                                                )}
                                                {ws.name || ws.id}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                    </div>
                </div>

                {/* Carte 2 - User (à droite) */}
                <div className="card user-card">
                    <div className="card-header profile-card-header">
                        <div>
                            <p className="profile-card-kicker">Identité</p>
                            <h2>{t.userInfoTitle}</h2>
                        </div>
                    </div>
                    <div className="card-content">
                        {/* Avatar + Noms/Email */}
                        <div className="user-info-row">
                            <div className="avatar-wrapper" onClick={() => fileInputRef.current?.click()}>
                                {profileImage ? (
                                    <img src={profileImage} alt="Profile" className="avatar-img" />
                                ) : (
                                    <span className="avatar-initials">{getInitials()}</span>
                                )}
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleImageUpload}
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                />
                            </div>
                            <div className="name-email-container">
                                <div className="name-fields">
                                    <span className="name-value">{givenName || t.firstNamePlaceholder} {familyName || t.lastNamePlaceholder}</span>
                                </div>
                                <div className="email-display">
                                    {email || "email@example.com"}
                                </div>
                            </div>
                        </div>

                        {/* Champs éditables - Prénom, Nom, Email */}
                        <div className="editable-fields">
                            <div className="info-row">
                                <div className="info-col">
                                    <div className="field-label">{t.firstNamePlaceholder}</div>
                                    <input
                                        type="text"
                                        className="field-input"
                                        value={givenName}
                                        onChange={e => setGivenName(e.target.value)}
                                        placeholder={t.firstNamePlaceholder}
                                    />
                                </div>
                                <div className="info-col">
                                    <div className="field-label">{t.lastNamePlaceholder}</div>
                                    <input
                                        type="text"
                                        className="field-input"
                                        value={familyName}
                                        onChange={e => setFamilyName(e.target.value)}
                                        placeholder={t.lastNamePlaceholder}
                                    />
                                </div>
                            </div>

                            <div className="info-row">
                                <div className="info-col">
                                    <div className="field-label">{t.emailLabel}</div>
                                    <input
                                        type="email"
                                        className="field-input"
                                        value={email}
                                        onChange={e => setEmail(e.target.value)}
                                        placeholder="email@example.com"
                                    />
                                </div>
                                <div className="info-col">
                                    <div className="field-label">{t.phoneLabel}</div>
                                    <input
                                        type="text"
                                        className="field-input"
                                        value={phone}
                                        onChange={e => setPhone(e.target.value)}
                                        placeholder={t.phonePlaceholder}
                                    />
                                </div>
                            </div>

                            <div className="info-row">
                                <div className="info-col" style={{ flex: 1 }}>
                                    <div className="field-label">{t.jobTitleLabel}</div>
                                    <input
                                        type="text"
                                        className="field-input"
                                        value={jobTitle}
                                        onChange={e => setJobTitle(e.target.value)}
                                        placeholder={t.jobTitlePlaceholder}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Rôle et Dernière connexion */}
                        <div className="info-row">
                            <div className="info-col">
                                <div className="field-label">{t.roleLabel}</div>
                                <div className="role-value">{profile.role || "Admin"}</div>
                            </div>
                            <div className="info-col">
                                <div className="field-label">{t.lastConnectionLabel}</div>
                                <div className="field-value">{formatLastConnection(profile.last_connection)}</div>
                            </div>
                        </div>

                        {/* Adresse IP */}
                        <div className="info-row">
                            <div className="info-col" style={{ flex: 1 }}>
                                <div className="field-label">{t.ipAddressLabel}</div>
                                <div className="field-value">{publicIp || "—"}</div>
                            </div>
                        </div>

                        {/* Admin shortcuts — only for admin / super_admin
                            (moved out of the sidebar to keep nav focused). */}
                        <div className="info-row" style={{ flexWrap: "wrap", gap: 12 }}>
                            <Link to="/profile/memory" className="profile-admin-btn">
                                <Brain size={16} />
                                Mémoire IA
                            </Link>
                        </div>

                        {(() => {
                            const isAdmin = roles.includes("admin") || profile?.role === "admin";
                            const isSuperAdmin = roles.includes("super_admin") || profile?.role === "super_admin";
                            const canSeeAdmin = isAdmin || isSuperAdmin;
                            if (!canSeeAdmin) return null;
                            return (
                                <div className="info-row" style={{ flexWrap: "wrap", gap: 12 }}>
                                    <Link to="/admin" className="profile-admin-btn">
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
                                        </svg>
                                        Admin
                                    </Link>
                                    {isSuperAdmin && (
                                        <Link to="/superadmin" className="profile-admin-btn profile-admin-btn-super">
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z"/>
                                            </svg>
                                            Super Admin
                                        </Link>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Bouton Save Change */}
                        <div className="save-button-container">
                            <button className="save-button" onClick={handleSave} disabled={isSaving}>
                                {isSaving ? t.saving : t.saveChanges}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Troisième ligne — Connectors Card */}
            <div className="cards-row">
                <div className="card connectors-card" style={{ width: '100%' }}>
                    <div className="card-header profile-card-header">
                        <div>
                            <p className="profile-card-kicker">Intégrations</p>
                            <h2>{t.connectorsTitle}</h2>
                        </div>
                        <span className="profile-card-pill">{activeConnectorsCount} actifs</span>
                    </div>
                    <div className="card-content">
                        <div className="connectors-header">
                            <p className="connectors-subtitle">{t.connectorsSubtitle}</p>
                        </div>
                        {/* Microsoft 365 Connection Card */}
                        <div
                            className={`microsoft-connect-card ${microsoftConnected ? 'connected' : ''}`}
                            style={microsoftConnected ? { borderColor: '#0078D4', background: '#f0f8ff' } : undefined}
                        >
                            <div className="ms-card-left">
                                <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                                    <rect x="1" y="1" width="10" height="10" fill="#F25022" rx="1"/>
                                    <rect x="13" y="1" width="10" height="10" fill="#7FBA00" rx="1"/>
                                    <rect x="1" y="13" width="10" height="10" fill="#00A4EF" rx="1"/>
                                    <rect x="13" y="13" width="10" height="10" fill="#FFB900" rx="1"/>
                                </svg>
                                <div>
                                    <div className="ms-card-title">Microsoft 365</div>
                                    {microsoftConnected ? (
                                        <div className="ms-card-email">✅ {microsoftEmail}</div>
                                    ) : (
                                        <div className="ms-card-desc">Outlook, Teams, SharePoint</div>
                                    )}
                                </div>
                            </div>
                            {microsoftConnected ? (
                                <button className="ms-disconnect-btn" onClick={handleMicrosoftDisconnect}>
                                    Déconnecter
                                </button>
                            ) : (
                                <button
                                    className="ms-connect-btn"
                                    onClick={handleMicrosoftConnect}
                                    disabled={isConnectingMicrosoft}
                                >
                                    {isConnectingMicrosoft ? "Connexion..." : "Connecter"}
                                </button>
                            )}
                        </div>

                        <div className="connectors-grid">
                            {([
                                { key: 'connector_outlook', label: t.connectorOutlook, icon: '/icons/outlook.png', color: '#0078D4', microsoft: true },
                                { key: 'connector_teams', label: t.connectorTeams, icon: '/icons/teams.png', color: '#6264A7', microsoft: true },
                                { key: 'connector_sharepoint', label: t.connectorSharepoint, icon: '/icons/sharepoint.png', color: '#038387', microsoft: true },
                                { key: 'connector_slack', label: t.connectorSlack, icon: '/icons/slack.png', color: '#4A154B', microsoft: false },
                                { key: 'connector_github', label: t.connectorGithub, icon: '/icons/github.png', color: '#24292F', microsoft: false },
                                { key: 'connector_google_drive', label: t.connectorGoogleDrive, icon: null, color: '#4285F4', svgIcon: 'drive', microsoft: false },
                                { key: 'connector_gmail', label: t.connectorGmail, icon: null, color: '#EA4335', svgIcon: 'gmail', microsoft: false },
                            ] as const).map((connector) => {
                                const isActive = connectors[connector.key as keyof typeof connectors];
                                const isMsConnector = 'microsoft' in connector && connector.microsoft;
                                const needsConnection = isMsConnector && !microsoftConnected;
                                return (
                                    <div
                                        key={connector.key}
                                        className={`connector-item ${isActive ? 'active' : ''} ${needsConnection ? 'needs-connection' : ''}`}
                                        onClick={() => {
                                            if (needsConnection) {
                                                handleMicrosoftConnect();
                                                return;
                                            }
                                            setConnectors(prev => ({
                                                ...prev,
                                                [connector.key]: !prev[connector.key as keyof typeof prev],
                                            }));
                                        }}
                                        style={isActive ? { borderColor: connector.color, background: `${connector.color}08` } : undefined}
                                    >
                                        <div className="connector-icon-wrap" style={isActive ? { background: connector.color } : undefined}>
                                            {connector.icon ? (
                                                <img src={connector.icon} alt={connector.label} style={{ width: 22, height: 22 }} />
                                            ) : connector.svgIcon === 'drive' ? (
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                                                    <path d="M12 2L2 19.5H8L18 2H12Z" fill={isActive ? '#fff' : '#4285F4'} opacity="0.9"/>
                                                    <path d="M18 2L8 19.5H14L24 2H18Z" fill={isActive ? '#fff' : '#FBBC04'} opacity="0.9"/>
                                                    <path d="M2 19.5H22L17 12H7L2 19.5Z" fill={isActive ? '#fff' : '#34A853'} opacity="0.9"/>
                                                </svg>
                                            ) : (
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                                                    <path d="M20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6C22 4.9 21.1 4 20 4ZM20 8L12 13L4 8V6L12 11L20 6V8Z" fill={isActive ? '#fff' : '#EA4335'}/>
                                                </svg>
                                            )}
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <span className="connector-label">{connector.label}</span>
                                            {isMsConnector && microsoftConnected && (
                                                <div style={{ fontSize: 11, color: '#0078D4', marginTop: 2 }}>Microsoft 365</div>
                                            )}
                                            {needsConnection && (
                                                <div style={{ fontSize: 11, color: '#999', marginTop: 2 }}>Connexion requise</div>
                                            )}
                                        </div>
                                        <div className={`connector-toggle ${isActive ? 'on' : ''}`} style={isActive ? { background: connector.color } : undefined}>
                                            <div className="connector-toggle-dot" />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>

            {/* Success Alert */}
            {showSuccessAlert && (
                <div className="success-alert">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" fill="#0D9800" fillOpacity="0.1"/>
                        <path d="M8 12L11 15L16 9" stroke="#0D9800" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                    <span>{t.updateSuccess}</span>
                    <button className="close-alert" onClick={() => setShowSuccessAlert(false)}>×</button>
                </div>
            )}
        </div>
    );
}
