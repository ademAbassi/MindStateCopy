/**
 * Salle des Marchés (Amen Bank internal) — FX rates + Nebius chat services.
 *
 * Defensive by design: always returns a usable payload. If the upstream FX or
 * Nebius call fails, we fall back to realistic TND-centric mock data so the
 * trading-floor UI never looks broken during the demo.
 */

const FX_API_KEY = import.meta.env.VITE_FX_API_KEY as string | undefined;
const FX_API_URL = (import.meta.env.VITE_FX_API_URL as string | undefined) ||
    "https://api.fxratesapi.com/latest";

const NEBIUS_API_KEY = import.meta.env.VITE_NEBIUS_API_KEY as string | undefined;
const NEBIUS_API_URL = (import.meta.env.VITE_NEBIUS_API_URL as string | undefined) ||
    "https://api.studio.nebius.ai/v1/chat/completions";
const NEBIUS_MODEL = (import.meta.env.VITE_NEBIUS_MODEL as string | undefined) ||
    "Qwen/Qwen2.5-72B-Instruct-fast";

const SERPAPI_KEY = import.meta.env.VITE_SERPAPI_KEY as string | undefined;
const SERPAPI_URL = "https://serpapi.com/search.json";

// ──────────────────────────────────────────────────────────────────────────────
// FX rates
// ──────────────────────────────────────────────────────────────────────────────

export type FxPair = {
    pair: string;       // e.g. "TND/USD"
    base: string;       // e.g. "TND"
    quote: string;      // e.g. "USD"
    bid: number;        // bank buys base at this rate
    ask: number;        // bank sells base at this rate
    mid: number;        // midpoint
    spread: number;     // ask - bid in pips (display)
    changePct: number;  // day change % (vs previous close)
    changeAbs: number;  // absolute change
    updatedAt: string;  // ISO timestamp
};

// Realistic Tunisian interbank approximations used as fallback / baseline.
const MOCK_BASE_RATES_VS_TND: Record<string, number> = {
    USD: 3.1245,
    EUR: 3.3890,
    GBP: 3.9820,
    JPY: 0.0205,
    CHF: 3.5610,
    CAD: 2.2830,
    AED: 0.8506,
    SAR: 0.8332,
    MAD: 0.3112,
    CNY: 0.4315,
};

const PREVIOUS_CLOSE_VS_TND: Record<string, number> = {
    USD: 3.1210,
    EUR: 3.3920,
    GBP: 3.9780,
    JPY: 0.0207,
    CHF: 3.5540,
    CAD: 2.2880,
    AED: 0.8497,
    SAR: 0.8326,
    MAD: 0.3108,
    CNY: 0.4322,
};

const BANK_SPREAD_BPS: Record<string, number> = {
    USD: 30,
    EUR: 35,
    GBP: 45,
    JPY: 40,
    CHF: 50,
    CAD: 55,
    AED: 40,
    SAR: 40,
    MAD: 60,
    CNY: 60,
};

function buildPair(quote: string, mid: number, prevMid: number): FxPair {
    const spreadBp = BANK_SPREAD_BPS[quote] ?? 40;
    const halfSpread = mid * (spreadBp / 10000) / 2;
    const bid = Number((mid - halfSpread).toFixed(4));
    const ask = Number((mid + halfSpread).toFixed(4));
    const changeAbs = Number((mid - prevMid).toFixed(4));
    const changePct = prevMid ? Number(((changeAbs / prevMid) * 100).toFixed(2)) : 0;
    return {
        pair: `TND/${quote}`,
        base: "TND",
        quote,
        bid,
        ask,
        mid: Number(mid.toFixed(4)),
        spread: Number((ask - bid).toFixed(4)),
        changePct,
        changeAbs,
        updatedAt: new Date().toISOString(),
    };
}

function buildMockBasket(quotes: string[]): FxPair[] {
    // Add a small random walk so each refresh looks alive during the demo.
    return quotes.map((q) => {
        const base = MOCK_BASE_RATES_VS_TND[q] ?? 1;
        const jitter = base * ((Math.random() - 0.5) * 0.003); // ±0.15%
        const mid = base + jitter;
        const prev = PREVIOUS_CLOSE_VS_TND[q] ?? base;
        return buildPair(q, mid, prev);
    });
}

/**
 * Fetch a basket of TND pairs. Tries the configured FX provider; on any
 * failure falls back to a jittered mock basket so the UI always renders.
 *
 * Works with providers that return a `rates` object (e.g. fxratesapi.com,
 * openexchangerates.org, exchangerate.host).
 */
