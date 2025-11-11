import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useNavigate } from 'react-router-dom';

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
import Header from "../Header";

import { sendMessage } from "../../api/agents";
import { uploadToMinioWithEmbeddings } from "../../api/documents";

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

  const handleSend = () => {
    return true;
  };
  const handleFileChange= () => {
    return true;
  };


    return (
        <div className="min-h-screen bg-[color:var(--gray-light)] flex flex-col">
            <Header />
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
