import { useState, useEffect, useRef } from "react";
import "./profile.css";
// API helpers
import { getUser, updateOwnProfile, uploadUserImage } from "../../api/users";
import { listWorkspaces } from "../../api/workspaces";
import { getLLMs, getDefaultLLM, setDefaultLLM ,getUserEffectiveDefault} from "../../api/llms";
import { getProfile, updateProfile } from "../../api/profile";
import { User, Workspace, LLM } from "../../types";
import { useKeycloakUser } from "../../auth/KeycloakProvider";


interface Option {
    value: string;
    label: string;
}

export default function ProfilePage() {
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isLanguageDropdownOpen, setIsLanguageDropdownOpen] = useState(false);
    const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [showSuccessAlert, setShowSuccessAlert] = useState(false);
    const { userId, isAuthenticated } = useKeycloakUser();
    const [isEditing, setIsEditing] = useState(false);
    const [currentLanguage, setCurrentLanguage] = useState(() => {
        return localStorage.getItem("selectedLanguage") || "Français";
    });

    // États pour tous les champs éditables
    const [phone, setPhone] = useState<string>("");
    const [givenName, setGivenName] = useState<string>("");
    const [familyName, setFamilyName] = useState<string>("");
    const [email, setEmail] = useState<string>("");
    const [locale, setLocale] = useState<string>("fr-FR");
    const [defaultModel, setDefaultModel] = useState<string>("");
    const [defaultWorkspaceId, setDefaultWorkspaceId] = useState<string>("");
    const [emailNotifications, setEmailNotifications] = useState<boolean>(false);

    const [availableLLMs, setAvailableLLMs] = useState<LLM[]>([]);
    const [workspaces, setWorkspaces] = useState<{ workspaces: Workspace[] }>({ workspaces: [] });
    const [profile, setProfile] = useState<User | null>(null);
    const languageDropdownRef = useRef<HTMLDivElement>(null);
    const modelDropdownRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const languageOptions: Option[] = [
        { value: "fr-FR", label: "Français" },
        { value: "en-US", label: "English (US)" },
        { value: "en-GB", label: "English (UK)" },
        { value: "es-ES", label: "Español" },
        { value: "de-DE", label: "Deutsch" }
    ];

    const translations = {
        Français: {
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
        },
        English: {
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
        },
        Espagnol: {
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
            lastConnectionLabel: "Última conexión",
            defaultPreferencesTitle: "Preferencias predeterminadas",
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
        },
        Deutsch: {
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
            lastConnectionLabel: "Letzte Verbindung",
            defaultPreferencesTitle: "Standardeinstellungen",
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
        },
    };

    const t = translations[currentLanguage as keyof typeof translations] || translations.Français;

    useEffect(() => {
        loadProfile();
    }, [userId]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (languageDropdownRef.current && !languageDropdownRef.current.contains(event.target as Node)) {
                setIsLanguageDropdownOpen(false);
            }
            if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target as Node)) {
                setIsModelDropdownOpen(false);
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

    useEffect(() => {
        const handleStorageChange = () => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            setCurrentLanguage(lang);
        };

        window.addEventListener("storage", handleStorageChange);

        const interval = setInterval(() => {
            const lang = localStorage.getItem("selectedLanguage") || "Français";
            if (lang !== currentLanguage) {
                setCurrentLanguage(lang);
            }
        }, 500);

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            clearInterval(interval);
        };
    }, [currentLanguage]);

    const loadProfile = async () => {
        if (!userId) return;

        try {
            setIsLoading(true);

            // Fetch user profile, available LLMs, default LLM details, and user locale in parallel
            const [data, llmsData, defaultLLMData, profileData] = await Promise.all([
                getUser(userId),
                getLLMs(),
                getUserEffectiveDefault(userId),
                getProfile(userId).catch(() => null) // Get locale from profile
            ]);

            console.log("Loaded profile data:", data);
            setProfile(data);

            setGivenName(data.first_name ?? "");
            setFamilyName(data.last_name ?? "");
            setEmail(data.email ?? "");
            setPhone(data?.phone || "");

            // Set locale from profile if available
            if (profileData && profileData.locale) {
                setLocale(profileData.locale);
            }

            // Set dynamic LLM data
            setAvailableLLMs(llmsData.llms);
            setDefaultModel(defaultLLMData.model);

            setDefaultWorkspaceId(data.default_workspace_id ?? "");

            if (data.profile_image_url) {
                setProfileImage(data.profile_image_url);
            }
            try {
                const ws = await listWorkspaces(userId);
                setWorkspaces(ws || { workspaces: [] });

                // Ensure the user's default_workspace_id (from profile) is used as selected value
                const userDefault = data?.default_workspace_id || "";
                if (userDefault) {
                    setDefaultWorkspaceId(userDefault);
                }
            } catch (err) {
                console.error("Failed to load workspaces", err);
                setWorkspaces({ workspaces: [] });
            }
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

            // 1) If there's a new image file, upload it first
            if (imageFile) {
                try {
                    const res = await uploadUserImage(userId, imageFile);
                    setProfileImage(res.profile_image_url || null);
                } catch (err) {
                    console.error("Image upload failed", err);
                    alert(t.uploadFailed);
                    return;
                }
            }

            // 2) Prepare payload for updateOwnProfile
            const payload: any = {
                first_name: givenName || undefined,
                last_name: familyName || undefined,
                email: email || undefined,
                phone: phone || undefined,
                default_workspace_id: defaultWorkspaceId || undefined,
            };

            // send update profile
            const updated = await updateOwnProfile(userId, payload);

            // 3) Update profile with locale
            await updateProfile(userId, {
                user_id: userId,
                locale: locale,
                default_workspace_id: defaultWorkspaceId || undefined,
            });

            // 4) Update default LLM
            await setDefaultLLM({
                scope: "user",
                scope_id: userId,
                model: defaultModel
            });

            setProfile(updated);
            setShowSuccessAlert(true);
            setImageFile(null);
            setIsEditing(false);
            window.location.reload();
        } catch (err) {
            console.error(err);
            alert(t.updateFailed);
        } finally {
            setIsSaving(false);
        }
    };

    const getSelectedLanguageLabel = () => {
        const language = languageOptions.find(lang => lang.value === locale);
        return language?.label || "Français";
    };

    const getSelectedModelLabel = () => {
        if (!defaultModel) return t.selectModelPlaceholder;
        const model = availableLLMs.find(m => m.id === defaultModel);
        return model?.name || defaultModel;
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text).then(() => {
            alert(t.copySuccess);
        });
    };

    const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                alert(t.imageTooLarge);
                return;
            }
            if (!file.type.startsWith('image/')) {
                alert(t.imageInvalid);
                return;
            }
            setImageFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setProfileImage(reader.result as string);
            };
            reader.readAsDataURL(file);
            setIsEditing(true)
        }
    };

    const triggerFileInput = () => fileInputRef.current?.click();

    const getInitials = () => {
        const first = givenName.charAt(0) || '';
        const last = familyName.charAt(0) || '';
        return (first + last).toUpperCase();
    };

    if (isLoading) {
        return (
            <div className="profile-loading">
                <div className="loading-cover"></div>
                <div className="loading-header">
                    <div className="loading-avatar"></div>
                    <div className="loading-info">
                        <div className="loading-name"></div>
                    </div>
                </div>
            </div>
        );
    }

    if (isLoading) return null;
    if (!profile) return <div>{t.unableToLoadProfile}</div>;


    // helper to format last connection
    const formatLastConnection = (iso?: string | null) => {
        if (!iso) return "—";
        try {
            const d = new Date(iso);
            return d.toLocaleString(); // you can format as you prefer
        } catch {
            return iso;
        }
    };

    return (
        <div className="profile-page">
            {/* Header avec titre + icône crayon décorative */}
            <div className="profile-header">
                    <div className="header-content">
                    <div className="title-section">
                        <div className="profil-et-parametres">{t.pageTitle}</div>
                        {/* Icône crayon à côté du titre - visible mais non cliquable */}
                        <svg
                            className="edit-icon decorative"
                            viewBox="0 0 24 24"
                            width="24"
                            height="24"
                            fill="none"
                            style={{ pointerEvents: "none" }} // Non interactive
                        >
                            <g clipPath="url(#clip0_206_287)">
                                <path d="M7 7H6C5.46957 7 4.96086 7.21071 4.58579 7.58579C4.21071 7.96086 4 8.46957 4 9V18C4 18.5304 4.21071 19.0391 4.58579 19.4142C4.96086 19.7893 5.46957 20 6 20H15C15.5304 20 16.0391 19.7893 16.4142 19.4142C16.7893 19.0391 17 18.5304 17 18V17"
                                    stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                <path d="M20.385 6.58499C20.7788 6.19114 21.0001 5.65697 21.0001 5.09998C21.0001 4.543 20.7788 4.00883 20.385 3.61498C19.9912 3.22114 19.457 2.99988 18.9 2.99988C18.343 2.99988 17.8088 3.22114 17.415 3.61498L9 12V15H12L20.385 6.58499Z"
                                    stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                <path d="M16 5L19 8" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </g>
                            <defs>
                                <clipPath id="clip0_206_287">
                                    <rect width="24" height="24" fill="white" />
                                </clipPath>
                            </defs>
                        </svg>
                    </div>
                </div>
            </div>

            <div className="profile-content">
                {/* Informations d'utilisateur */}
                <div className="section-container">
                    <div className="section-title">{t.userInfoTitle}</div>
                    <div className="user-info-section">
                        <div className="avatar-section">
                            <div className="avatar-wrapper">
                                <div className="avatar-circle" onClick={triggerFileInput}>
                                    {profileImage ? (
                                        <img src={profileImage} alt="Profile" className="avatar-image" />
                                    ) : (
                                        <div className="avatar-initials">{getInitials()}</div>
                                    )}
                                    <div className="avatar-overlay">
                                        <svg className="camera-icon" viewBox="0 0 24 24" width="24" height="24">
                                            <path d="M12 15a3 3 0 100-6 3 3 0 000 6z" fill="white" />
                                            <path d="M20 4h-3.17l-1.24-1.35A1 1 0 0015 2H9a1 1 0 00-.59.18L7.17 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2zm-8 13a5 5 0 110-10 5 5 0 010 10z"
                                                fill="white" fillRule="evenodd" />
                                        </svg>
                                    </div>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleImageUpload}
                                        accept="image/*"
                                        style={{ display: 'none' }}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="info-grid">
                            <div className="info-row">
                                {/* FULL NAME (firstname + lastname) */}
                                <div className="info-field">
                                    <div className="field-label">{t.userNameLabel}</div>

                                    <div className="field-value-container name-fields">
                                        <input
                                            type="text"
                                            className="field-input"
                                            value={givenName}
                                            onChange={e => setGivenName(e.target.value)}
                                            placeholder={t.firstNamePlaceholder}
                                            onFocus={() => setIsEditing(true)}
                                        />

                                        <input
                                            type="text"
                                            className="field-input"
                                            value={familyName}
                                            onChange={e => setFamilyName(e.target.value)}
                                            placeholder={t.lastNamePlaceholder}
                                            onFocus={() => setIsEditing(true)}
                                        />
                                    </div>
                                </div>

                                {/* ROLE */}
                                <div className="info-field">
                                    <div className="field-label">{t.roleLabel}</div>
                                    <div className="field-value-container">
                                        <div className="field-value role-value">
                                            {profile.role || "user"}
                                        </div>
                                    </div>
                                </div>
                            </div>


                            <div className="info-row">
                                <div className="info-field">
                                    <div className="field-label">{t.emailLabel}</div>
                                    <div className="field-value-container">
                                        <input
                                            type="email"
                                            className="field-input"
                                            value={email}
                                            onChange={e => setEmail(e.target.value)}
                                            onFocus={() => setIsEditing(true)}
                                        />
                                    </div>
                                </div>

                                <div className="info-field">
                                    <div className="field-label">{t.userIdLabel}</div>
                                    <div className="field-value-container id-field">
                                        <div className="field-value user-id">{profile.id || profile.id}</div>
                                        <button className="copy-btn" onClick={() => copyToClipboard(profile.id || profile.user_id)} title={t.copyIdTitle}>
                                            <svg className="copy-icon" viewBox="0 0 24 24" width="24" height="24">
                                                <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z" fill="#595959" />
                                            </svg>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="info-row">
                                <div className="info-field">
                                    <div className="field-label">{t.phoneLabel}</div>
                                    <div className="field-value-container">
                                        <input
                                            type="text"
                                            className="field-input"
                                            onChange={e => setPhone(e.target.value)}
                                            value={phone}
                                            placeholder={t.phonePlaceholder}
                                            onFocus={() => setIsEditing(true)}
                                        />
                                    </div>
                                </div>

                                <div className="info-field">
                                    <div className="field-label">{t.lastConnectionLabel}</div>
                                    <div className="field-value-container">
                                        <div className="field-value">{formatLastConnection(profile.last_connection)}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Préférences par défaut */}
                <div className="section-container">
                    <div className="section-title">{t.defaultPreferencesTitle}</div>
                    <div className="preferences-grid">
                        {/*/!* Langue *!/*/}
                        {/*<div className={`language-dropdown-container ${isLanguageDropdownOpen ? 'open' : ''}`} ref={languageDropdownRef}>*/}
                        {/*    <div className="preference-field">*/}
                        {/*        <div className="field-label">{t.languageLabel || "Langue"}</div>*/}
                        {/*        <div className="field-value-container">*/}
                        {/*            <div className="language-dropdown-trigger" onClick={() => setIsLanguageDropdownOpen(!isLanguageDropdownOpen)}>*/}
                        {/*                <span>{getSelectedLanguageLabel()}</span>*/}
                        {/*                <svg className={`dropdown-arrow ${isLanguageDropdownOpen ? 'open' : ''}`} viewBox="0 0 24 24" width="18" height="18">*/}
                        {/*                    <path d="M7 10l5 5 5-5z" fill="#262626"/>*/}
                        {/*                </svg>*/}
                        {/*            </div>*/}
                        {/*        </div>*/}
                        {/*    </div>*/}

                        {/*    {isLanguageDropdownOpen && (*/}
                        {/*        <div className="language-options">*/}
                        {/*            {languageOptions.map((language) => (*/}
                        {/*                <div*/}
                        {/*                    key={language.value}*/}
                        {/*                    className={`language-option ${locale === language.value ? 'selected' : ''}`}*/}
                        {/*                    onClick={() => {*/}
                        {/*                        setLocale(language.value);*/}
                        {/*                        setIsLanguageDropdownOpen(false);*/}
                        {/*                        setIsEditing(true);*/}
                        {/*                    }}*/}
                        {/*                >*/}
                        {/*                    <div className="language-option-check">*/}
                        {/*                        {locale === language.value && (*/}
                        {/*                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">*/}
                        {/*                                <path d="M20 6L9 17L4 12" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>*/}
                        {/*                            </svg>*/}
                        {/*                        )}*/}
                        {/*                    </div>*/}
                        {/*                    {language.label}*/}
                        {/*                </div>*/}
                        {/*            ))}*/}
                        {/*        </div>*/}
                        {/*    )}*/}
                        {/*</div>*/}

                        <div className="info-row">
                            {/* Modèle IA */}
                            <div className={`ia-model-dropdown-container ${isModelDropdownOpen ? 'open' : ''}`} ref={modelDropdownRef}>
                                <div className="preference-field">
                                    <div className="field-label">{t.defaultModelLabel}</div>
                                    <div className="field-value-container">
                                        <div className="model-dropdown-trigger" onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}>
                                            <span>{getSelectedModelLabel()}</span>
                                            <svg className={`dropdown-arrow ${isModelDropdownOpen ? 'open' : ''}`} viewBox="0 0 24 24" width="18" height="18">
                                                <path d="M7 10l5 5 5-5z" fill="#262626" />
                                            </svg>
                                        </div>
                                    </div>
                                </div>

                                {isModelDropdownOpen && (
                                    <div className="model-options">
                                        {availableLLMs.map((model) => (
                                            <div
                                                key={model.id}
                                                className={`model-option ${defaultModel === model.id ? 'selected' : ''}`}
                                                onClick={() => {
                                                    setDefaultModel(model.id);
                                                    setIsModelDropdownOpen(false);
                                                    setIsEditing(true);
                                                }}
                                            >
                                                <div className="model-option-check">
                                                    {defaultModel === model.id && (
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                                            <path d="M20 6L9 17L4 12" stroke="#7A1ECB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                        </svg>
                                                    )}
                                                </div>
                                                {model.name}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Espace de travail par défaut - dropdown populated from API */}
                            <div className="preference-field">
                                <div className="field-label">{t.defaultWorkspaceLabel}</div>
                                <div className="field-value-container">
                                    <div className="editable-field-wrapper">
                                        <select
                                            className="field-input always-editable"
                                            value={defaultWorkspaceId}
                                            onChange={e => {
                                                setDefaultWorkspaceId(e.target.value);
                                                setIsEditing(true);
                                            }}
                                            onFocus={() => setIsEditing(true)}
                                        >
                                            <option value="">{t.selectWorkspacePlaceholder}</option>
                                            {workspaces.workspaces.map(ws => (
                                                <option key={ws.id} value={ws.id}>
                                                    {ws.name || ws.id}
                                                </option>
                                            ))}

                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Notifications 
                <div className="section-container email-notifications-container">
                    <div className="notifications-header">
                        <div className="section-title">Notifications par e-mail</div>
                        <div className="notification-toggle">
                            <label className="switch">
                                <input
                                    type="checkbox"
                                    checked={emailNotifications}
                                    onChange={e => setEmailNotifications(e.target.checked)}
                                />
                                <span className="slider round"></span>
                            </label>
                        </div>
                    </div>
                </div>*/}

                {/* Bouton Enregistrer */}
                {isEditing && (
                    <div className="save-button-container">
                        <button
                            className="btn-save"
                            onClick={handleSave}
                            disabled={isSaving}
                        >
                            {isSaving ? t.saving : t.saveChanges}
                        </button>
                    </div>
                )}
            </div>

            {/* Alerte succès */}
            {showSuccessAlert && (
                <div className="success-alert">
                    <div className="alert-content">
                        <svg className="success-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                            <g clipPath="url(#clip0_207_3671)">
                                <path d="M17 3.34001C18.5083 4.21087 19.7629 5.46054 20.6398 6.96531C21.5167 8.47009 21.9854 10.1778 21.9994 11.9194C22.0135 13.6609 21.5725 15.376 20.72 16.8947C19.8676 18.4135 18.6332 19.6832 17.1392 20.5783C15.6452 21.4734 13.9434 21.9628 12.2021 21.9981C10.4608 22.0333 8.74055 21.6132 7.21155 20.7793C5.68256 19.9453 4.39787 18.7265 3.48467 17.2435C2.57146 15.7605 2.06141 14.0647 2.005 12.324L2 12L2.005 11.676C2.061 9.94901 2.56355 8.26598 3.46364 6.79101C4.36373 5.31604 5.63065 4.09947 7.14089 3.2599C8.65113 2.42033 10.3531 1.98641 12.081 2.00045C13.8089 2.01449 15.5036 2.47601 17 3.34001ZM15.707 9.29302C15.5348 9.12084 15.3057 9.01741 15.0627 9.00213C14.8197 8.98685 14.5794 9.06076 14.387 9.21001L14.293 9.29302L11 12.585L9.707 11.293L9.613 11.21C9.42058 11.0609 9.18037 10.987 8.9374 11.0024C8.69444 11.0177 8.46541 11.1211 8.29326 11.2933C8.12112 11.4654 8.01768 11.6945 8.00235 11.9374C7.98702 12.1804 8.06086 12.4206 8.21 12.613L8.293 12.707L10.293 14.707L10.387 14.79C10.5624 14.9261 10.778 14.9999 11 14.9999C11.222 14.9999 11.4376 14.9261 11.613 14.79L11.707 14.707L15.707 10.707L15.79 10.613C15.9393 10.4206 16.0132 10.1804 15.9979 9.93733C15.9826 9.69431 15.8792 9.46521 15.707 9.29302Z" fill="#0D9800" />
                            </g>
                            <defs>
                                <clipPath id="clip0_207_3671">
                                    <rect width="24" height="24" fill="white" />
                                </clipPath>
                            </defs>
                        </svg>
                        <span className="success-message">{t.updateSuccess}</span>
                        <button className="close-alert-btn" onClick={() => setShowSuccessAlert(false)}>
                            <svg className="close-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
                                <g clipPath="url(#clip0_207_3675)">
                                    <path d="M18 6L6 18" stroke="#D9D9D9" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    <path d="M6 6L18 18" stroke="#D9D9D9" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                </g>
                                <defs>
                                    <clipPath id="clip0_207_3675">
                                        <rect width="24" height="24" fill="white" />
                                    </clipPath>
                                </defs>
                            </svg>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
