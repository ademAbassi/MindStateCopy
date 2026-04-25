import { useEffect, useRef, useState } from "react";
import { useChat } from "../hooks/useChat";
import { MessageBubble } from "./Message";
import { Icon } from "./Icons";

const QUICK = [
  "Quel est mon solde ?",
  "Combien j'ai dépensé ce mois-ci ?",
  "Envoie 200 TND à Mohamed",
  "Aslema, chnowa solde mte3i ?",
  "J'ai perdu ma carte",
  "Simule un crédit auto 30 000 TND sur 60 mois",
];

type ChatWidgetProps = {
  token: string;
  userName: string;
  /**
   * Fires after a mutating banking tool (transfer, bill payment, card block,
   * etc.) returns a result. The host should re-fetch accounts/transactions so
   * the UI (balance, history table) reflects the chatbot's action.
   */
  onMutation?: (toolName: string) => void;
};

export function ChatWidget({ token, userName, onMutation }: ChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { messages, busy, send } = useChat(token, { onMutation });
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!open && messages.length > 0 && messages[messages.length - 1].role === "assistant") {
      setUnread((u) => u + 1);
    }
  }, [messages, open]);

  const onSend = () => {
    if (!input.trim() || busy) return;
    send(input);
    setInput("");
  };

  const toggle = () => {
    setOpen((o) => !o);
    setUnread(0);
  };

  return (
    <>
      {!open && (
        <button className="amen-chat-launcher" onClick={toggle} title="Amen Assistant">
          <span className="amen-launcher-icon">
            <Icon.ChatBubble size={22} />
          </span>
          <span className="amen-launcher-text">
            <strong>Amen Assistant</strong>
            <small>Posez-moi une question</small>
          </span>
          {unread > 0 && <span className="amen-launcher-badge">{unread}</span>}
        </button>
      )}

      {open && (
        <div className="amen-chat-drawer">
          <header className="amen-chat-drawer-head">
            <div className="amen-chat-drawer-title">
              <span className="amen-chat-pulse" />
              <Icon.Bot size={18} />
              <strong>Amen Assistant</strong>
              <span className="amen-chat-drawer-sub">par MindState IA</span>
            </div>
            <div>
              <button className="amen-chat-min" onClick={toggle} title="Réduire">
                <Icon.Minus size={16} />
              </button>
            </div>
          </header>

          <div className="amen-chat-drawer-body" ref={scrollRef}>
            {messages.length === 0 && (
              <div className="amen-chat-welcome">
                <div className="amen-chat-bot-avatar">
                  <Icon.Bot size={32} />
                </div>
                <h4>Bonjour {userName.split(" ")[0]}</h4>
                <p>
                  Je suis votre assistant bancaire IA. Je peux consulter vos comptes,
                  effectuer des virements, simuler un crédit, ou répondre à vos questions.
                </p>
                <p className="amen-chat-hint">
                  Vous pouvez me parler en <strong>français</strong>, <strong>arabe</strong> ou
                  en <strong>dialecte tunisien</strong>.
                </p>
                <div className="amen-chat-quick">
                  {QUICK.map((q) => (
                    <button key={q} onClick={() => send(q)} className="amen-chat-chip">
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <MessageBubble key={m.id} msg={m} token={token} />
            ))}

            {busy && messages[messages.length - 1]?.role !== "assistant" && (
              <div className="typing">Amen Assistant écrit…</div>
            )}
          </div>

          <div className="amen-chat-input">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Écrivez votre message… (FR · AR · TN)"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              rows={1}
            />
            <button onClick={onSend} disabled={busy || !input.trim()} className="amen-chat-send">
              {busy ? <Icon.Loader size={16} className="spin" /> : <Icon.Send size={16} />}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