export async function fetchFxBasket(
    quotes: string[] = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AED", "SAR", "MAD", "CNY"],
): Promise<FxPair[]> {
    if (!FX_API_KEY) return buildMockBasket(quotes);

    try {
        // Most providers expose latest rates vs USD; we derive TND/X from USD base.
        const url = `${FX_API_URL}?api_key=${encodeURIComponent(FX_API_KEY)}&base=USD&currencies=TND,${quotes.join(",")}`;
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`fx http ${res.status}`);
        const data = await res.json();
        const rates: Record<string, number> | undefined = data?.rates || data?.data;
        const tndPerUsd = rates?.TND;
        if (!rates || !tndPerUsd) throw new Error("fx missing TND");

        const out: FxPair[] = quotes.map((q) => {
            // rate = q per USD  →  TND/q = TND_per_USD / q_per_USD
            const qPerUsd = rates[q];
            if (!qPerUsd) {
                const fallback = MOCK_BASE_RATES_VS_TND[q] ?? 1;
                return buildPair(q, fallback, PREVIOUS_CLOSE_VS_TND[q] ?? fallback);
            }
            const mid = tndPerUsd / qPerUsd;
            const prev = PREVIOUS_CLOSE_VS_TND[q] ?? mid;
            return buildPair(q, mid, prev);
        });
        return out;
    } catch (_err) {
        return buildMockBasket(quotes);
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// Forward / hedging simulator (pure arithmetic, no API call)
// ──────────────────────────────────────────────────────────────────────────────

export type ForwardInput = {
    spot: number;       // spot TND/DEV
    daysAhead: number;  // tenor in days
    tndRate: number;    // annual TMM (Taux du Marché Monétaire tunisien), e.g. 8.00
    foreignRate: number; // annual foreign rate (e.g. USD SOFR 4.30)
    direction: "buy" | "sell";
};

export type ForwardResult = {
    forwardRate: number;     // TND/DEV forward
    swapPoints: number;      // forwardRate - spot
    tenorDays: number;
    annualDelta: number;     // tnd rate - foreign rate in %
    recommendation: string;  // short text
};

/**
 * Standard interest rate parity forward:
 *   F = S × (1 + r_tnd × t/360) / (1 + r_for × t/360)
 */
export function computeForward(input: ForwardInput): ForwardResult {
    const { spot, daysAhead, tndRate, foreignRate, direction } = input;
    const t = daysAhead / 360;
    const forward = spot * (1 + (tndRate / 100) * t) / (1 + (foreignRate / 100) * t);
    const swap = forward - spot;
    const delta = tndRate - foreignRate;

    let reco: string;
    if (direction === "buy") {
        reco = swap > 0
            ? `TND en prime à ${daysAhead}j. Un achat à terme coûte ${swap >= 0 ? "+" : ""}${swap.toFixed(4)} TND/unité vs spot : si le client anticipe un affaiblissement du TND, verrouiller via forward est rationnel.`
            : `TND en décote à ${daysAhead}j. Achat à terme favorable (-${Math.abs(swap).toFixed(4)}) ; option zero-cost collar à évaluer si volatilité attendue.`;
    } else {
        reco = swap > 0
            ? `Vente à terme bonifiée (+${swap.toFixed(4)}) grâce au différentiel de taux. Recommandation : forward sec, sauf souhait d'upside via option.`
            : `Vente à terme décotée (${swap.toFixed(4)}). Proposer option put ou participating forward pour conserver l'upside.`;
    }

    return {
        forwardRate: Number(forward.toFixed(4)),
        swapPoints: Number(swap.toFixed(4)),
        tenorDays: daysAhead,
        annualDelta: Number(delta.toFixed(2)),
        recommendation: reco,
    };
}

// ──────────────────────────────────────────────────────────────────────────────
// Nebius (Qwen) chat — with graceful mock fallback
// ──────────────────────────────────────────────────────────────────────────────

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

// System prompt tuned for Amen Bank's trading floor. Qwen3.5-397B-A17B-fast is
// a NON-thinking MoE (17B active / 397B total) — no /no_think directive needed,
// just a clear structure instruction keeps outputs concise.
const SYSTEM_PROMPT_FR = `Tu es "Salle des Marchés", l'assistant IA interne de la salle des marchés d'Amen Bank (Tunis).
Tu aides les traders, trésoriers et conseillers corporate sur :
- Le change (FX) : TND/USD, TND/EUR, TND/GBP et autres paires liquides sur le marché tunisien
- La couverture de risque (forward, option, collar, participating forward)
- La gestion de trésorerie et placements court terme (bons du Trésor tunisien, TMM, REPO)
- Le conseil aux entreprises importatrices/exportatrices
- La veille : BCT, Fed, BCE, décisions de taux, impact TND

Règles de réponse :
- Français professionnel, concis, chiffré.
- Cite les produits concrets (forward sec, NDF, option vanille, collar) quand pertinent.
- Rappelle le cadre réglementaire BCT quand utile (circulaire change, déclarations).
- Structure : analyse courte → recommandation → risque résiduel.
- Jamais de conseil financier engageant la banque sans mention "à valider avec la direction des risques".
- Réponse en 200-400 mots maximum, sauf demande explicite de développement.`;

export class SalleMarchesChatError extends Error {
    constructor(public readonly kind: "missing_key" | "http" | "empty" | "network", message: string) {
        super(message);
        this.name = "SalleMarchesChatError";
    }
}

/**
 * Calls Nebius Token Factory (OpenAI-compatible) /chat/completions.
 *
 * Tuning mirrors the backend gateway (ai/src/generic_agents/services/
 * llm_gateway.py → NEBIUS_MODEL_OVERRIDES) for Qwen3.5-397B-A17B-fast:
 *   base_url   https://api.tokenfactory.nebius.com/v1/
 *   temperature 0.55
 *   max_tokens  12288   (MoE needs a large budget — 1500 gets truncated)
 *
 * Throws a typed SalleMarchesChatError on any failure; no mock fallback.
 */
export async function chatSalleMarches(
    userMessage: string,
    history: ChatMessage[] = [],
): Promise<string> {
    if (!NEBIUS_API_KEY) {
        throw new SalleMarchesChatError(
            "missing_key",
            "VITE_NEBIUS_API_KEY manquante dans .env — impossible d'interroger Qwen.",
        );
    }

    const messages: ChatMessage[] = [
        { role: "system", content: SYSTEM_PROMPT_FR },
        ...history.slice(-8),
        { role: "user", content: userMessage },
    ];

    let res: Response;
    try {
        res = await fetch(NEBIUS_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${NEBIUS_API_KEY}`,
            },
            body: JSON.stringify({
                model: NEBIUS_MODEL,
                messages,
                temperature: 0.55,
                max_tokens: 12288,
            }),
        });
    } catch (err) {
        throw new SalleMarchesChatError(
            "network",
            `Erreur réseau Nebius : ${err instanceof Error ? err.message : String(err)}`,
        );
    }

    if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new SalleMarchesChatError(
            "http",
            `Nebius HTTP ${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 200)}` : ""}`,
        );
    }

    const data = await res.json().catch(() => null);
    // Some Qwen variants return content under `reasoning_content` when the
    // regular `content` is empty — fall back to it so we never surface
    // "Réponse vide" when the model actually replied.
    const choice = data?.choices?.[0];
    const msg = choice?.message;
    const rawContent =
        (typeof msg?.content === "string" && msg.content.trim()) ? msg.content :
        (typeof msg?.reasoning_content === "string" && msg.reasoning_content.trim()) ? msg.reasoning_content :
        "";
    if (!rawContent) {
        throw new SalleMarchesChatError(
            "empty",
            `Réponse Nebius vide ou inattendue (finish_reason=${choice?.finish_reason ?? "n/a"}).`,
        );
    }
    return rawContent.trim();
}

