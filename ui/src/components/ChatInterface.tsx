import {useEffect, useRef, useState} from "react";
import {getAgents, sendMessage, uploadToMinio} from "../agents/api";
import {useNavigate} from "react-router-dom";


import {FaComments, FaFolder, FaGlobe, FaMicrophone, FaRobot, FaUpload, FaUserPlus, FaUserShield} from "react-icons/fa";
import {Bot, Plus} from "lucide-react";

export default function ChatInterface({
                                          agentId,
                                          onAddAgentClick,
                                      }: {
    agentId: string | null;
    onAddAgentClick: () => void;
}) {

    const navigate = useNavigate();

    const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
    const [input, setInput] = useState("");

    const [agents, setAgents] = useState<any[]>([]);
    const [selectedAgent, setSelectedAgent] = useState<string>("");
    const [selectedWorkspace, setSelectedWorkspace] = useState("");
    const [role, setRole] = useState("Admin");
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleUploadClick = () => {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            const clientId = selectedAgent || "default-client";
            const res = await uploadToMinio(clientId, file);
            alert(` ${res.message}`);
        } catch (err: any) {
            alert(` Upload failed: ${err.message}`);
        }
    };


    useEffect(() => {
        const fetchAgents = async () => {
            const data = await getAgents();
            setAgents(data);
            if (!selectedAgent && data.length > 0) setSelectedAgent("");
        };
        fetchAgents();
    }, [selectedAgent]);


    // Fonction pour tester si le texte contient des caractères RTL (ex. arabe, hébreu, etc.)
    const isRTL = (text: string): boolean => {

        return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0590-\u05FF]/.test(text);
    };


    const handleSend = async () => {
        if (!input.trim()) return;
        const newMsg = {role: "user", content: input};
        setMessages((prev) => [...prev, newMsg]);

        if (agentId) {
            const res = await sendMessage(agentId, input);
            setMessages((prev) => [...prev, {role: "assistant", content: res.reply}]);
            setInput("");
        }
    };
    const handleAgentChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const selectedValue = e.target.value;

        if (selectedValue === "add-agent") {
            navigate("/agent");
        } else {
            setSelectedAgent(selectedValue);
        }
    };


    return (
        <div className="flex flex-col w-full  mx-auto bg-white rounded-xl shadow-lg h-[85vh]">

            {/* === HEADER BAR === */}
            <div className="flex justify-between items-center mb-6 border-b pb-3">
                {/* ---- Left logo ---- */}
                <div className="flex items-center gap-2">
                    <img src="/MSAI.png" alt="MindState AI" className="w-60 h-20"/>

                </div>

                {/* ---- Center navigation ---- */}
                <div className="flex items-center gap-20 text-gray-700 font-medium text-lg">
                    <div className="flex items-center gap-0 cursor-pointer hover:text-orange-600">
                        <FaComments className="text-orange-500"/>
                        <span>Conversations</span>
                    </div>


                    <div className="flex items-center gap-1">
                        <FaFolder className="text-orange-500"/>

                        <select
                            value={selectedWorkspace}
                            onChange={(e) => setSelectedWorkspace(e.target.value)}
                            className="bg-transparent focus:outline-none text-gray-700 cursor-pointer"
                        >
                            <option value="" disabled>Workspaces</option>

                            <option value="workspace1">Matching des CV</option>
                            <option value="workspace2">Assistants</option>
                            <option value="workspace3">Statistiques</option>
                        </select>
                    </div>


                    <div className="flex items-center gap-1">
                        <FaRobot className="text-orange-500"/>


                        <select
                            value={selectedAgent}
                            onChange={handleAgentChange}
                            className="bg-transparent focus:outline-none text-gray-700 cursor-pointer"
                        >
                            <option value="" disabled>Agents</option>
                            {agents.map((a) => (
                                <option key={a.id} value={a.id}>{a.name}</option>
                            ))}
                            <option value="add-agent" className="text-gray-500 cursor-not-allowed"> Add Agent</option>
                        </select>
                    </div>

                    <button
                        className="p-2 border rounded-full bg-gray-200 hover:bg-orange-200 transition flex items-center justify-center"
                        onClick={onAddAgentClick}
                        title="Add Bot Agent"
                    >
                        <Bot className="w-4 h-4 text-black"/>
                        <Plus className="w-3 h-3 text-black -ml-1"/>
                    </button>

                    <div className="flex items-center gap-1 cursor-pointer hover:text-orange-600">
                        <FaGlobe className="text-orange-500"/>
                        <span>Translator</span>
                    </div>

                    <div className="flex items-center gap-1">
                        <FaUserShield className="text-orange-500"/>

                        <select
                            value={role}
                            onChange={(e) => setRole(e.target.value)}
                            className="bg-transparent focus:outline-none text-gray-700 cursor-pointer"
                        >
                            <option value="Admin">Admin</option>
                            <option value="User">User</option>
                        </select>
                    </div>
                </div>

                {/*<div className="flex items-center gap-3">*/}
                {/*    <span className="font-semibold text-gray-800">Bonjour</span>*/}
                {/*</div>*/}

            </div>

            <div className="text-center text-4xl font-bold text-orange-600 mb-6">
                Bonjour ! En quoi puis-je vous aider ?
            </div>

            {/* === MESSAGES === */}
            <div className="flex-1 overflow-y-auto mb-4 space-y-4 px-3">
                {messages.map((m, i) => (
                    <div
                        key={i}
                        className={`p-3 rounded-xl text-black ${
                            m.role === "user" ? "bg-blue-100 text-right" : "bg-gray-100 text-left"
                        }`}
                        dir={isRTL(m.content) ? "rtl" : "ltr"}
                    >
                        {m.content}
                    </div>
                ))}
            </div>


            {/* === INPUT SECTION === */}
            <div className="relative flex flex-col">
                <div className="relative flex items-center gap-3 mb-4 border-b border-gray-300">

                    <input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Tapez votre question..."
                        className="border rounded-md pt-0  pl-8 pr-20 h-20 flex-1 bg-white shadow-md border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-400 text-lg text-black"
                        dir={isRTL(input) ? "rtl" : "ltr"}
                    />

                    <button
                        onClick={handleSend}
                        className="absolute right-2 bottom-2 px-4 py-2 bg-orange-500 text-white rounded-md font-semibold text-sm"
                    >
                        Send
                    </button>
                </div>


                {/* Bottom icons */}
                <div className="flex gap-2 absolute bottom-1 left-0 mb-4 ml-4">
                    <button className="p-1.5 border rounded-full bg-gray-200">
                        <FaMicrophone className="text-black w-4 h-4"/>
                    </button>

                    {/* === Bouton Upload === */}
                    <button
                        className="p-1.5 border rounded-full bg-gray-200"
                        onClick={handleUploadClick}
                    >
                        <FaUpload className="text-black w-4 h-4"/>
                    </button>

                    {/* Input caché */}
                    <input
                        type="file"
                        ref={fileInputRef}
                        style={{display: "none"}}
                        onChange={handleFileChange}
                    />
                    {/* <button className="p-1.5 border rounded-full bg-gray-200">
            <FaUpload className="text-black w-4 h-4" />
          </button> */}
                    <button className="p-1.5 border rounded-full bg-gray-200">
                        <FaUserPlus className="text-black w-4 h-4"/>
                    </button>
                </div>
            </div>
        </div>
    );
}
