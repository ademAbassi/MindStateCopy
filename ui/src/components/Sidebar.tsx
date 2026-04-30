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
                {/* Container du logo - EN HAUT */}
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
                    {/* Bouton Créer un agent — admin/legacy only */}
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
                                        d="M17.5 16C18.4283 16 19.3185 15.6313 19.9749 14.9749C20.6313 14.3185 21 13.4283 21 12.5C21 11.5717 20.6313 10.6815 19.9749 10.0251C19.3185 9.36875 18.428