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

const SYSTEM_PROMPT_FR = `Tu es "Salle des Marchés", l'assistant IA interne de la salle des marchés d'Amen Bank (Tunis).
Tu aides les traders, trésoriers et conseillers corporate sur :
- Le change (FX) : TND/USD, TND/EUR, TND/GBP et autres paires liquides sur le marché tunisien
- La couverture de risque (forward, option, collar, participating forward)
- La gestion de trésorerie et placements court terme (bons du Trésor tunisien, TMM, REPO)
- Le conseil aux entreprises importatrices/exportatrices
- La veille : BCT, Fed, BCE, décisions de taux, impact TND

Règles :
- Réponds en français professionnel, concis, chiffré.
- Cite les produits concrets (forward sec, NDF, option vanille, collar) quand pertinent.
- Rappelle le cadre réglementaire BCT quand utile (circulaire change, déclarations).
- Structure : analyse courte → recommandation → risque résiduel.
- Jamais de conseil financier engageant la banque sans mention "à valider avec la direction des risques".`;

export async function chatSalleMarches(
    userMessage: string,
    history: ChatMessage[] = [],
): Promise<string> {
    if (!NEBIUS_API_KEY) {
        return mockChatReply(userMessage);
    }

    try {
        const messages: ChatMessage[] = [
            { role: "system", content: SYSTEM_PROMPT_FR },
            ...history.slice(-8),
            { role: "user", content: userMessage },
        ];
        const res = await fetch(NEBIUS_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${NEBIUS_API_KEY}`,
            },
            body: JSON.stringify({
                model: NEBIUS_MODEL,
                messages,
                temperature: 0.3,
                max_tokens: 800,
            }),
        });
        if (!res.ok) throw new Error(`nebius http ${res.status}`);
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        return typeof content === "string" && content.trim()
            ? content.trim()
            : mockChatReply(userMessage);
    } catch (_err) {
        return mockChatReply(userMessage);
    }
}

function mockChatReply(q: string): string {
    const lower = q.toLowerCase();
    if (lower.includes("250") || lower.includes("usd") || lower.includes("import")) {
        return `**Analyse.** Paiement 250k USD à 90j sur un importateur tunisien.
Contexte : différentiel TMM (8.00%) / SOFR (≈4.30%) favorable à une vente forward de TND.

**Recommandation.**
1. **Forward sec 90j** (préférentiel) — verrouille le cours TND/USD ~3.1480, couverture complète, pas de prime.
2. **Collar zero-cost** — si le client veut conserver un upside baissier USD : strike put 3.09 / strike call 3.20.
3. **Option vanille put USD** — prime ~1.2% du notionnel, flexibilité totale.

**Risque résiduel.** Risque de contrepartie sur le forward (ligne de crédit à valider), risque de change résiduel sur le collar si sortie du tunnel.

*À valider avec la direction des risques.*`;
    }
    if (lower.includes("bct") || lower.includes("taux") || lower.includes("tmm")) {
        return `**Veille BCT.** Le Conseil d'administration de la BCT a maintenu le taux directeur à 8.00% lors de la dernière réunion. Le TMM oscille autour de 7.95%.

**Impact marché.**
- Différentiel de taux favorable au TND vs devises majeures (USD, EUR).
- Points de swap sur forward 3M autour de +180 pips (TND/USD).
- Spreads interbancaires stables, liquidité TND satisfaisante.

**À surveiller.** Décisions Fed (prochaine réunion FOMC), inflation domestique (publication INS prévue en fin de semaine).`;
    }
    return `**Analyse rapide.**
Précise le produit (spot / forward / option), la paire de devises, le sens (achat/vente), le notionnel et l'horizon — je te sors une recommandation structurée avec cours indicatifs et stratégie de couverture adaptée.

Par défaut sur le marché tunisien : forward sec pour les flux commerciaux, collar zero-cost pour les clients souhaitant conserver un upside, option vanille pour les clients premium acceptant de payer une prime.`;
}
