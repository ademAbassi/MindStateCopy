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
  Crown,
  Bell
} from "lucide-react";
import keycloak from "../auth/keycloak";
import { KeycloakTokenParsed } from "keycloak-js";
import "./Sidebar.css";

const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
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

  // Get first name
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

  const getDisplayedRole = () => {
  if (isSuperAdmin) return "Super Admin";
  if (isAdmin) return "Admin";

  // If the user has other roles, show the first one
  if (roles.length > 0) return roles[0];

  return "Utilisateur";
};

const displayedRole = getDisplayedRole();

  const isActive = (path: string) => location.pathname === path;

  return (
    <aside className="sidebar">
      <div className="sidebar-container">
        {/* Logo Section */}
        <div className="sidebar-header">
          <div className="sidebar-logo" onClick={() => navigate("/")}>
            <div className="logo-container">
              <img src="/MSAI.png" alt="MindState AI" className="logo-main" />
              <img src="/inetum.png" alt="Inetum" className="logo-secondary" />
            </div>
          </div>
        </div>

        {/* Create Agent Button */}
        <div className="sidebar-create">
          <button
            onClick={() => navigate("/agent")}
            className="create-agent-btn"
          >
            <Plus className="create-icon" />
            <span className="create-text">Créer un agent</span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="sidebar-nav">
          <Link
            to="/convers"
            className={`sidebar-link ${isActive("/convers") ? "active" : ""}`}
          >
            <MessageSquare className="sidebar-icon" />
            <span className="sidebar-text">Conversations</span>
          </Link>

          <Link
            to="/workspaces"
            className={`sidebar-link ${isActive("/workspaces") ? "active" : ""}`}
          >
            <FolderOpen className="sidebar-icon" />
            <span className="sidebar-text">Espaces de travail</span>
          </Link>

          <Link
            to="/agents"
            className={`sidebar-link ${isActive("/agents") ? "active" : ""}`}
          >
            <Bot className="sidebar-icon" />
            <span className="sidebar-text">Agents</span>
          </Link>

          <Link
            to="/translate"
            className={`sidebar-link ${isActive("/translate") ? "active" : ""}`}
          >
            <Globe className="sidebar-icon" />
            <span className="sidebar-text">Traducteur IA</span>
          </Link>

          {/* Admin Links */}
          {canSeeAdmin && (
            <Link
              to="/admin"
              className={`sidebar-link ${isActive("/admin") ? "active" : ""}`}
            >
              <Shield className="sidebar-icon" />
              <span className="sidebar-text">Admin</span>
            </Link>
          )}

          {isSuperAdmin && (
            <Link
              to="/superadmin"
              className={`sidebar-link ${isActive("/superadmin") ? "active" : ""}`}
            >
              <Crown className="sidebar-icon" />
              <span className="sidebar-text">SuperAdmin</span>
            </Link>
          )}
        </nav>

        {/* Bottom Section - Notifications & User */}
        <div className="sidebar-footer">
          {/* Notifications */}
          <button className="sidebar-notification">
            <Bell className="notification-icon" />
            <span className="sidebar-text">Notifications</span>
          </button>

          {/* User Profile */}
          <Link to="/profile" className="sidebar-user">
            <div className="user-avatar">
              <User className="user-icon" />
            </div>
            <div className="user-details">
              <span className="user-name">{firstName}</span>
              <span className="user-role">{displayedRole}</span>
            </div>
          </Link>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
