import { Fragment } from "react";
import type { ReactNode } from "react";
import { Icon } from "./Icons";
import type { Message as Msg } from "../hooks/useChat";

/* ----------------------------------------------------------------------------
 * Tiny inline markdown renderer
 *  - **bold** / *italic*
 *  - `code`
 *  - Tables: |col|col|  with separator |---|---|
 *  - Bullet lists ("- item" / "* item")
 *  - Paragraph breaks on empty lines, line breaks on \n inside a paragraph
 * No external dependencies. Safe (no innerHTML).
 * -------------------------------------------------------------------------- */

function renderInline(text: string, baseKey = ""): ReactNode[] {
  // Tokenize into [text, **bold**, *italic*, `code`] segments
  const out: ReactNode[] = [];
  // Combined regex: bold first (greedy guard), then italic, then inline code
  const re = /(\*\*([^*]+?)\*\*)|(\*([^*]+?)\*)|(`([^`]+?)`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={`${baseKey}b${i++}`}>{m[2]}</strong>);
    else if (m[3]) out.push(<em key={`${baseKey}i${i++}`}>{m[4]}</em>);
    else if (m[5]) out.push(<code key={`${baseKey}c${i++}`}>{m[6]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function parseRow(line: string): string[] {
  return line.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
}

function renderMarkdown(text: string): ReactNode {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let bullets: string[] = [];

  const flushPara = () => {
    if (para.length === 0) return;
    blocks.push(
      <p key={`p${blocks.length}`} className="md-p">
        {para.map((l, j) => (
          <Fragment key={j}>
            {renderInline(l, `p${blocks.length}-${j}-`)}
            {j < para.length - 1 && <br />}
          </Fragment>
        ))}
      </p>
    );
    para = [];
  };

  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`u${blocks.length}`} className="md-ul">
        {bullets.map((b, j) => (
          <li key={j}>{renderInline(b, `u${blocks.length}-${j}-`)}</li>
        ))}
      </ul>
    );
    bullets = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Table detection
    if (
      /^\s*\|.*\|\s*$/.test(line) &&
      i + 1 < lines.length &&
      /^\s*\|[-:\s|]+\|\s*$/.test(lines[i + 1])
    ) {
      flushPara();
      flushBullets();
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`t${blocks.length}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((h, k) => (
                  <th key={k}>{renderInline(h, `th${k}-`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, k) => (
                <tr key={k}>
                  {r.map((c, m2) => (
                    <td key={m2}>{renderInline(c, `td${k}-${m2}-`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Bullet list
    const bm = line.match(/^\s*[-*]\s+(.+)$/);
    if (bm) {
      flushPara();
      bullets.push(bm[1]);
      i++;
      continue;
    }

    // Empty line = paragraph separator
    if (line.trim() === "") {
      flushPara();
      flushBullets();
      i++;
      continue;
    }

    flushBullets();
    para.push(line);
    i++;
  }
  flushPara();
  flushBullets();
  return <>{blocks}</>;
}

export function MessageBubble({ msg }: { msg: Msg }) {
  const isUser = msg.role === "user";
  return (
    <div className={`msg-row ${isUser ? "msg-user" : "msg-asst"}`}>
      {!isUser && (
        <div className="msg-avatar msg-avatar-bot">
          <Icon.Bot size={18} />
        </div>
      )}
      <div className="msg-bubble">
        {msg.toolCalls && msg.toolCalls.length > 0 && (
          <div className="tool-trace">
            {msg.toolCalls.map((tc, i) => (
              <div key={i} className="tool-chip">
                <span className="tool-dot" />
                <code>{tc.name}</code>
                {tc.result ? (
                  <span className="tool-ok"><Icon.Check size={12} /></span>
                ) : (
                  <span className="tool-run"><Icon.Loader size={12} className="spin" /></span>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="msg-text">
          {isUser ? msg.text : renderMarkdown(msg.text)}
          {msg.streaming && <span className="caret" />}
        </div>
        {msg.lang && !isUser && (
          <div className="msg-lang">Langue détectée : {msg.lang.toUpperCase()}</div>
        )}
      </div>
      {isUser && (
        <div className="msg-avatar msg-avatar-user">
          <Icon.User size={16} />
        </div>
      )}
    </div>
  );
}