// ──────────────────────────────────────────────────────────────────────────────
// SerpAPI — Google News for live market headlines
// ──────────────────────────────────────────────────────────────────────────────

export type MarketNews = {
    title: string;
    source: string;
    date: string;          // ISO if we can parse it, else raw string from SerpAPI
    link: string;
    snippet?: string;
    thumbnail?: string;
};

// Curated queries tuned for Amen Bank's Tunisian trading-floor context.
const NEWS_QUERIES_FR: string[] = [
    '"BCT" OR "Banque Centrale de Tunisie"',
    '"dinar tunisien" OR "TND"',
    '"taux directeur" Tunisie',
    '"bons du Trésor" Tunisie',
    'BVMT OR "TUNINDEX"',
    'inflation Tunisie',
    'Fed OR "taux directeurs" BCE',
];

const NEWS_CACHE_KEY = "sdm:market-news:v1";
const NEWS_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

type NewsCacheEntry = { fetchedAt: number; items: MarketNews[] };

const MOCK_NEWS: MarketNews[] = [
    {
        title: "La BCT maintient son taux directeur à 8,00 %",
        source: "La Presse de Tunisie",
        date: new Date().toISOString(),
        link: "https://www.bct.gov.tn/bct/siteprod/actualites.jsp",
        snippet: "Le Conseil d'administration de la Banque Centrale de Tunisie a décidé de maintenir le taux directeur inchangé pour soutenir la désinflation.",
    },
    {
        title: "Dinar tunisien : légère appréciation face à l'euro cette semaine",
        source: "L'Economiste Maghrébin",
        date: new Date().toISOString(),
        link: "https://www.leconomistemaghrebin.com/",
        snippet: "Le TND gagne 0,3 % face à l'EUR sur la semaine, porté par les rapatriements de devises et une inflation maîtrisée.",
    },
    {
        title: "BVMT : TUNINDEX en hausse portée par les valeurs bancaires",
        source: "African Manager",
        date: new Date().toISOString(),
        link: "https://www.africanmanager.com/",
        snippet: "L'indice TUNINDEX termine la séance en hausse de 0,45 %, tiré par Amen Bank, BIAT et Attijari Bank.",
    },
    {
        title: "Bons du Trésor : adjudication en forte demande",
        source: "Tustex",
        date: new Date().toISOString(),
        link: "https://www.tustex.com/",
        snippet: "L'adjudication du 13 semaines s'est soldée par un taux moyen pondéré de 7,95 %, en légère baisse.",
    },
    {
        title: "Fed : la BCE scrute le prochain CPI avant d'amorcer la détente",
        source: "Reuters",
        date: new Date().toISOString(),
        link: "https://www.reuters.com/",
        snippet: "La désinflation américaine ralentit ; les marchés anticipent désormais la première baisse de taux sur la zone euro dès juin.",
    },
];

