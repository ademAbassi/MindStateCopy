import { useState, useEffect, useRef } from "react";
import "./profile.css";
import { getUser, updateOwnProfile, uploadUserImage } from "../../api/users";
import { listWorkspaces } from "../../api/workspaces";
import { getLLMs, setDefaultLLM, getUserEffectiveDefault } from "../../api/llms";
import { getProfile, updateProfile } from "../../api/profile";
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
    const { userId } = useKeycloakUser();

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
        },
    };

    const t = translations[selectedLanguage as keyof typeof translations] || translations["Eng"];

    useEffect(() => {
        loadProfile();
    }, [userId]);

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
                getUserEffectiveDefault(userId),
                getProfile(userId).catch(() => null)
            ]);

            setProfile(data);
            setGivenName(data.first_name ?? "");
            setFamilyName(data.last_name ?? "");
            setEmail(data.email ?? "");
            setPhone(data?.phone || "");
            setJobTitle(data?.job_title || "");
            setAvailableLLMs(llmsData.llms);
            setDefaultModel(defaultLLMData.model);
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
            }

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
                prefer_original_language: isChecked
            });
            await setDefaultLLM({
                scope: "user",
                scope_id: userId,
                model: defaultModel
            });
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

    if (isLoading) {
        return <div className="loading">Chargement...</div>;
    }

    if (!profile) return <div className="error">Impossible de charger le profil</div>;

    return (
        <div className="profile-container">
            {/* Première ligne avec deux cartes */}
            <div className="cards-row">
                {/* Carte 1 - Workspace (à gauche) */}
                <div className="card workspace-card">
                    <div className="card-content">
                        {/* Modèle d'IA par défaut */}
                        <div className="field">
                            <div className="field-label">{t.defaultModelLabel}</div>
                            <div className="dropdown" ref={modelDropdownRef}>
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
                                                        <path d="M20 6L9 17L4 12" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round"/>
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

                        {/* Log Out */}
                        <div
                            className="logout-item"
                            onClick={handleLogout}
                            style={{ cursor: 'pointer' }}
                        >
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M18 8L22 12M22 12L18 16M22 12H9M15 4.20404C13.7252 3.43827 12.2452 3 10.6667 3C5.8802 3 2 7.02944 2 12C2 16.9706 5.8802 21 10.6667 21C12.2452 21 13.7252 20.5617 15 19.796" stroke="#1F2937" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                            <span>{t.logout || "Log Out"}</span>
                        </div>
                    </div>
                </div>

                {/* Carte 2 - User (à droite) */}
                <div className="card user-card">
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

                        {/* Bouton Save Change */}
                        <div className="save-button-container">
                            <button className="save-button" onClick={handleSave} disabled={isSaving}>
                                {isSaving ? t.saving : t.saveChanges}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Deuxième ligne avec Settings Card */}
            <div className="cards-row">
                <div className="card settings-card">
                    <div className="card-content">
                        {/* Language avec dropdown */}
                        <div className="field">
                            <div className="field-label">{t.languageLabel}</div>
                            <div className="dropdown" ref={languageDropdownRef}>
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
                                                        <path d="M20 6L9 17L4 12" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round"/>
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
                            <div className="dropdown" ref={workspaceDropdownRef}>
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
                                                        <path d="M20 6L9 17L4 12" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round"/>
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