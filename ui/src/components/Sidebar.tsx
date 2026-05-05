import React, {useCallback, useEffect, useRef, useState} from "react";
import {Link, useLocation, useNavigate} from "react-router-dom";
import {Plus} from "lucide-react";
import keycloak from "../auth/keycloak";
import {KeycloakTokenParsed} from "keycloak-js";
import "./Sidebar.css";
import lastFavImage from '../assets/lastfav.png';

import {getUser} from "../api/users";
import {useKeycloakUser} from "../auth/KeycloakProvider";
import {User} from "../types";
import {useThemeContext} from "../hooks/ThemeContext";
import {useDesignModeContext} from "../hooks/DesignModeContext";
import ConversationPanel from "./Sidebar/ConversationPanel";
import {useConversationSidebar} from "../contexts/ConversationSidebarContext";

const Sidebar: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [isMobile, setIsMobile] = useState(false);
    const [userProfile, setUserProfile] = useState<KeycloakTokenParsed | null>(null);
    const [apiUser, setApiUser] = useState<User | null>(null);

    const [isCollapsed, setIsCollapsed] = useState(true);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [showProfileDropdown, setShowProfileDropdown] = useState(false);
    const [showLanguageDropdown, setShowLanguageDropdown] = useState(false);
    const [selectedLanguage, setSelectedLanguage] = useState<string>("Français");
    const { theme, toggleTheme } = useThemeContext();
    const { designMode, toggleDesignMode } = useDesignModeContext();

    const { isConversationRoute } = useConversationSidebar();

    // Auto-expand sidebar when on conversation route
    useEffect(() => {
        if (isConversationRoute && isCollapsed && !isMobile) {
            setIsCollapsed(false);
        }
    }, [isConversationRoute]);

    // Auto-close sidebar when user starts a new conversation (better UX/focus)
    useEffect(() => {
        const handleClose = () => {
            if (isMobile) {
                setMobileDrawerOpen(false);
            } else {
                setIsCollapsed(true);
            }
        };
        window.addEventListener("mindstate:close-conversation-sidebar", handleClose);
        return () => window.removeEventListener("mindstate:close-conversation-sidebar", handleClose);
    }, [isMobile]);

    // ref for profile section to compute dropdown fixed position
    const profileSectionRef = useRef<HTMLDivElement>(null);

    // compute fixed position for profile dropdown
    const getDropdownPosition = (): React.CSSProperties => {
        if (!profileSectionRef.current) return {};
        const rect = profileSectionRef.current.getBoundingClientRect();
        return {
            position: 'fixed',
            top: rect.top,
            left: rect.right + 8,
            zIndex: 9999,
        };
    };

    // profile image shown in sidebar (from backend when available)
    const [profileImage, setProfileImage] = useState<string | null>(null);

    // Keycloak hook provides current user id, auth state & plan
    const {userId, isAuthenticated, plan, email} = useKeycloakUser();

    // initialize keycloak tokenParsed and selected language only
    useEffect(() => {
        if (keycloak.tokenParsed) {
            setUserProfile(keycloak.tokenParsed);
        }

        const savedLanguage = localStorage.getItem("selectedLanguage");
        if (savedLanguage) {
            setSelectedLanguage(savedLanguage);
        }
    }, []);


    // fetch backend user by id and set image — memoized to reuse in event listener
    const fetchUserProfile = useCallback(async () => {
        if (!isAuthenticated || !userId) return;
        try {
            const data = await getUser(userId);
            setApiUser(data as User);
            setProfileImage((data as User).profile_image_url || null);
        } catch (err) {
            // keep previous values on error, but log for debug
            console.error("Sidebar: failed to fetch API user", err);
        }
    }, [userId, isAuthenticated]);


    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 769;
            setIsMobile(mobile);
            if (mobile && !isCollapsed) {
                setIsCollapsed(true); // force collapsed on mobile
            }
        };

        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [isCollapsed]);

    // call fetch on mount / when userId changes, and listen for 'profile-updated' events
    useEffect(() => {
        fetchUserProfile();

        const onProfileUpdated = () => {
            // re-fetch the backend user when profile is updated elsewhere
            fetchUserProfile();
        };
        window.addEventListener("profile-updated", onProfileUpdated);
        return () => {
            window.removeEventListener("profile-updated", onProfileUpdated);
        };
    }, [fetchUserProfile]);

    // roles: combine Keycloak token realm roles + backend user role
    const roles: string[] = (userProfile as any)?.realm_access?.roles || [];
    const backendRole = apiUser?.role || "";
    const isAdmin = roles.includes("admin") || backendRole === "admin";
    const isSuperAdmin = roles.includes("super_admin") || backendRole === "super_admin";
    const isMindstateTeam = !!(email && email.endsWith("@mindstate.tech"));
    const canSeeAdmin = isAdmin || isSuperAdmin;

    // helper: first initial — prefer backend name, fallback to keycloak tokenParsed
    const getInitials = () => {
        // 1️⃣ Prefer backend user (apiUser)
        if (apiUser?.first_name || apiUser?.last_name) {
            const first = apiUser.first_name?.charAt(0) || "";
            const last = apiUser.last_name?.charAt(0) || "";
            return (first + last).toUpperCase() || "A";
        }

        // 2️⃣ Fallback to Keycloak tokenParsed
        if (!userProfile) return "A";

        const first =
            userProfile.given_name?.charAt(0) ||
            (userProfile as any).preferred_username?.charAt(0) ||
            "";

        const last =
            userProfile.family_name?.charAt(0) || "";

        return (first + last).toUpperCase() || "A";
    };


    // helper: full name — prefer backend values, fallback to keycloak
    const getFullName = () => {
        if (apiUser && (apiUser.first_name || apiUser.last_name)) {
            return `${apiUser.first_name || ""}${apiUser.last_name ? " " + apiUser.last_name : ""}`.trim();
        }
        if (!userProfile) return "Username";
        if (userProfile.given_name)
            return userProfile.given_name + (userProfile.family_name ? " " + userProfile.family_name : "");
        return (userProfile as any).preferred_username || "Username";
    };

    // helper: role label — prefer backend role then keycloak roles
    const getRole = () => {
        if (apiUser?.role) {
            if (apiUser.role === "super_admin") return "Super Admin";
            if (apiUser.role === "admin") return "Admin";
            return apiUser.role;
        }
        if (isSuperAdmin) return "Super Admin";
        if (isAdmin) return "Admin";
        return "Job title";
    };

    const isActive = (path: string) => location.pathname.startsWith(path);

    // Plan-based feature access
    // Use Keycloak plan first, fallback to backend user plan, then default to 'starter'
    // NEW: new users without a plan attribute default to STARTER (not legacy/full access)
    const userPlan = plan || apiUser?.plan || 'starter';
    // MindState team (@mindstate.tech) gets full access to everything, same as admins
    const isLegacyOrAdmin = canSeeAdmin || isMindstateTeam;
    const isTrial = userPlan === 'trial';
    const isPro = canSeeAdmin || isMindstateTeam || isTrial || userPlan === 'pro' || userPlan === 'enterprise';
    const isStarter = !isPro;
    // Show internal features (workspaces, custom agents, agent-teams) for admins + MindState team
    const showInternalFeatures = canSeeAdmin || isMindstateTeam;
    // Full access: admin, super_admin, or @mindstate.tech email
    const hasFullAccess = canSeeAdmin || isMindstateTeam;

    // CHANGEMENT : on ouvre TOUJOURS le dropdown, même en mode collapsed
    const handleProfileClick = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setShowProfileDropdown(!showProfileDropdown);
        setShowLanguageDropdown(false);
    };

    // Tooltip state for collapsed sidebar
    const [tooltip, setTooltip] = useState<{text: string; top: number; left: number} | null>(null);

    const handleTooltipEnter = (e: React.MouseEvent, text: string) => {
        if (!isCollapsed || (isMobile && mobileDrawerOpen)) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setTooltip({ text, top: rect.top + rect.height / 2, left: rect.right + 12 });
    };

    const handleTooltipLeave = () => setTooltip(null);

    // Close mobile drawer when a nav link is clicked
    const handleMobileNavClick = () => {
        if (isMobile && mobileDrawerOpen) {
            setMobileDrawerOpen(false);
        }
    };

    const handleLanguageClick = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setShowLanguageDropdown(!showLanguageDropdown);
    };

    const handleLanguageSelect = (language: string) => {
        setSelectedLanguage(language);
        setShowLanguageDropdown(false);
        localStorage.setItem("selectedLanguage", language);
        setShowProfileDropdown(false);
    };

    const handleLogout = () => {
        keycloak.logout();
    };

    const handleNavigateToProfile = () => {
        navigate("/profile");
        setShowProfileDropdown(false);
    };

    useEffect(() => {
        const handleClickOutside = () => {
            setShowProfileDropdown(false);
            setShowLanguageDropdown(false);
        };

        if (showProfileDropdown || showLanguageDropdown) {
            document.addEventListener("click", handleClickOutside);
            return () => {
                document.removeEventListener("click", handleClickOutside);
            };
        }
    }, [showProfileDropdown, showLanguageDropdown]);

    const languages = [
        {code: "en", name: "English", displayName: "English"},
        {code: "es", name: "Espagnol", displayName: "Español"},
        {code: "de", name: "Deutsch", displayName: "Deutsch"},
        {code: "fr", name: "Français", displayName: "Français"},
    ];

    const getTranslatedText = () => {
        const translations: Record<string, Record<string, string>> = {
            en: {
                profile: "Profile",
                language: "English",
                logout: "Logout",
                conversations: "Conversations",
                workspaces: "Workspaces",
                agents: "Catalogue",
                agentTeams: "Agent Teams",
                translator: "AI Translator",
                salleMarches: "Trading Floor",
                admin: "Admin",
                superAdmin: "SuperAdmin",
                createAgent: "Create an agent",
                languageHeader: "Language",
                dashboard: "Dashboard",
                marketAnalysis: "Market Analysis",
                calendar: "Calendar",
            },
            es: {
                profile: "Perfil",
                language: "Español",
                logout: "Cerrar sesión",
                conversations: "Conversaciones",
                workspaces: "Espacios de trabajo",
                agents: "Catálogo",
                agentTeams: "Teams de Agentes",
                translator: "Traductor IA",
                salleMarches: "Sala de Mercados",
                admin: "Admin",
                superAdmin: "SuperAdmin",
                createAgent: "Crear un agente",
                languageHeader: "Idioma",
                dashboard: "Tablero",
                marketAnalysis: "Análisis de Mercado",
                calendar: "Calendario",
            },
            de: {
                profile: "Profil",
                language: "Deutsch",
                logout: "Abmelden",
                conversations: "Konversationen",
                workspaces: "Arbeitsbereiche",
                agents: "Katalog",
                agentTeams: "Agenten-Teams",
                translator: "KI-Übersetzer",
                salleMarches: "Handelsraum",
                admin: "Admin",
                superAdmin: "SuperAdmin",
                createAgent: "Agent erstellen",
                languageHeader: "Sprache",
                dashboard: "Dashboard",
                marketAnalysis: "Marktanalyse",
                calendar: "Kalender",
            },
            fr: {
                profile: "Profil",
                language: "Français",
                logout: "Déconnexion",
                conversations: "Conversations",
                workspaces: "Espaces de travail",
                agents: "Catalogue",
                agentTeams: "Teams d'Agents",
                translator: "Traducteur IA",
                salleMarches: "Salle des Marchés",
                admin: "Admin",
                superAdmin: "SuperAdmin",
                createAgent: "Créer un agent",
                languageHeader: "Langue",
                dashboard: "Tableau de bord",
                marketAnalysis: "Analyse de Marché",
                calendar: "Calendrier",
            },
        };

        const languageCode = languages.find(lang => lang.name === selectedLanguage)?.code || "fr";
        return translations[languageCode] || translations.fr;
    };

    const translatedText = getTranslatedText();

    // copy id helper — prefer backend id, else fallback to keycloak sub
    const copyToClipboard = (text?: string) => {
        if (!text) return;
        navigator.clipboard.writeText(text).then(() => {
            // keep the lightweight alert you had before
            alert("ID copié dans le presse-papier !");
        });
    };

    // On mobile, when drawer is open, treat sidebar as expanded
    const effectiveCollapsed = isMobile ? !mobileDrawerOpen : isCollapsed;

    return (
        <>
            {/* Mobile hamburger button */}
            {isMobile && (
                <button
                    className="mobile-hamburger-btn"
                    onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
                    aria-label="Toggle menu"
                >
                    {mobileDrawerOpen ? "\u2715" : "\u2630"}
                </button>
            )}

            {/* Mobile backdrop overlay */}
            {isMobile && mobileDrawerOpen && (
                <div
                    className="mobile-sidebar-backdrop"
                    onClick={() => setMobileDrawerOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={`sidebar ${effectiveCollapsed ? "collapsed" : ""} ${isConversationRoute && !effectiveCollapsed ? "sidebar--conversations" : ""} ${isMobile && mobileDrawerOpen ? "mobile-drawer-open" : ""}`}>
                {/* Container du logo */}
                <div className={`sidebar-logo-container ${effectiveCollapsed ? "collapsed" : ""}`}>
                    {effectiveCollapsed ? (
                        <div
                            className="rounded-2xl flex justify-center items-center cursor-pointer p-2 w-full"
                            onClick={() => window.open("https://www.mindstate.tech/", "_blank")}>
                            <img
                                src={lastFavImage}
                                alt="MindState AI"
                                className="w-10 h-10 object-contain"
                            />
                        </div>
                    ) : (
                        <div
                            className="intelligo-logo-expanded"
                            onClick={() => window.open("https://www.mindstate.tech/", "_blank")}
                            style={{cursor: "pointer"}}
                        >
                            <span className="intelligo-logo-name">intelligo</span>
                            <span className="intelligo-logo-dot">!</span>
                            <span className="intelligo-logo-by">by MindState AI</span>
                        </div>
                    )}
                </div>
                <div className="sidebar-main-content">
                    {/* Profil avec dropdown */}
                    <div className="profile-section" ref={profileSectionRef}>
                        <div
                            className="user-profile-container"
                            onClick={handleProfileClick}
                        >
                            <div className="user-avatar">
                                {profileImage ? (
                                    <img
                                        src={profileImage}
                                        alt="Profile"
                                        className="avatar-image-sidebar"
                                    />
                                ) : (
                                    <span className="avatar-text">{getInitials()}</span>
                                )}
                            </div>
                            <div className="user-info">
                                <div className="user-name">{getFullName()}</div>
                                <div className="user-role">{getRole()}</div>
                            </div>
                        </div>

                        {/* Dropdown Profil et Paramètres → AFFICHÉ DANS LES DEUX CAS */}
                        {showProfileDropdown && (
                            <div className="profile-dropdown" style={getDropdownPosition()}>
                                <div className="profile-dropdown-container">
                                    <div className="dropdown-content">
                                        <div
                                            className="dropdown-item"
                                            onClick={handleNavigateToProfile}
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"
                                                 viewBox="0 0 24 24" fill="none" className="profile-icon">
                                                <g clipPath="url(#clip0_334_260)">
                                                    <path
                                                        d="M3 12C3 13.1819 3.23279 14.3522 3.68508 15.4442C4.13738 16.5361 4.80031 17.5282 5.63604 18.364C6.47177 19.1997 7.46392 19.8626 8.55585 20.3149C9.64778 20.7672 10.8181 21 12 21C13.1819 21 14.3522 20.7672 15.4442 20.3149C16.5361 19.8626 17.5282 19.1997 18.364 18.364C19.1997 17.5282 19.8626 16.5361 20.3149 15.4442C20.7672 14.3522 21 13.1819 21 12C21 10.8181 20.7672 9.64778 20.3149 8.55585C19.8626 7.46392 19.1997 6.47177 18.364 5.63604C17.5282 4.80031 16.5361 4.13738 15.4442 3.68508C14.3522 3.23279 13.1819 3 12 3C10.8181 3 9.64778 3.23279 8.55585 3.68508C7.46392 4.13738 6.47177 4.80031 5.63604 5.63604C4.80031 6.47177 4.13738 7.46392 3.68508 8.55585C3.23279 9.64778 3 10.8181 3 12Z"
                                                        stroke="#454545" strokeWidth="1.5" strokeLinecap="round"
                                                        strokeLinejoin="round"/>
                                                    <path
                                                        d="M9 10C9 10.7956 9.31607 11.5587 9.87868 12.1213C10.4413 12.6839 11.2044 13 12 13C12.7956 13 13.5587 12.6839 14.1213 12.1213C14.6839 11.5587 15 10.7956 15 10C15 9.20435 14.6839 8.44129 14.1213 7.87868C13.5587 7.31607 12.7956 7 12 7C11.2044 7 10.4413 7.31607 9.87868 7.87868C9.31607 8.44129 9 9.20435 9 10Z"
                                                        stroke="#454545" strokeWidth="1.5" strokeLinecap="round"
                                                        strokeLinejoin="round"/>
                                                    <path
                                                        d="M6.16797 18.849C6.41548 18.0252 6.92194 17.3032 7.61222 16.79C8.30249 16.2768 9.13982 15.9997 9.99997 16H14C14.8612 15.9997 15.6996 16.2774 16.3904 16.7918C17.0811 17.3062 17.5874 18.0298 17.834 18.855"
                                                        stroke="#454545" strokeWidth="1.5" strokeLinecap="round"
                                                        strokeLinejoin="round"/>
                                                </g>
                                                <defs>
                                                    <clipPath id="clip0_334_260">
                                                        <rect width="24" height="24" fill="white"/>
                                                    </clipPath>
                                                </defs>
                                            </svg>
                                            <span>{translatedText.profile}</span>
                                        </div>

                                        <div className="dropdown-item with-submenu" onClick={handleLanguageClick}>
                                            <div className="item-content">
                                                <div className="item-text">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"
                                                         viewBox="0 0 24 24" fill="none">
                                                        <g clipPath="url(#clip0_332_1132)">
                                                            <path d="M9 6.371C9 10.789 6.761 13 4 13" stroke="#262626"
                                                                  strokeWidth="1.5" strokeLinecap="round"
                                                                  strokeLinejoin="round"/>
                                                            <path d="M4 6.371H11" stroke="#262626" strokeWidth="1.5"
                                                                  strokeLinecap="round" strokeLinejoin="round"/>
                                                            <path d="M5 9C5 11.144 7.252 12.908 11 13" stroke="#262626"
                                                                  strokeWidth="1.5" strokeLinecap="round"
                                                                  strokeLinejoin="round"/>
                                                            <path d="M12 20L16 11L20 20" stroke="#262626"
                                                                  strokeWidth="1.5" strokeLinecap="round"
                                                                  strokeLinejoin="round"/>
                                                            <path d="M19.1004 18H12.9004" stroke="#262626"
                                                                  strokeWidth="1.5" strokeLinecap="round"
                                                                  strokeLinejoin="round"/>
                                                            <path d="M6.69434 3L7.48734 3.582" stroke="#262626"
                                                                  strokeWidth="1.5" strokeLinecap="round"
                                                                  strokeLinejoin="round"/>
                                                        </g>
                                                        <defs>
                                                            <clipPath id="clip0_332_1132">
                                                                <rect width="24" height="24" fill="white"/>
                                                            </clipPath>
                                                        </defs>
                                                    </svg>
                                                    <span>{selectedLanguage}</span>
                                                </div>
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"
                                                     viewBox="0 0 24 24" fill="none" className="chevron-icon">
                                                    <path d="M9 18L15 12L9 6" stroke="#666666" strokeWidth="1.5"
                                                          strokeLinecap="round" strokeLinejoin="round"/>
                                                </svg>
                                            </div>
                                        </div>

                                        {/* Dark Mode Toggle */}
                                        <div className="dropdown-item" onClick={toggleTheme} style={{ justifyContent: 'space-between' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                {theme === 'dark' ? (
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <circle cx="12" cy="12" r="5"/>
                                                        <line x1="12" y1="1" x2="12" y2="3"/>
                                                        <line x1="12" y1="21" x2="12" y2="23"/>
                                                        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
                                                        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
                                                        <line x1="1" y1="12" x2="3" y2="12"/>
                                                        <line x1="21" y1="12" x2="23" y2="12"/>
                                                        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
                                                        <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
                                                    </svg>
                                                ) : (
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
                                                    </svg>
                                                )}
                                                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                                            </div>
                                            <div style={{
                                                width: 40, height: 22, borderRadius: 11,
                                                background: theme === 'dark' ? '#EF4D7A' : '#d1d5db',
                                                position: 'relative', transition: 'background 0.3s ease',
                                                flexShrink: 0
                                            }}>
                                                <div style={{
                                                    width: 18, height: 18, borderRadius: '50%',
                                                    background: '#fff', position: 'absolute', top: 2,
                                                    left: theme === 'dark' ? 20 : 2,
                                                    transition: 'left 0.3s ease',
                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                                                }}/>
                                            </div>
                                        </div>

                                        {/* Design Mode Toggle — Nouveau design v2 */}
                                        <div className="dropdown-item" onClick={toggleDesignMode} style={{ justifyContent: 'space-between' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                                    <rect x="3" y="3" width="18" height="18" rx="2"/>
                                                    <path d="M3 9h18"/>
                                                    <path d="M9 21V9"/>
                                                </svg>
                                                <span style={{ fontSize: 13 }}>
                                                    {designMode === 'new' ? 'Design Classique' : 'Nouveau Design'}
                                                </span>
                                                {designMode === 'new' && (
                                                    <span style={{ fontSize: 9, fontWeight: 700, background: 'linear-gradient(135deg, #C43A92, #EF4D7A)', color: 'white', padding: '1px 6px', borderRadius: 6, letterSpacing: 0.5, textTransform: 'uppercase' as const }}>ACTIF</span>
                                                )}
                                            </div>
                                            <div style={{
                                                width: 40, height: 22, borderRadius: 11,
                                                background: designMode === 'new' ? '#EF4D7A' : '#d1d5db',
                                                position: 'relative', transition: 'background 0.3s ease',
                                                flexShrink: 0
                                            }}>
                                                <div style={{
                                                    width: 18, height: 18, borderRadius: '50%',
                                                    background: '#fff', position: 'absolute', top: 2,
                                                    left: designMode === 'new' ? 20 : 2,
                                                    transition: 'left 0.3s ease',
                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                                                }}/>
                                            </div>
                                        </div>

                                        <div className="dropdown-item logout-item" onClick={handleLogout}>
                                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"
                                                 viewBox="0 0 24 24" fill="none">
                                                <g clipPath="url(#clip0_332_1144)">
                                                    <path
                                                        d="M10 8V6C10 5.46957 10.2107 4.96086 10.5858 4.58579C10.9609 4.21071 11.4696 4 12 4H19C19.5304 4 20.0391 4.21071 20.4142 4.58579C20.7893 4.96086 21 5.46957 21 6V18C21 18.5304 20.7893 19.0391 20.4142 19.4142C20.0391 19.7893 19.5304 20 19 20H12C11.4696 20 10.9609 19.7893 10.5858 19.4142C10.2107 19.0391 10 18.5304 10 18V16"
                                                        stroke="#FF6A52" strokeWidth="1.5" strokeLinecap="round"
                                                        strokeLinejoin="round"/>
                                                    <path d="M15 12H3L6 9" stroke="#FF6A52" strokeWidth="1.5"
                                                          strokeLinecap="round" strokeLinejoin="round"/>
                                                    <path d="M6 15L3 12" stroke="#FF6A52" strokeWidth="1.5"
                                                          strokeLinecap="round" strokeLinejoin="round"/>
                                                </g>
                                                <defs>
                                                    <clipPath id="clip0_332_1144">
                                                        <rect width="24" height="24" fill="white"/>
                                                    </clipPath>
                                                </defs>
                                            </svg>
                                            <span>{translatedText.logout}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Sous-menu langue → AFFICHÉ DANS LES DEUX CAS */}
                                {showLanguageDropdown && (
                                    <div className="language-dropdown">
                                        <div className="dropdown-header">{translatedText.languageHeader}</div>
                                        <div className="dropdown-content">
                                            {languages.map((language) => (
                                                <div
                                                    key={language.code}
                                                    className={`dropdown-item ${selectedLanguage === language.name ? "selected" : ""}`}
                                                    onClick={() => handleLanguageSelect(language.name)}
                                                >
                                                    <span>{language.displayName}</span>
                                                    {selectedLanguage === language.name && (
                                                        <div className="selected-indicator">
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="16"
                                                                 height="16" viewBox="0 0 24 24" fill="none">
                                                                <path d="M20 6L9 17L4 12" stroke="#C43A92"
                                                                      strokeWidth="2" strokeLinecap="round"
                                                                      strokeLinejoin="round"/>
                                                            </svg>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Bouton Créer un agent — admin/legacy only.
                        Routes to /agents?create=1 so AgentsList auto-opens
                        the polished creation modal (templates + live preview). */}
                    {showInternalFeatures && (
                        <button onClick={() => navigate("/agents?create=1")} className="create-agent-btn">
                            <Plus size={20}/>
                            <span className="create-text">{translatedText.createAgent}</span>
                        </button>
                    )}

                    {/* Navigation */}
                    <nav className="sidebar-nav">
                        {/* Tableau de bord – Pro+ only (Starter gets only /convers + /translate) */}
                        {isPro && <Link
                            to="/home"
                            className={`sidebar-link dashboard-link ${effectiveCollapsed ? "" : "expanded"} ${isActive("/home") ? "active" : ""}`}
                            onClick={handleMobileNavClick}
                            onMouseEnter={(e) => handleTooltipEnter(e, translatedText.dashboard)}
                            onMouseLeave={handleTooltipLeave}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon dashboard-icon">
                                <g clipPath="url(#clip0_766_1557)">
                                    <path d="M5 12H3L12 3L21 12H19" stroke="currentColor" strokeWidth="1.5"
                                          strokeLinecap="round" strokeLinejoin="round"/>
                                    <path
                                        d="M5 12V19C5 19.5304 5.21071 20.0391 5.58579 20.4142C5.96086 20.7893 6.46957 21 7 21H17C17.5304 21 18.0391 20.7893 18.4142 20.4142C18.7893 20.0391 19 19.5304 19 19V12"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M9 21V15C9 14.4696 9.21071 13.9609 9.58579 13.5858C9.96086 13.2107 10.4696 13 11 13H13C13.5304 13 14.0391 13.2107 14.4142 13.5858C14.7893 13.9609 15 14.4696 15 15V21"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_766_1557">
                                        <rect width="24" height="24" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>
                            <span>{translatedText.dashboard}</span>
                        </Link>}

                        {/* Conversations — accessible à tous les plans */}
                        <Link to="/convers" className={`sidebar-link ${isActive("/convers") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.conversations)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon">
                                <g clipPath="url(#clip0_766_1110)">
                                    <path d="M7 10H17" stroke="#454545" strokeWidth="1.5" strokeLinecap="round"
                                          strokeLinejoin="round"/>
                                    <path d="M9 14H14" stroke="#454545" strokeWidth="1.5" strokeLinecap="round"
                                          strokeLinejoin="round"/>
                                    <path
                                        d="M12.4003 3C13.4453 3.00065 14.4671 3.30788 15.3391 3.88362C16.2112 4.45936 16.8952 5.27831 17.3063 6.239C18.0023 6.31747 18.676 6.53225 19.289 6.87109C19.902 7.20993 20.4423 7.6662 20.879 8.21383C21.3156 8.76146 21.6402 9.38974 21.834 10.0628C22.0279 10.7358 22.0873 11.4405 22.0088 12.1365C21.9303 12.8325 21.7155 13.5062 21.3767 14.1192C21.0379 14.7322 20.5816 15.2725 20.034 15.7092C19.4863 16.1458 18.8581 16.4704 18.185 16.6642C17.5119 16.8581 16.8073 16.9175 16.1113 16.839C15.6048 17.735 14.791 18.4173 13.8203 18.7598C12.8497 19.1022 11.788 19.0817 10.8313 18.702L7.0003 21V17.866C6.60894 17.7755 6.24307 17.5978 5.92998 17.3462C5.61688 17.0946 5.36464 16.7755 5.19208 16.4128C5.01951 16.0501 4.93108 15.653 4.93337 15.2514C4.93566 14.8497 5.02861 14.4537 5.2053 14.093C4.25055 13.5438 3.51374 12.6829 3.1185 11.6548C2.72326 10.6267 2.69363 9.49389 3.03458 8.44653C3.37554 7.39917 4.06632 6.50093 4.99105 5.90252C5.91578 5.30411 7.01818 5.04194 8.1133 5.16C8.60915 4.48976 9.25531 3.94519 9.99986 3.57005C10.7444 3.19491 11.5666 2.99967 12.4003 3Z"
                                        stroke="#454545" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_766_1110">
                                        <rect width="24" height="24" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>
                            <span>{translatedText.conversations}</span>
                        </Link>

                        {/* Strategic Blueprint — admin only, trial sees Coming Soon */}
                        {(hasFullAccess || isTrial) && <Link to={isTrial ? "/coming-soon" : "/playbook"} className={`sidebar-link ${isActive("/playbook") || isActive("/coming-soon") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, "Strategic Blueprint")} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" className="nav-icon">
                                <path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 2 12c0-.617.236-1.234.706-1.704L4.317 8.685a.98.98 0 0 1 .837-.276c.47.07.802.48.968.925a2.501 2.501 0 1 0 3.214-3.214c-.446-.166-.855-.497-.925-.968a.979.979 0 0 1 .276-.837l1.61-1.61a2.402 2.402 0 0 1 3.409 0l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                            <span>Strategic Blueprint</span>
                            <span style={{ marginLeft: "auto", fontSize: "9px", fontWeight: 700, background: "linear-gradient(135deg, #C43A92, #EF4D7A)", color: "white", padding: "2px 7px", borderRadius: "6px", letterSpacing: "0.5px" }}>{isTrial ? "SOON" : "BETA"}</span>
                        </Link>}

                        {/* Salle des Marchés — internal trading-floor cockpit (Amen Bank) */}
                        <Link to="/salle-des-marches" className={`sidebar-link ${isActive("/salle-des-marches") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.salleMarches)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" className="nav-icon">
                                <path d="M3 3v17a1 1 0 0 0 1 1h17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M7 14l3-3 3 3 5-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M14 8h4v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                            <span>{translatedText.salleMarches}</span>
                            {!effectiveCollapsed && <span style={{ marginLeft: 'auto', fontSize: 10, fontWeight: 700, background: 'linear-gradient(135deg, #C43A92, #EF4D7A)', color: 'white', padding: '2px 8px', borderRadius: 12, letterSpacing: 0.5, textTransform: 'uppercase' as const }}>New</span>}
                        </Link>

                        {/* Market Analysis / Veille Stratégique — pro+ only */}
                        {isPro && <Link to="/market-analysis"
                                        className={`sidebar-link ${isActive("/market-analysis") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.marketAnalysis)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon">
                                <path
                                    d="M3 12V19C3 19.5304 3.21071 20.0391 3.58579 20.4142C3.96086 20.7893 4.46957 21 5 21H19C19.5304 21 20.0391 20.7893 20.4142 20.4142C20.7893 20.0391 21 19.5304 21 19V12"
                                    stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                    strokeLinejoin="round"/>
                                <path d="M21 12L13.5 5L9.5 9" stroke="currentColor" strokeWidth="1.5"
                                      strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M3 12H21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                      strokeLinejoin="round"/>
                                <path d="M9 12V17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                      strokeLinejoin="round"/>
                                <path d="M15 12V17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                      strokeLinejoin="round"/>
                                <path d="M3 7L6 4L9 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                      strokeLinejoin="round"/>
                            </svg>
                            <span>{translatedText.marketAnalysis}</span>
                        </Link>}

                        {showInternalFeatures && <Link to="/workspaces" className={`sidebar-link ${isActive("/workspaces") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.workspaces)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon">
                                <g clipPath="url(#clip0_82_1737)">
                                    <path
                                        d="M5 19L7.757 11.649C7.82844 11.4584 7.95632 11.2942 8.12357 11.1782C8.29082 11.0623 8.48948 11.0001 8.693 11H21M5 19H19.026C19.4913 18.9999 19.942 18.8375 20.3004 18.5409C20.6589 18.2443 20.9028 17.832 20.99 17.375L21.986 12.164C22.0098 12.0208 22.0022 11.8741 21.9636 11.7342C21.925 11.5943 21.8564 11.4644 21.7626 11.3536C21.6688 11.2429 21.5519 11.1539 21.4203 11.0928C21.2886 11.0317 21.1452 11.0001 21 11M5 19C4.46957 19 3.96086 18.7893 3.58579 18.4142C3.21071 18.0391 3 17.5304 3 17V6C3 5.46957 3.21071 4.96086 3.58579 4.58579C3.96086 4.21071 4.46957 4 5 4H9L12 7H19C19.5304 7 20.0391 7.21071 20.4142 7.58579C20.7893 7.96086 21 8.46957 21 9V11"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_82_1737">
                                        <rect width="24" height="24" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>
                            <span>{translatedText.workspaces}</span>
                        </Link>}

                        {/* Catalogue Agents — visible pour tous les plans Pro+ */}
                        {isPro && <Link to="/agents" className={`sidebar-link ${isActive("/agents") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.agents)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon">
                                <g clipPath="url(#clip0_82_1747)">
                                    <path
                                        d="M15.5 13C14.5717 13 13.6815 13.3687 13.0251 14.0251C12.3687 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 12.3687 19.3185 13.0251 19.9749C13.6815 20.6313 14.5717 21 15.5 21C16.4283 21 17.3185 20.6313 17.9749 19.9749C18.6313 19.3185 19 18.4283 19 17.5V15.7"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M8.5 13C9.42826 13 10.3185 13.3687 10.9749 14.0251C11.6313 14.6815 12 15.5717 12 16.5V17.5C12 18.4283 11.6313 19.3185 10.9749 19.9749C10.3185 20.6313 9.42826 21 8.5 21C7.57174 21 6.6815 20.6313 6.02513 19.9749C5.36875 19.3185 5 18.4283 5 17.5V15.7"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M17.5 16C18.4283 16 19.3185 15.6313 19.9749 14.9749C20.6313 14.3185 21 13.4283 21 12.5C21 11.5717 20.6313 10.6815 19.9749 10.0251C19.3185 9.36875 18.4283 9 17.5 9H17"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M19 9.3V6.5C19 5.57174 18.6313 4.6815 17.9749 4.02513C17.3185 3.36875 16.4283 3 15.5 3C14.5717 3 13.6815 3.36875 13.0251 4.02513C12.3687 4.6815 12 5.57174 12 6.5"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M6.5 16C5.57174 16 4.6815 15.6313 4.02513 14.9749C3.36875 14.3185 3 13.4283 3 12.5C3 11.5717 3.36875 10.6815 4.02513 10.0251C4.6815 9.36875 5.57174 9 6.5 9H7"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M5 9.3V6.5C5 5.57174 5.36875 4.6815 6.02513 4.02513C6.6815 3.36875 7.57174 3 8.5 3C9.42826 3 10.3185 3.36875 10.9749 4.02513C11.6313 4.6815 12 5.57174 12 6.5V16.5"
                                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_82_1747">
                                        <rect width="24" height="24" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>
                            <span>{translatedText.agents}</span>
                        </Link>}

                        {showInternalFeatures && <Link to="/agent-teams" className={`sidebar-link ${isActive("/agent-teams") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.agentTeams)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon" stroke="currentColor" strokeWidth="1.5"
                                 strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="5" r="2" />
                                <circle cx="5" cy="19" r="2" />
                                <circle cx="19" cy="19" r="2" />
                                <line x1="12" y1="7" x2="5" y2="17" />
                                <line x1="12" y1="7" x2="19" y2="17" />
                                <line x1="5" y1="19" x2="19" y2="19" />
                            </svg>
                            <span>{translatedText.agentTeams}</span>
                        </Link>}

                        <Link to="/translate" className={`sidebar-link ${isActive("/translate") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.translator)} onMouseLeave={handleTooltipLeave}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                 fill="none" className="nav-icon">
                                <g clipPath="url(#clip0_82_1757)">
                                    <path
                                        d="M3 12C3 13.1819 3.23279 14.3522 3.68508 15.4442C4.13738 16.5361 4.80031 17.5282 5.63604 18.364C6.47177 19.1997 7.46392 19.8626 8.55585 20.3149C9.64778 20.7672 10.8181 21 12 21C13.1819 21 14.3522 20.7672 15.4442 20.3149C16.5361 19.8626 17.5282 19.1997 18.364 18.364C19.1997 17.5282 19.8626 16.5361 20.3149 15.4442C20.7672 14.3522 21 13.1819 21 12C21 9.61305 20.0518 7.32387 18.364 5.63604C16.6761 3.94821 14.3869 3 12 3C9.61305 3 7.32387 3.94821 5.63604 5.63604C3.94821 7.32387 3 9.61305 3 12Z"
                                        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path d="M3.6001 9H20.4001" stroke="currentColor" strokeWidth="1.7"
                                          strokeLinecap="round" strokeLinejoin="round"/>
                                    <path d="M3.6001 15H20.4001" stroke="currentColor" strokeWidth="1.7"
                                          strokeLinecap="round" strokeLinejoin="round"/>
                                    <path
                                        d="M11.5002 3C9.8155 5.69961 8.92236 8.81787 8.92236 12C8.92236 15.1821 9.8155 18.3004 11.5002 21"
                                        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                    <path
                                        d="M12.5 3C14.1847 5.69961 15.0778 8.81787 15.0778 12C15.0778 15.1821 14.1847 18.3004 12.5 21"
                                        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
                                        strokeLinejoin="round"/>
                                </g>
                                <defs>
                                    <clipPath id="clip0_82_1757">
                                        <rect width="24" height="24" fill="white"/>
                                    </clipPath>
                                </defs>
                            </svg>
                            <span>{translatedText.translator}</span>
                        </Link>

                        {/* Fatoora AI moved to the agent catalogue (/agents) — see AgentsList. */}

                        {/* Calendar — Microsoft 365 events for the current user.
                            Available to every authenticated plan; the page shows a
                            "Connect Microsoft 365" CTA if the user hasn't linked
                            their account yet from /profile. */}
                        <Link
                            to="/calendar"
                            className={`sidebar-link ${isActive("/calendar") ? "active" : ""}`}
                            onClick={handleMobileNavClick}
                            onMouseEnter={(e) => handleTooltipEnter(e, translatedText.calendar)}
                            onMouseLeave={handleTooltipLeave}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" className="nav-icon">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                <line x1="16" y1="2" x2="16" y2="6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                <line x1="8" y1="2" x2="8" y2="6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                <line x1="3" y1="10" x2="21" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                            </svg>
                            <span>{translatedText.calendar}</span>
                        </Link>

                        {canSeeAdmin && (
                            <Link to="/admin" className={`sidebar-link ${isActive("/admin") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.admin)} onMouseLeave={handleTooltipLeave}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                     fill="none" className="nav-icon">
                                    <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"
                                          stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                                          strokeLinejoin="round"/>
                                </svg>
                                <span>{translatedText.admin}</span>
                            </Link>
                        )}

                        {canSeeAdmin && (
                            <Link to="/admin/registrations" className={`sidebar-link ${isActive("/admin/registrations") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, "Inscriptions SaaS")} onMouseLeave={handleTooltipLeave}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                     fill="none" className="nav-icon">
                                    <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                    <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.5"/>
                                    <path d="M19 8v6M22 11h-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                                <span>Inscriptions</span>
                            </Link>
                        )}

                        {isSuperAdmin && (
                            <Link to="/superadmin"
                                  className={`sidebar-link ${isActive("/superadmin") ? "active" : ""}`} onClick={handleMobileNavClick} onMouseEnter={(e) => handleTooltipEnter(e, translatedText.superAdmin)} onMouseLeave={handleTooltipLeave}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
                                     fill="none" className="nav-icon">
                                    <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z" stroke="currentColor"
                                          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                                <span>{translatedText.superAdmin}</span>
                            </Link>
                        )}

                        {/* Bouton de collapse */}
                    </nav>

                    {/* Resizable splitter + Conversation panel — only on conversation routes */}
                    {isConversationRoute && !effectiveCollapsed && (
                        <>
                            <div
                                className="sidebar-splitter"
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    const startY = e.clientY;
                                    const nav = e.currentTarget.previousElementSibling as HTMLElement;
                                    const startHeight = nav.getBoundingClientRect().height;

                                    const onMouseMove = (ev: MouseEvent) => {
                                        const delta = ev.clientY - startY;
                                        const newHeight = Math.max(80, Math.min(startHeight + delta, window.innerHeight * 0.6));
                                        nav.style.maxHeight = `${newHeight}px`;
                                        nav.style.minHeight = `${newHeight}px`;
                                    };

                                    const onMouseUp = () => {
                                        document.removeEventListener('mousemove', onMouseMove);
                                        document.removeEventListener('mouseup', onMouseUp);
                                        document.body.style.cursor = '';
                                        document.body.style.userSelect = '';
                                    };

                                    document.body.style.cursor = 'row-resize';
                                    document.body.style.userSelect = 'none';
                                    document.addEventListener('mousemove', onMouseMove);
                                    document.addEventListener('mouseup', onMouseUp);
                                }}
                            >
                                <div className="sidebar-splitter__handle" />
                            </div>
                            <ConversationPanel
                                onSelectConversation={() => {
                                    if (isMobile) {
                                        setMobileDrawerOpen(false);
                                        setIsCollapsed(true);
                                    }
                                }}
                            />
                        </>
                    )}
                </div>

                {/* Collapse toggle — outside scrollable area so always visible */}
                {!isMobile && (
                    <div className="sidebar-collapse-toggle" onClick={() => setIsCollapsed(!isCollapsed)}>
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="24"
                            height="24"
                            viewBox="0 0 24 24"
                            fill="none"
                            style={{transform: effectiveCollapsed ? 'rotate(180deg)' : 'rotate(0deg)'}}
                        >
                            <g clipPath="url(#clip0_290_2847)">
                                <path d="M11 7L6 12L11 17" stroke="#C43A92" strokeWidth="1.5"
                                      strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M17 7L12 12L17 17" stroke="#C43A92" strokeWidth="1.5"
                                      strokeLinecap="round" strokeLinejoin="round"/>
                            </g>
                            <defs>
                                <clipPath id="clip0_290_2847">
                                    <rect width="24" height="24" fill="white"/>
                                </clipPath>
                            </defs>
                        </svg>
                    </div>
                )}

                {/* Fixed tooltip for collapsed sidebar */}
                {tooltip && (
                    <div style={{
                        position: 'fixed',
                        top: tooltip.top,
                        left: tooltip.left,
                        transform: 'translateY(-50%)',
                        background: '#fff',
                        color: '#C43A92',
                        fontSize: '13px',
                        fontWeight: 500,
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid #F0F0F0',
                        boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.08)',
                        whiteSpace: 'nowrap' as const,
                        zIndex: 9999,
                        pointerEvents: 'none' as const,
                    }}>
                        {tooltip.text}
                    </div>
                )}
            </aside>
        </>
    );
};

export default Sidebar;