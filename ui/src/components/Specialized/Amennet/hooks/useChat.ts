import { useCallback, useRef, useState } from "react";
import { streamChat } from "../services/api";
import type { ChatEvent } from "../services/api";

export type Message = {
  id: string;
  role: "user" | "assistant" | "tool";
  text: string;
  toolCalls?: Array<{ name: string; args: Record<string, unknown>; result?: Record<string, unknown> }>;
  lang?: string;
  streaming?: boolean;
};

export function useChat(token: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const idRef = useRef(0);

  const nextId = () => `m-${++idRef.current}`;

  const send = useCallback(
    async (text: string) => {
      if (!text.trim() || busy) return;
      const userId = nextId();
      const asstId = nextId();

      setMessages((m) => [
        ...m,
        { id: userId, role: "user", text },
        { id: asstId, role: "assistant", text: "", streaming: true, toolCalls: [] },
      ]);

      setBusy(true);
      try {
        await streamChat(token, text, (ev: ChatEvent) => {
          if (ev.type === "delta") {
            setMessages((m) =>
              m.map((msg) => (msg.id === asstId ? { ...msg, text: msg.text + ev.data.text } : msg))
            );
          } else if (ev.type === "tool_call") {
            setMessages((m) =>
              m.map((msg) =>
                msg.id === asstId
                  ? {
                      ...msg,
                      toolCalls: [...(msg.toolCalls || []), { name: ev.data.name, args: ev.data.args }],
                    }
                  : msg
              )
            );
          } else if (ev.type === "tool_result") {
            setMessages((m) =>
              m.map((msg) =>
                msg.id === asstId
                  ? {
                      ...msg,
                      toolCalls: (msg.toolCalls || []).map((tc, i, arr) =>
                        i === arr.length - 1 ? { ...tc, result: ev.data.result } : tc
                      ),
                    }
                  : msg
              )
            );
          } else if (ev.type === "language") {
            setMessages((m) => m.map((msg) => (msg.id === asstId ? { ...msg, lang: ev.data.lang } : msg)));
          } else if (ev.type === "done") {
            setMessages((m) => m.map((msg) => (msg.id === asstId ? { ...msg, streaming: false } : msg)));
          } else if (ev.type === "error") {
            setMessages((m) =>
              m.map((msg) =>
                msg.id === asstId ? { ...msg, text: `[Erreur] ${ev.data.message}`, streaming: false } : msg
              )
            );
          }
        });
      } catch (e) {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === asstId
              ? { ...msg, text: "[Erreur] Service indisponible. Réessayez dans un instant.", streaming: false }
              : msg
          )
        );
      } finally {
        setBusy(false);
      }
    },
    [token, busy]
  );

  return { messages, busy, send };
}
