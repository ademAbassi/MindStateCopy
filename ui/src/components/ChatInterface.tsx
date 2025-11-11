import { ChangeEvent, useEffect, useRef, useState } from "react";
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

import { sendMessage } from "../api/agents";
import { uploadToMinioWithEmbeddings } from "../api/documents";

interface Message {
    from: "user" | "assistant";
    text: string;
}

export default function ChatInterface({
                                          agentId,
                                          userId,
                                          onAddAgentClick,
                                      }: {
    agentId: number | string | null;
    userId: string;
    onAddAgentClick: () => void;
}) {
    const [input, setInput] = useState("");
    const [language, setLanguage] = useState("en");
    const [messages, setMessages] = useState<Message[]>([]);
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [uploadStatus, setUploadStatus] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages]);

    useEffect(() => {
        setMessages([]);
        setError(null);
        setUploadStatus(null);
    }, [agentId]);

    const handleUpload = () => fileRef.current?.click();

    const toggleLanguage = () => {
        setLanguage((prev) => (prev === "fr" ? "en" : "fr"));
    };

    const handleSend = async () => {
        if (!input.trim()) return;
        if (!agentId && agentId !== 0) {
            setError("Please select an agent before sending a message.");
            return;
        }

        const content = input.trim();
        setInput("");
        setError(null);
        setMessages((prev) => [...prev, { from: "user", text: content }]);
        setIsSending(true);

        try {
            const response = await sendMessage(agentId.toString(), content);
            const reply = response.reply || response.response || "(no reply)";
            setMessages((prev) => [...prev, { from: "assistant", text: reply }]);
        } catch (err: any) {
            setError(err?.response?.data?.detail || err.message || "Failed to send message");
        } finally {
            setIsSending(false);
        }
    };

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || (!agentId && agentId !== 0)) return;

        setUploadStatus("Uploading...");
        try {
            await uploadToMinioWithEmbeddings(userId, file);
            setUploadStatus(`Uploaded ${file.name}`);
        } catch (err: any) {
            setUploadStatus(err?.response?.data?.detail || err.message || "Upload failed");
        } finally {
            // reset input to allow uploading the same file again
            if (fileRef.current) {
                fileRef.current.value = "";
            }
        }
    };

    return (
        <div className="min-h-screen bg-[color:var(--gray-light)] flex flex-col">
            {/* === HEADER === */}
            <header className="flex items-center justify-between px-10 py-4 border-b border-gray-200 bg-[color:var(--white)]">
                <div className="flex items-center gap-2">
                    <img src="/MSAI.png" alt="MindState AI" className="h-10 w-auto" />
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
            <main className="flex-1 flex flex-col items-center px-4 py-10">
                <h1 className="text-4xl font-bold text-[color:var(--orange)] mb-6">
                    How can I help you?
                </h1>

                <div className="w-full max-w-4xl flex flex-col gap-6">
                    <div className="bg-white border border-[color:var(--orange)] rounded-2xl shadow-inner max-h-[420px] overflow-y-auto p-6">
                        {messages.length === 0 ? (
                            <p className="text-center text-[color:var(--black-soft)]">
                                Ask your first question to start a conversation.
                            </p>
                        ) : (
                            messages.map((msg, idx) => (
                                <div key={idx} className={`mb-4 flex ${msg.from === "user" ? "justify-end" : "justify-start"}`}>
                                    <div
                                        className={`max-w-[70%] px-4 py-2 rounded-2xl ${
                                            msg.from === "user"
                                                ? "bg-[color:var(--orange)] text-white"
                                                : "bg-gray-100 text-[color:var(--black-soft)]"
                                        }`}
                                    >
                                        {msg.text}
                                    </div>
                                </div>
                            ))
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    <div className="relative">
                        <div className="border-2 border-[color:var(--orange)] rounded-2xl shadow-md flex items-center py-3 px-4 bg-[color:var(--white)]">
                            <input
                                type="text"
                                placeholder={agentId ? "Type your question..." : "Select an agent to start chatting"}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        handleSend();
                                    }
                                }}
                                className="flex-1 outline-none text-[color:var(--black-soft)] text-lg placeholder-gray-400"
                                disabled={isSending || !agentId}
                            />

                            <div className="flex items-center gap-3">
                                <button
                                    onClick={handleSend}
                                    disabled={isSending || !agentId || !input.trim()}
                                    className="bg-[color:var(--orange)] text-[color:var(--white)] px-3 py-1 rounded-xl text-sm font-semibold hover:scale-105 shadow-md transition disabled:opacity-50"
                                >
                                    {isSending ? "Thinking..." : "Think"}
                                </button>

                                <button className="bg-orange-100 text-[color:var(--orange)] px-3 py-1 rounded-xl text-sm font-medium hover:bg-orange-200 transition">
                                    Web
                                </button>

                                <select className="border border-gray-300 rounded-xl px-2 py-1 text-sm text-gray-600">
                                    <option>gpt-4.1</option>
                                    <option>gpt-4o-mini</option>
                                </select>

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

                                <input
                                    type="file"
                                    ref={fileRef}
                                    onChange={handleFileChange}
                                    className="hidden"
                                />
                            </div>
                        </div>
                    </div>

                    {(error || uploadStatus) && (
                        <div className="text-sm text-left">
                            {error && <p className="text-red-500">❌ {error}</p>}
                            {uploadStatus && <p className="text-gray-600">📁 {uploadStatus}</p>}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
