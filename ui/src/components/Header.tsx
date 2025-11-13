import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  MessageSquare, 
  FolderOpen, 
  Bot, 
  Plus, 
  Globe, 
  Shield,
  User,
  ChevronDown
} from "lucide-react";
import "./Header.css";

const Header: React.FC = () => {
  const navigate = useNavigate();
  const [language, setLanguage] = useState<"fr" | "en">("fr");

  const toggleLanguage = () => {
    setLanguage((prev) => (prev === "fr" ? "en" : "fr"));
  };

  return (
    <header className="header">
      <div className="header-container">
        {/* Logo Section */}
        <div className="header-logo" onClick={() => navigate("/")}>
          <img src="/MSAI.png" alt="MindState AI" className="logo-image" />
        </div>

        {/* Navigation Section */}
        <nav className="header-nav">
          <Link to="/convers" className="nav-link">
            <MessageSquare className="nav-icon" />
            <span className="nav-text">Conversations</span>
          </Link>

          <Link to="/workspaces" className="nav-link">
            <FolderOpen className="nav-icon" />
            <span className="nav-text">Workspaces</span>
          </Link>

          <Link to="/agents" className="nav-link">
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

          <Link to="/translate" className="nav-link">
            <Globe className="nav-icon" />
            <span className="nav-text">Translator</span>
          </Link>

          <Link to="/admin" className="nav-link">
            <Shield className="nav-icon" />
            <span className="nav-text">Admin</span>
          </Link>
        </nav>

        {/* Right Section: Language & User */}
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

          {/* User Profile */}
          <Link to="/profile" className="user-profile">
            <div className="user-avatar">
              <User className="user-icon" />
            </div>
            <div className="user-info">
              <span className="user-greeting">Hello</span>
              <span className="user-name">Admin</span>
            </div>
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Header;
