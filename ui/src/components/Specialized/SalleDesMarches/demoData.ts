/**
 * Salle des Marchés — demo data generator.
 *
 * All values are deterministic per-day (seeded on YYYY-MM-DD) so the demo
 * looks coherent across refreshes but changes daily. Replace with real
 * back-office feeds when the product graduates past the POC.
 */

export type TradeBlotterEntry = {
    id: string;
    timestamp: string;   // HH:mm local
    product: "Spot" | "Forward" | "Swap" | "Option";
    pair: string;        // e.g. "TND/USD"
    side: "Achat" | "Vente";
    notional: number;    // in quote currency (e.g. USD units)
    notionalCcy: string; // "USD", "EUR", …
    rate: number;        // TND per unit
    valueDate: string;   // dd/mm/yy
    counterparty: string;
    pnl: number;         // in TND
};

export type PnlPoint = {
    t: string;    // HH:mm
    pnl: number;  // running P&L in TND
};

export type ExposureSlice = {
    currency: string;
    notionalTnd: number;
};

export type CounterpartyVolume = {
    name: string;
    notionalTnd: number;
};

export type VolumeByProduct = {
    product: "Spot" | "Forward" | "Swap" | "Option";
    notionalTnd: number;
    count: number;
};

// ── Deterministic pseudo-random generator ───────────────────────────────────
// Mulberry32: fast, tiny, good enough for visual demo data.
function mulberry32(seed: number) {
    return function () {
        let t = (seed += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function seedForDay(d: Date): number {
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

// Realistic Tunisian corporate counterparties — all public companies listed
// on BVMT or well-known Amen Bank corporate clients.
const COUNTERPARTIES = [
    "Poulina Group",
    "Carthage Cement",
    "SFBT",
    "Tunisie Leasing",
    "SOTUMAG",
    "One Tech Holding",
    "Délice Holding",
    "SAH Lilas",
    "Tunisair Cargo",
    "Ennakl Automobiles",
    "Ciments de Bizerte",
    "Monoprix Tunisie",
    "Assurances Salim",
    "STAR Assurances",
    "UIB",
];

const PRODUCTS: TradeBlotterEntry["product"][] = ["Spot", "Forward", "Swap", "Option"];
const PAIRS = ["TND/USD", "TND/EUR", "TND/GBP", "TND/JPY", "TND/CHF", "TND/AED", "TND/SAR", "TND/MAD"];
const MID_RATES: Record<string, number> = {
    "TND/USD": 3.1245,
    "TND/EUR": 3.3890,
    "TND/GBP": 3.9820,
    "TND/JPY": 0.0205,
    "TND/CHF": 3.5610,
    "TND/AED": 0.8506,
    "TND/SAR": 0.8332,
    "TND/MAD": 0.3112,
};

function pad2(n: number): string { return n < 10 ? `0${n}` : `${n}`; }

function choice<T>(rng: () => number, arr: T[]): T {
    return arr[Math.floor(rng() * arr.length)];
}

// ── Blotter ─────────────────────────────────────────────────────────────────
export function buildBlotter(count = 22, now: Date = new Date()): TradeBlotterEntry[] {
    const rng = mulberry32(seedForDay(now));
    const out: TradeBlotterEntry[] = [];

    // Spread the trades across the trading session (08:30 → 16:30)
    const startMin = 8 * 60 + 30;
    const endMin = 16 * 60 + 30;

    for (let i = 0; i < count; i++) {
        const product = choice(rng, PRODUCTS);
        const pair = choice(rng, PAIRS);
        const side: "Achat" | "Vente" = rng() > 0.5 ? "Achat" : "Vente";
        const counterparty = choice(rng, COUNTERPARTIES);

        const notionalBuckets = [100_000, 250_000, 500_000, 750_000, 1_000_000, 2_000_000];
        const notional = choice(rng, notionalBuckets);
        const ccy = pair.split("/")[1];

        const midRate = MID_RATES[pair] ?? 1;
        // Add a small execution skew per trade (+/- 0.2%)
        const executionSkew = 1 + (rng() - 0.5) * 0.004;
        const rate = Number((midRate * executionSkew).toFixed(4));

        // P&L: side × (currentMid - rate) × notional × sign
        // Approximated with a small jitter so we get both winners and losers
        const pnlRaw = (rng() - 0.4) * notional * midRate * 0.01;
        const pnl = Math.round(pnlRaw);

        const tradeMin = Math.floor(startMin + rng() * (endMin - startMin));
        const hh = Math.floor(tradeMin / 60);
        const mm = tradeMin % 60;

        // Value date: Spot = J+2, Forward/Swap = J+30 to J+180
        const vd = new Date(now);
        const offset = product === "Spot" ? 2 : product === "Option" ? 90 : 30 + Math.floor(rng() * 150);
        vd.setDate(vd.getDate() + offset);
        const valueDate = `${pad2(vd.getDate())}/${pad2(vd.getMonth() + 1)}/${String(vd.getFullYear()).slice(2)}`;

        out.push({
            id: `D-${2100 + i}`,
            timestamp: `${pad2(hh)}:${pad2(mm)}`,
            product,
            pair,
            side,
            notional,
            notionalCcy: ccy,
            rate,
            valueDate,
            counterparty,
            pnl,
        });
    }

    // Sort ascending by time
    out.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    return out;
}

// ── Intraday P&L curve ──────────────────────────────────────────────────────
export function buildIntradayPnl(blotter: TradeBlotterEntry[], now: Date = new Date()): PnlPoint[] {
    const rng = mulberry32(seedForDay(now) + 17);
    const startMin = 8 * 60 + 30;
    const endMin = 16 * 60 + 30;
    const out: PnlPoint[] = [];

    // 15-minute granularity
    let running = 0;
    for (let m = startMin; m <= endMin; m += 15) {
        // Accumulate P&L from trades that happened before or at this minute
        const hh = Math.floor(m / 60);
        const mm = m % 60;
        const label = `${pad2(hh)}:${pad2(mm)}`;

        const newlyClosed = blotter.filter((b) => {
            const [bh, bm] = b.timestamp.split(":").map(Number);
            const bmin = bh * 60 + bm;
            return bmin > m - 15 && bmin <= m;
        });
        const delta = newlyClosed.reduce((s, b) => s + b.pnl, 0);
        // Add intra-window mark-to-market jitter
        running += delta + (rng() - 0.5) * 800;
        out.push({ t: label, pnl: Math.round(running) });
    }
    return out;
}

// ── Exposure by currency (net notional in TND) ──────────────────────────────
export function buildExposure(blotter: TradeBlotterEntry[]): ExposureSlice[] {
    const map = new Map<string, number>();
    for (const b of blotter) {
        const tndNotional = b.notional * b.rate;
        const signed = b.side === "Achat" ? tndNotional : -tndNotional;
        map.set(b.notionalCcy, (map.get(b.notionalCcy) ?? 0) + signed);
    }
    return Array.from(map.entries())
        .map(([currency, notionalTnd]) => ({ currency, notionalTnd: Math.abs(Math.round(notionalTnd)) }))
        .sort((a, b) => b.notionalTnd - a.notionalTnd);
}

// ── Volume by product ───────────────────────────────────────────────────────
export function buildVolumeByProduct(blotter: TradeBlotterEntry[]): VolumeByProduct[] {
    const agg: Record<string, { notionalTnd: number; count: number }> = {};
    for (const b of blotter) {
        const key = b.product;
        if (!agg[key]) agg[key] = { notionalTnd: 0, count: 0 };
        agg[key].notionalTnd += b.notional * b.rate;
        agg[key].count += 1;
    }
    return PRODUCTS.map((p) => ({
        product: p,
        notionalTnd: Math.round(agg[p]?.notionalTnd ?? 0),
        count: agg[p]?.count ?? 0,
    }));
}

// ── Top counterparties ──────────────────────────────────────────────────────
export function buildTopCounterparties(blotter: TradeBlotterEntry[], limit = 5): CounterpartyVolume[] {
    const map = new Map<string, number>();
    for (const b of blotter) {
        const tndNotional = b.notional * b.rate;
        map.set(b.counterparty, (map.get(b.counterparty) ?? 0) + tndNotional);
    }
    return Array.from(map.entries())
        .map(([name, notionalTnd]) => ({ name, notionalTnd: Math.round(notionalTnd) }))
        .sort((a, b) => b.notionalTnd - a.notionalTnd)
        .slice(0, limit);
}

// ── Aggregate KPIs ──────────────────────────────────────────────────────────
export type DashboardKpis = {
    notionalTnd: number;
    pnlDay: number;
    pnlMtd: number;
    pnlYtd: number;
    dealsCount: number;
    hitRate: number; // 0..1
};

export function buildKpis(blotter: TradeBlotterEntry[]): DashboardKpis {
    const notionalTnd = blotter.reduce((s, b) => s + b.notional * b.rate, 0);
    const pnlDay = blotter.reduce((s, b) => s + b.pnl, 0);
    const winners = blotter.filter((b) => b.pnl > 0).length;
    const hitRate = blotter.length === 0 ? 0 : winners / blotter.length;

    // MTD / YTD : deterministic multipliers so the demo looks credible
    const pnlMtd = Math.round(pnlDay * 17 + 42_500);
    const pnlYtd = Math.round(pnlDay * 83 + 218_900);

    return {
        notionalTnd: Math.round(notionalTnd),
        pnlDay,
        pnlMtd,
        pnlYtd,
        dealsCount: blotter.length,
        hitRate,
    };
}
