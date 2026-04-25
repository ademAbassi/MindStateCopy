/**
 * API client for the Amennet (Beta) agent.
 *
 * All endpoints are served by the platform's AI service under /ai/api/amennet/*
 * The introspection middleware whitelists this prefix because amennet uses its
 * own internal demo JWT (issued after CLT-AMEN-001 / 123456 + OTP 123456).
 */
const API_BASE = "/ai/api/amennet";

export type ChatEvent =
  | { type: "language"; data: { lang: string } }
  | { type: "tool_call"; data: { name: string; args: Record<string, unknown> } }
  | { type: "tool_result"; data: { name: string; result: Record<string, unknown> } }
  | { type: "delta"; data: { text: string } }
  | { type: "done"; data: { iterations: number; lang: string } }
  | { type: "error"; data: { message: string } };

export async function loginStart(userId: string, password: string) {
  const r = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, password }),
  });
  if (!r.ok) throw new Error("Identifiants invalides");
  return r.json();
}

export async function verifyOtp(challengeRef: string, otpCode: string) {
  const r = await fetch(`${API_BASE}/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_ref: challengeRef, otp_code: otpCode }),
  });
  if (!r.ok) throw new Error("Code OTP incorrect");
  return r.json();
}

export type Account = {
  account_id: string;
  account_number: string;
  user_id: string;
  type: "current" | "savings";
  label: string;
  agency?: string;
  iban: string;
  rib: string;
  balance: number;
  currency: string;
  opened_at: string;
  status: string;
};

export type Transaction = {
  tx_id: string;
  date: string;
  label: string;
  category: string;
  amount: number;
  balance_after: number;
  type: string;
};

const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function fetchAccounts(token: string): Promise<Account[]> {
  const r = await fetch(`${API_BASE}/banking/accounts`, { headers: authHeader(token) });
  if (!r.ok) throw new Error("Comptes indisponibles");
  return r.json();
}

export async function fetchTransactions(token: string, accountId: string, limit = 30): Promise<Transaction[]> {
  const r = await fetch(`${API_BASE}/banking/accounts/${accountId}/transactions?limit=${limit}`, {
    headers: authHeader(token),
  });
  if (!r.ok) throw new Error("Opérations indisponibles");
  return r.json();
}

export async function streamChat(
  token: string,
  message: string,
  onEvent: (ev: ChatEvent) => void,
  proactiveEvents?: unknown[]
) {
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ message, proactive_events: proactiveEvents }),
  });

  if (!response.ok || !response.body) {
    throw new Error("Stream échoué");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE separator can be either LF (\n\n) or CRLF (\r\n\r\n) — handle both.
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";

    for (const block of blocks) {
      const event = parseSseBlock(block);
      if (event) onEvent(event);
    }
  }
}

function parseSseBlock(block: string): ChatEvent | null {
  const lines = block.split(/\r?\n/);
  let type = "";
  let data = "";
  for (const line of lines) {
    if (line.startsWith("event:")) type = line.slice(6).trim();
    else if (line.startsWith("data:")) data += line.slice(5).trim();
  }
  if (!type) return null;
  try {
    return { type, data: JSON.parse(data) } as ChatEvent;
  } catch {
    return null;
  }
}
