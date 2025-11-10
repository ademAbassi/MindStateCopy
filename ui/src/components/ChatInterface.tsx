import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
    FaMicrophone,
    FaUpload,
    FaUserPlus,
    FaGlobe,
    FaComments,
    FaFolder,
    FaUserShield,
} from "react-icons/fa";
import { Bot, Plus } from "lucide-react";

export default function ChatInterface({
                                          agentId,
                                          onAddAgentClick,
                                      }: {
    agentId: string | null;
    onAddAgentClick: () => void;
}) {
    const [input, setInput] = useState("");
    const [language, setLanguage] = useState("en");
    const fileRef = useRef<HTMLInputElement | null>(null);

    const handleUpload = () => fileRef.current?.click();

    const toggleLanguage = () => {
        setLanguage((prev) => (prev === "fr" ? "en" : "fr"));
    };

    return (
        <div className="min-h-screen bg-[color:var(--gray-light)] flex flex-col">
            {/* === HEADER === */}
            <header className="flex items-center justify-between px-10 py-4 border-b border-gray-200 bg-[color:var(--white)]">
                <div className="flex items-center gap-2">
                    <img src="/MSAI.png" alt="MindState AI" className="h-10 w-auto" />
                    {/*<span className="text-[color:var(--black-soft)] font-semibold text-xl">*/}
                    {/*    Chat Bot*/}
                    {/*</span>*/}
                </div>

                <nav className="flex items-center gap-10 text-[color:var(--black-soft)] font-medium">
                    <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)]">
                        <FaComments className="text-[color:var(--orange)]" />
                        <span>Conversations</span>
                    </div>
                    <Link to="/workspaces">
                    <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)]">
                        <FaFolder className="text-[color:var(--orange)]" />
                        <span>Workspaces</span>
                    </div>
                    </Link>

                    <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)]">
                        <Bot className="text-[color:var(--orange)] w-4 h-4" />
                        <span>Agents</span>
                    </div>

                    <button
                        onClick={onAddAgentClick}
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
                    <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)]">
                        <FaGlobe className="text-[color:var(--orange)]" />
                        <span>Translator</span>
                    </div>
                    </Link>
                    <div className="flex items-center gap-2 cursor-pointer hover:text-[color:var(--orange)]">
                        <FaUserShield className="text-[color:var(--orange)]" />
                        <span>Admin</span>
                    </div>
                </nav>

                <div className="flex items-center gap-4">
                    {/* === Language Toggle === */}
                    <button
                        onClick={toggleLanguage}
                        className={`flex items-center gap-2 px-3 py-1 border rounded-xl transition font-medium
    ${language === "fr"
                            ? "bg-[color:var(--orange)] text-[color:var(--white)] border-[color:var(--orange)]"
                            : "bg-[color:var(--white)] text-[color:var(--black-soft)] border-[color:var(--orange)] hover:bg-[color:var(--orange)] hover:text-[color:var(--white)]"}
  `}
                    >
                        <FaGlobe
                            className={`${language === "fr" ? "text-[color:var(--white)]" : "text-[color:var(--orange)]"}`}
                        />
                        <span>{language === "fr" ? "FR" : "EN"}</span>
                    </button>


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
                </div>
            </header>

            {/* === BODY === */}
            <main className="flex-1 flex flex-col items-center justify-center text-center px-4">
                <h1 className="text-4xl font-bold text-[color:var(--orange)] mb-10">
                    How can I help you?
                </h1>

                {/* Workspace dropdown */}
                <div className="mb-8">
                    <select className="border-2 border-[color:var(--orange)] rounded-2xl py-2 px-4 text-[color:var(--black-soft)] shadow-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--orange)]">
                        <option>New workspace</option>
                    </select>
                </div>

                {/* Chat input section */}
                <div className="w-full max-w-3xl relative">
                    <div className="border-2 border-[color:var(--orange)] rounded-2xl shadow-md flex items-center py-3 px-4 bg-[color:var(--white)]">
                        <input
                            type="text"
                            placeholder="Type your question..."
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            className="flex-1 outline-none text-[color:var(--black-soft)] text-lg placeholder-gray-400"
                        />

                        <div className="flex items-center gap-3">
                            <button className="bg-[color:var(--orange)] text-[color:var(--white)] px-3 py-1 rounded-xl text-sm font-semibold hover:scale-105 shadow-md transition">
                                Think
                            </button>

                            <button className="bg-orange-100 text-[color:var(--orange)] px-3 py-1 rounded-xl text-sm font-medium hover:bg-orange-200 transition">
                                Web
                            </button>

                            <select className="border border-gray-300 rounded-xl px-2 py-1 text-sm text-gray-600">
                                <option>gpt-4.1</option>
                                <option>gpt-4</option>
                            </select>

                            {/* === Action icons === */}
                            <button
                                onClick={handleUpload}
                                className="icon-btn hover:scale-110 transition"
                                title="Upload file"
                            >
                                <FaUpload className="w-4 h-4" />
                            </button>

                            <button
                                className="icon-btn hover:scale-110 transition"
                                title="Voice input"
                            >
                                <FaMicrophone className="w-4 h-4" />
                            </button>

                            <button
                                className="icon-btn hover:scale-110 transition"
                                title="Add user"
                            >
                                <FaUserPlus className="w-4 h-4" />
                            </button>

                            <input type="file" ref={fileRef} onChange={() => {}} />
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