function readNewsCache(): NewsCacheEntry | null {
    try {
        const raw = sessionStorage.getItem(NEWS_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as NewsCacheEntry;
        if (!parsed?.fetchedAt || !Array.isArray(parsed.items)) return null;
        if (Date.now() - parsed.fetchedAt > NEWS_CACHE_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeNewsCache(items: MarketNews[]): void {
    try {
        const entry: NewsCacheEntry = { fetchedAt: Date.now(), items };
        sessionStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(entry));
    } catch {
        // quota / SSR — non-blocking
    }
}

/**
 * Normalise one SerpAPI google_news item → MarketNews. Defensive on every
 * field because SerpAPI payloads vary by query / region.
 */
function mapSerpNewsItem(raw: Record<string, unknown>): MarketNews | null {
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const link = typeof raw.link === "string" ? raw.link : "";
    if (!title || !link) return null;

    // `source` can be a string or { name, icon }
    let source = "";
    const rawSource = raw.source;
    if (typeof rawSource === "string") source = rawSource;
    else if (rawSource && typeof rawSource === "object") {
        const s = rawSource as { name?: unknown };
        if (typeof s.name === "string") source = s.name;
    }

    // SerpAPI returns a relative string like "2 hours ago" OR an absolute date.
    // We keep it as-is for display; the UI renders it verbatim.
    const date = typeof raw.date === "string" ? raw.date : "";

    const snippet = typeof raw.snippet === "string" ? raw.snippet : undefined;
    const thumbnail = typeof raw.thumbnail === "string" ? raw.thumbnail : undefined;

    return { title, source: source || "Source inconnue", date, link, snippet, thumbnail };
}

/**
 * Fetch live market headlines via SerpAPI (engine=google_news).
 *
 * - Cached for 15 min in sessionStorage to save API quota.
 * - Falls back to a curated mock basket if the key is missing, the request
 *   fails, or SerpAPI returns an empty result set.
 * - Multiple queries are batched in parallel and de-duplicated by title.
 *
 * Note: SerpAPI supports CORS on the standard search endpoint, so this works
 * from the browser without a backend proxy.
 */
export async function fetchMarketNews(maxItems: number = 8): Promise<MarketNews[]> {
    const cached = readNewsCache();
    if (cached) return cached.items.slice(0, maxItems);

    if (!SERPAPI_KEY) return MOCK_NEWS.slice(0, maxItems);

    try {
        const results = await Promise.all(
            NEWS_QUERIES_FR.map(async (q) => {
                const url = new URL(SERPAPI_URL);
                url.searchParams.set("engine", "google_news");
                url.searchParams.set("q", q);
                url.searchParams.set("hl", "fr");
                url.searchParams.set("gl", "tn");
                url.searchParams.set("api_key", SERPAPI_KEY);
                const res = await fetch(url.toString(), {
                    headers: { Accept: "application/json" },
                });
                if (!res.ok) return [] as MarketNews[];
                const data = await res.json().catch(() => null);
                const arr = Array.isArray(data?.news_results) ? data.news_results : [];
                return arr
                    .map((x: unknown) => mapSerpNewsItem(x as Record<string, unknown>))
                    .filter((x: MarketNews | null): x is MarketNews => x !== null);
            }),
        );

        // Flatten, deduplicate by title, prefer items with snippet/thumbnail.
        const byTitle = new Map<string, MarketNews>();
        for (const batch of results) {
            for (const item of batch) {
                const key = item.title.toLowerCase();
                const existing = byTitle.get(key);
                if (!existing || (!existing.snippet && item.snippet) || (!existing.thumbnail && item.thumbnail)) {
                    byTitle.set(key, item);
                }
            }
        }

        const merged = Array.from(byTitle.values()).slice(0, maxItems);
        if (merged.length === 0) return MOCK_NEWS.slice(0, maxItems);

        writeNewsCache(merged);
        return merged;
    } catch {
        return MOCK_NEWS.slice(0, maxItems);
    }
}
