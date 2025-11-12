import React, { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaComments, FaFolder, FaGlobe, FaUserShield } from "react-icons/fa";
import { Bot, Plus } from "lucide-react";

const Header: React.FC = () => {
  const navigate = useNavigate();
  const [language, setLanguage] = useState<"fr" | "en">("fr");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const toggleLanguage = () => {
    setLanguage((prev) => (prev === "fr" ? "en" : "fr"));
  };

  return (
    <header className="flex items-center justify-between px-10 py-4 border-b border-gray-200 bg-[color:var(--white)] shadow-sm">
      {/* === Left: Logo === */}
      <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate("/")}>
        <img src="/MSAI.png" alt="MindState AI" className="h-[60px] w-auto" />
      </div>

      {/* === Center: Navigation === */}
      <nav className="flex items-center gap-10 text-[color:var(--black-soft)] font-medium">
        <Link to="/conversations">
          <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)] transition-all duration-200">
            <FaComments className="text-[color:var(--orange)]" />
            <span>Conversations</span>
          </div>
        </Link>

        <Link to="/workspaces">
          <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)] transition-all duration-200">
            <FaFolder className="text-[color:var(--orange)]" />
            <span>Workspaces</span>
          </div>
        </Link>

        <Link to="/agents">
          <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)] transition-all duration-200">
            <Bot className="text-[color:var(--orange)] w-4 h-4" />
            <span>Agents</span>
          </div>
        </Link>

        {/* === Add Agent Button === */}
        <button
          onClick={() => navigate("/agent")}
          title="Add Bot Agent"
          className="relative flex items-center justify-center gap-1 p-2.5 rounded-full
            border-2 border-[color:var(--orange)]
            bg-[color:var(--white)] text-[color:var(--orange)]
            hover:bg-[color:var(--orange)] hover:text-[color:var(--white)]
            shadow-md transition-all duration-300 hover:scale-110"
        >
          <Bot className="w-4 h-4" />
          <Plus className="w-3 h-3 absolute -right-1 -top-1 bg-[color:var(--orange)] text-[color:var(--white)] rounded-full p-[2px] shadow-sm" />
        </button>

        <Link to="/translate">
          <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)] transition-all duration-200">
            <FaGlobe className="text-[color:var(--orange)]" />
            <span>Translator</span>
          </div>
        </Link>

        <Link to="/admin">
          <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)] transition-all duration-200">
            <FaUserShield className="text-[color:var(--orange)]" />
            <span>Admin</span>
          </div>
        </Link>
      </nav>

      {/* === Right: Language Toggle + User === */}
      <div className="flex items-center gap-4">
        {/* Language Toggle */}
        <button
          onClick={toggleLanguage}
          className={`flex items-center gap-2 px-3 py-1 border rounded-xl transition font-medium
            ${
              language === "fr"
                ? "bg-[color:var(--orange)] text-[color:var(--white)] border-[color:var(--orange)]"
                : "bg-[color:var(--white)] text-[color:var(--black-soft)] border-[color:var(--orange)] hover:bg-[color:var(--orange)] hover:text-[color:var(--white)]"
            }`}
        >
          <FaGlobe
            className={`${
              language === "fr"
                ? "text-[color:var(--white)]"
                : "text-[color:var(--orange)]"
            }`}
          />
          <span>{language === "fr" ? "FR" : "EN"}</span>
        </button>

        {/* User Profile */}
        <Link to="/profile">
        <div className="flex items-center gap-3">
          <img
            src="https://cdn-icons-png.flaticon.com/512/149/149071.png"
            alt="user"
            className="w-8 h-8 rounded-full"
          />
          <span className="font-semibold text-[color:var(--black-soft)]">
            Hello Admin
          </span>
        </div>
        </Link>
      </div>
    </header>
  );
};

export default Header;
