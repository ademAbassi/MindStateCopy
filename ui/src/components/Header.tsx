import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { 
  MessageSquare, 
  FolderOpen, 
  Bot, 
  Plus, 
  Globe, 
  Shield,
  User,
  ChevronDown,
  Crown
} from "lucide-react";
import { getKeycloak } from "../auth/keycloak-singleton.ts";

const keycloak = getKeycloak();  // ← shared instance
import { KeycloakTokenParsed } from "keycloak-js";
import "./Header.css";

const Header: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [language, setLanguage] = useState<"fr" | "en">("fr");
  const [userProfile, setUserProfile] = useState<KeycloakTokenParsed | null>(null);

  useEffect(() => {
    if (keycloak.tokenParsed) {
      setUserProfile(keycloak.tokenParsed);
    }
  }, []);

  // ---- ROLES FROM TOKEN ----
  const roles: string[] = userProfile?.realm_access?.roles || [];
  const isAdmin = roles.includes("admin");
  const isSuperAdmin = roles.includes("super_admin");
  const canSeeAdmin = isAdmin || isSuperAdmin;

  // Récupérer seulement le nom de famille
  const getFirstName = () => {
    if (!userProfile) return "User";
    
    if (userProfile.given_name) {
      return userProfile.given_name;
    }
    
    if (userProfile.display_name) {
      const nameParts = userProfile.display_name.split(' ');
      return nameParts[0];
    }
    
    return userProfile.preferred_username || "User";
  };

  const firstName = getFirstName();

  const toggleLanguage = () => {
    setLanguage((prev) => (prev === "fr" ? "en" : "fr"));
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="header">
      <div className="header-container">
        {/* Navigation Section */}
        <nav className="header-nav">
          {/* Logos cliquables */}
          <div className="nav-logo">
            <a
              href="https://www.mindstate.tech"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img
                src="/MSAI.png"
                alt="MindState AI"
                className="logo-image ms-logo"
              />
            </a>

            <a
              href="https://www.inetum.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img
                src="/inetum.png"
                alt="Inetum"
                className="logo-image inetum-logo"
              />
            </a>
          </div>

          <Link 
            to="/convers" 
            className={`nav-link ${isActive("/convers") ? "active" : ""}`}
          >
            <MessageSquare className="nav-icon" />
            <span className="nav-text">Conversations</span>
          </Link>

          <Link 
            to="/workspaces" 
            className={`nav-link ${isActive("/workspaces") ? "active" : ""}`}
          >
            <FolderOpen className="nav-icon" />
            <span className="nav-text">Workspaces</span>
          </Link>

          <Link 
            to="/agents" 
            className={`nav-link ${isActive("/agents") ? "active" : ""}`}
          >
            <Bot className="nav-icon" />
            <span className="nav-text">Agents</span>
          </Link>

          {/* Add Agent Button */}
          <button
            onClick={() => navigate("/agent")}
            className="add-agent-btn"
            title="Create New Agent"
          >
            <Bot className="add-agent-icon" />
            <Plus className="add-agent-plus" />
          </button>

          <Link 
            to="/translate" 
            className={`nav-link ${isActive("/translate") ? "active" : ""}`}
          >
            <Globe className="nav-icon" />
            <span className="nav-text">Translator</span>
          </Link>

          {/* ADMIN ONLY */}
          {canSeeAdmin && (
            <Link 
              to="/admin" 
              className={`nav-link ${isActive("/admin") ? "active" : ""}`}
            >
              <Shield className="nav-icon" />
              <span className="nav-text">Admin</span>
            </Link>
          )}

          {/* SUPER_ADMIN ONLY */}
          {isSuperAdmin && (
            <Link 
              to="/superadmin" 
              className={`nav-link nav-link-superadmin ${isActive("/superadmin") ? "active" : ""}`}
            >
              <span className="relative inline-block w-5 h-5">
                <Crown 
                  className="absolute -top-1 -right-1 w-3 h-3 text-amber-500"
                  style={{ transform: "rotate(-12deg)" }}
                />
              </span>
              <span className="nav-text">SuperAdmin</span>
            </Link>
          )}
        </nav>

        {/* Header Actions */}
        <div className="header-actions">
          {/* Language Switcher */}
          <button
            onClick={toggleLanguage}
            className={`language-switcher ${language === "fr" ? "active" : ""}`}
          >
            <Globe className="language-icon" />
            <span className="language-text">{language.toUpperCase()}</span>
            <ChevronDown className="language-chevron" />
          </button>

          <Link to="/profile" className="user-profile">
            <div className="user-avatar">
              <User className="user-icon" />
            </div>
            <div className="user-info">
              <span className="user-lastname">Welcome {firstName}</span>
            </div>
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Header;
