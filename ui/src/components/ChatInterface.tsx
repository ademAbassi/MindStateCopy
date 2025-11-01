import { useState } from "react";
import { sendMessage } from "../agents/api";

export default function ChatInterface({ agentId }: { agentId: string }) {
    const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
    const [input, setInput] = useState("");

    const handleSend = async () => {
        if (!input.trim()) return;
        const newMsg = { role: "user", content: input };
        setMessages((prev) => [...prev, newMsg]);

        const res = await sendMessage(agentId, input);
        setMessages((prev) => [...prev, { role: "assistant", content: res.reply }]);
        setInput("");
    };

    return (
        <div className="card flex flex-col w-full max-w-2xl mx-auto p-4 bg-gray-50 rounded-xl shadow-md h-[70vh]">
            <div className="flex-1 overflow-y-auto mb-4 space-y-3">
                {messages.map((m, i) => (
                    <div key={i} className={`p-2 rounded-md ${m.role === "user" ? "bg-blue-200 text-right" : "bg-gray-200 text-left"}`}>
                        {m.content}
                    </div>
                ))}
            </div>

            <div className="flex gap-2">
                <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type a message..."
                    className="border rounded-md flex-1 p-2 flex-1 p-3 rounded-xl bg-surface/60 border border-primary/20 text-text focus:ring-1 focus:ring-primary/40"
                />
                <button onClick={handleSend} className="bg-green-600 text-white px-4 py-2 rounded-md">
                    Send
                </button>
            </div>
        </div>
    );
}
