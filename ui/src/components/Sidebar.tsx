import React, {useCallback, useEffect, useRef, useState} from "react";
import {Link, useLocation, useNavigate} from "react-router-dom";
import {Plus, Search, MessageSquare, FolderKanban, Code, Palette, ChevronDown, MoreHorizontal} from "lucide-react";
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

    const [isCollapsed, setIsCollapsed] = useState(false); // Changé: false par défaut (étendu)
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [showProfileDropdown, setShowProfileDropdown] = useState(false);
    const [showLanguageDropdown, setShowLanguageDropdown] = useState(false);
    const [selectedLanguage, setSelectedLanguage] = useState<string>("Français");
    const { theme, toggleTheme } = useThemeContext();
    const { designMode, toggleDesignMode } = useDesignModeContext();

    const { isConversationRoute } = useConversationSidebar();

    // Sections pour l'accordéon Claude-like
    const [openSections, setOpenSections] = useState({
        discussions: true,
        projets: false,
        code: false,
        personnaliser: false,
        design: false,
        plus: false
    });

    const toggleSection = (section: keyof typeof openSections) => {
        setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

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

    const [profileImage, setProfileImage] = useState<string | null>(null);

    const {userId, isAuthenticated, plan, email} = useKeycloakUser();

    useEffect(() => {
        if (keycloak.tokenParsed) {
            setUserProfile(keycloak.tokenParsed);
        }

        const savedLanguage = localStorage.getItem("selectedLanguage");
        if (savedLanguage) {
            setSelectedLanguage(savedLanguage);
        }
    }, []);

    const fetchUserProfile = useCallback(async () => {
        if (!isAuthenticated || !userId) return;
        try {
            const data = await getUser(userId);
            setApiUser(data as User);
            setProfileImage((data as User).profile_image_url || null);
        } catch (err) {
            console.error("Sidebar: failed to fetch API user", err);
        }
    }, [userId, isAuthenticated]);

    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 769;
            setIsMobile(mobile);
            if (mobile && !isCollapsed) {
                setIsCollapsed(true);
            }
        };

        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [isCollapsed]);

    useEffect(() => {
        fetchUserProfile();

        const onProfileUpdated = () => {
            fetchUserProfile();
        };
        window.addEventListener("profile-updated", onProfileUpdated);
        return () => {
            window.removeEventListener("profile-updated", onProfileUpdated);
        };
    }, [fetchUserProfile]);

    const roles: string[] = (userProfile as any)?.realm_access?.roles || [];
    const backendRole = apiUser?.role || "";
    const isAdmin = roles.includes("admin") || backendRole === "admin";
    const isSuperAdmin = roles.includes("super_admin") || backendRole === "super_admin";
    const isMindstateTeam = !!(email && email.endsWith("@mindstate.tech"));
    const canSeeAdmin = isAdmin || isSuperAdmin;

    const getInitials = () => {
        if (apiUser?.first_name || apiUser?.last_name) {
            const first = apiUser.first_name?.charAt(0) || "";
            const last = apiUser.last_name?.charAt(0) || "";
            return (first + last).toUpperCase() || "A";
        }
        if (!userProfile) return "A";
        const first = userProfile.given_name?.charAt(0) || (userProfile as any).preferred_username?.charAt(0) || "";
        const last = userProfile.family_name?.charAt(0) || "";
        return (first + last).toUpperCase() || "A";
    };

    const getFullName = () => {
        if (apiUser && (apiUser.first_name || apiUser.last_name)) {
            return `${apiUser.first_name || ""}${apiUser.last_name ? " " + apiUser.last_name : ""}`.trim();
        }
        if (!userProfile) return "Username";
        if (userProfile.given_name)
            return userProfile.given_name + (userProfile.family_name ? " " + userProfile.family_name : "");
        return (userProfile as any).preferred_username || "Username";
    };

    const getRole = () => {
        if (apiUser?.role) {
            if (apiUser.role === "super_admin") return "Super Admin";
            if (apiUser.role === "admin") return "Admin";
            return apiUser.role;
        }
        if (isSuperAdmin) return "Super Admin";
        if (isAdmin) return "Admin";
        return "Utilisateur";
    };

    const isActive = (path: string) => location.pathname.startsWith(path);

    const userPlan = plan || apiUser?.plan || 'starter';
    const isLegacyOrAdmin = canSeeAdmin || isMindstateTeam;
    const isTrial = userPlan === 'trial';
    const isPro = canSeeAdmin || isMindstateTeam || isTrial || userPlan === 'pro' || userPlan === 'enterprise';
    const isStarter = !isPro;
    const showInternalFeatures = canSeeAdmin || isMindstateTeam;
    const hasFullAccess = canSeeAdmin || isMindstateTeam;

    const handleProfileClick = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setShowProfileDropdown(!showProfileDropdown);
        setShowLanguageDropdown(false);
    };

    const [tooltip, setTooltip] = useState<{text: string; top: number; left: number} | null>(null);

    const handleTooltipEnter = (e: React.MouseEvent, text: string) => {
        if (!isCollapsed || (isMobile && mobileDrawerOpen)) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setTooltip({ text, top: rect.top + rect.height / 2, left: rect.right + 12 });
    };

    const handleTooltipLeave = () => setTooltip(null);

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
                newConversation: "New conversation",
                search: "Search",
                discussions: "Discussions",
                projects: "Projects",
                code: "Code",
                customize: "Customize",
                design: "Design",
                more: "More",
                recent: "Recent"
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
                newConversation: "Nouvelle conversation",
                search: "Rechercher",
                discussions: "Discussions",
                projects: "Projets",
                code: "Code",
                customize: "Personnaliser",
                design: "Design",
                more: "Plus",
                recent: "Récents"
            }
        };

        const languageCode = languages.find(lang => lang.name === selectedLanguage)?.code || "fr";
        return translations[languageCode] || translations.fr;
    };

    const translatedText = getTranslatedText();

    const copyToClipboard = (text?: string) => {
        if (!text) return;
        navigator.clipboard.writeText(text).then(() => {
            alert("ID copié dans le presse-papier !");
        });
    };

    const effectiveCollapsed = isMobile ? !mobileDrawerOpen : isCollapsed;

    // Conversations récentes (exemple - à connecter avec vos données réelles)
    const recentConversations = [
        "Initial contact",
        "Incomplete message clarification",
        "Sans titre",
        "Casual greeting",
        "Sprite sheet animation pour enn...",
        "Conversation initiale",
        "Idée de projet pour présenter au...",
        "Connexion GitHub",
        "Lancer Claude depuis le termina...",
        "Coût d'hébergement d'un modèl...",
        "Durée estimée d'une tâche",
        "Alternatives GPU cloud moins c..."
    ];

    return (
        <>
            {isMobile && (
                <button
                    className="mobile-hamburger-btn"
                    onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
                    aria-label="Toggle menu"
                >
                    {mobileDrawerOpen ? "\u2715" : "\u2630"}
                </button>
            )}

            {isMobile && mobileDrawerOpen && (
                <div
                    className="mobile-sidebar-backdrop"
                    onClick={() => setMobileDrawerOpen(false)}
                />
            )}

            <aside className={`sidebar ${effectiveCollapsed ? "collapsed" : ""}`}>
                {/* Logo section - style Claude */}
                <div className={`sidebar-logo-container ${effectiveCollapsed ? "collapsed" : ""}`}>
                    {effectiveCollapsed ? (
                        <div className="logo-icon" onClick={() => window.open("https://www.mindstate.tech/", "_blank")}>
                            <img src={lastFavImage} alt="MindState AI" className="w-10 h-10 object-contain" />
                        </div>
                    ) : (
                        <div className="logo-expanded" onClick={() => window.open("https://www.mindstate.tech/", "_blank")}>
                            <span className="logo-name">Claude</span>
                        </div>
                    )}
                </div>

                <div className="sidebar-main-content">
                    {/* Nouvelle conversation - style Claude */}
                    <button onClick={() => navigate("/convers/new")} className="new-convo-btn">
                        <Plus size={18} />
                        <span>{translatedText.newConversation}</span>
                    </button>

                    {/* Recherche */}
                    <div className="search-container">
                        <Search size={16} className="search-icon" />
                        <input type="text" placeholder={translatedText.search} className="search-input" />
                    </div>

                    {/* Sections accordéon style Claude */}
                    <div className="sidebar-sections">
                        {/* Discussions */}
                        <div className="sidebar-section">
                            <div className="section-header" onClick={() => toggleSection('discussions')}>
                                <MessageSquare size={18} />
                                <span>{translatedText.discussions}</span>
                                <ChevronDown size={14} className={`chevron ${openSections.discussions ? 'rotated' : ''}`} />
                            </div>
                            {openSections.discussions && (
                                <div className="section-content">
                                    {/* Contenu des discussions */}
                                </div>
                            )}
                        </div>

                        {/* Projets */}
                        <div className="sidebar-section">
                            <div className="section-header" onClick={() => toggleSection('projets')}>
                                <FolderKanban size={18} />
                                <span>{translatedText.projects}</span>
                                <ChevronDown size={14} className={`chevron ${openSections.projets ? 'rotated' : ''}`} />
                            </div>
                            {openSections.projets && (
                                <div className="section-content">
                                    {/* Contenu des projets */}
                                </div>
                            )}
                        </div>

                        {/* Code */}
                        <div className="sidebar-section">
                            <div className="section-header" onClick={() => toggleSection('code')}>
                                <Code size={18} />
                                <span>{translatedText.code}</span>
                                <ChevronDown size={14} className={`chevron ${openSections.code ? 'rotated' : ''}`} />
                            </div>
                            {openSections.code && (
                                <div className="section-content">
                                    {/* Contenu code */}
                                </div>
                            )}
                        </div>

                        {/* Personnaliser */}
                        <div className="sidebar-section">
                            <div className="section-header" onClick={() => toggleSection('personnaliser')}>
                                <Palette size={18} />
                                <span>{translatedText.customize}</span>
                                <ChevronDown size={14} className={`chevron ${openSections.personnaliser ? 'rotated' : ''}`} />
                            </div>
                            {openSections.personnaliser && (
                                <div className="section-content">
                                    {/* Contenu personnalisation */}
                                </div>
                            )}
                        </div>

                        {/* Design */}
                        <div className="sidebar-section">
                            <div className="section-header" onClick={() => toggleSection('design')}>
                                <Palette size={18} />
                                <span>{translatedText.design}</span>
                                <ChevronDown size={14} className={`chevron ${openSections.design ? 'rotated' : ''}`} />
                            </div>
                            {openSections.design && (
                                <div className="section-content">
                                    {/* Contenu design */}
                                </div>
                            )}
                        </div>

                        {/* Plus */}
                        <div className="sidebar-section">
                            <div className="section-header" onClick={() => toggleSection('plus')}>
                                <MoreHorizontal size={18} />
                                <span>{translatedText.more}</span>
                                <ChevronDown size={14} className={`chevron ${openSections.plus ? 'rotated' : ''}`} />
                            </div>
                            {openSections.plus && (
                                <div className="section-content">
                                    {/* Contenu plus */}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Section Récents - style Claude */}
                    <div className="recent-section">
                        <div className="recent-header">
                            <span>{translatedText.recent}</span>
                        </div>
                        <div className="recent-list">
                            {recentConversations.map((conv, index) => (
                                <div key={index} className="recent-item" onClick={() => navigate("/convers")}>
                                    <MessageSquare size={14} />
                                    <span>{conv}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Profil utilisateur en bas */}
                    <div className="profile-section" ref={profileSectionRef}>
                        <div className="user-profile-container" onClick={handleProfileClick}>
                            <div className="user-avatar">
                                {profileImage ? (
                                    <img src={profileImage} alt="Profile" className="avatar-image-sidebar" />
                                ) : (
                                    <span className="avatar-text">{getInitials()}</span>
                                )}
                            </div>
                            <div className="user-info">
                                <div className="user-name">{getFullName()}</div>
                                <div className="user-role">{getRole()}</div>
                            </div>
                        </div>

                        {showProfileDropdown && (
                            <div className="profile-dropdown" style={getDropdownPosition()}>
                                <div className="profile-dropdown-container">
                                    <div className="dropdown-content">
                                        <div className="dropdown-item" onClick={handleNavigateToProfile}>
                                            <span>{translatedText.profile}</span>
                                        </div>
                                        <div className="dropdown-item with-submenu" onClick={handleLanguageClick}>
                                            <div className="item-content">
                                                <span>{selectedLanguage}</span>
                                                <ChevronDown size={14} />
                                            </div>
                                        </div>
                                        <div className="dropdown-item" onClick={toggleTheme}>
                                            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                                        </div>
                                        <div className="dropdown-item logout-item" onClick={handleLogout}>
                                            <span>{translatedText.logout}</span>
                                        </div>
                                    </div>
                                </div>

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
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {tooltip && (
                    <div style={{
                        position: 'fixed',
                        top: tooltip.top,
                        left: tooltip.left,
                        transform: 'translateY(-50%)',
                        background: '#fff',
                        color: '#C43A92',
                        fontSize: '13px',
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