import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Area,
    AreaChart,
    PieChart,
    Pie,
    Cell,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from "recharts";
import {
    TrendingUp,
    TrendingDown,
    DollarSign,
    Target,
    Activity as ActivityIcon,
    FileSignature,
    Filter,
    Newspaper,
    ExternalLink,
    RefreshCw,
} from "lucide-react";
import type {
    TradeBlotterEntry,
    DashboardKpis,
    PnlPoint,
    ExposureSlice,
    CounterpartyVolume,
    VolumeByProduct,
} from "./demoData";
import { exportDealTicketPdf } from "./exports";
import { fetchMarketNews, type MarketNews } from "../../../api/salleMarches";

type Period = "Jour" | "Semaine" | "Mois" | "Trimestre";
type ProductFilter = "Tout" | "Spot" | "Forward" | "Swap" | "Option";

const PIE_COLORS = ["var(--brand-primary, #C43A92)", "var(--brand-accent, #EF4D7A)", "var(--brand-gradient-from, #F5822E)", "#FFB13B", "#6941C6", "#3538CD", "#12B76A", "#0B8A6A"];

interface DashboardProps {
    userName: string;
    blotter: TradeBlotterEntry[];
    kpis: DashboardKpis;
    intraday: PnlPoint[];
    exposures: ExposureSlice[];
    topCounterparties: CounterpartyVolume[];
    volumeByProduct: VolumeByProduct[];
    period: Period;
    onPeriodChange: (p: Period) => void;
}

const toNumber = (v: unknown): number => {
    if (typeof v === "number") return v;
    if (typeof v === "string") return Number(v) || 0;
    if (Array.isArray(v) && v.length > 0) return toNumber(v[0]);
    return 0;
};
const fmtTnd = (n: number) => `${Math.abs(n).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} TND`;
const fmtTndSigned = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} TND`;
const fmtCompactTnd = (n: number) => {
    const abs = Math.abs(n);
    if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
    return n.toLocaleString("fr-FR");
};

const SalleDesMarchesDashboard: React.FC<DashboardProps> = ({
    userName,
    blotter,
    kpis,
    intraday,
    exposures,
    topCounterparties,
    volumeByProduct,
    period,
    onPeriodChange,
}) => {
    const [productFilter, setProductFilter] = useState<ProductFilter>("Tout");

    const filteredBlotter = useMemo(() => {
        if (productFilter === "Tout") return blotter;
        return blotter.filter((b) => b.product === productFilter);
    }, [blotter, productFilter]);

    // ── Live news (SerpAPI → Google News, cached 15 min) ─────────────────
    const [news, setNews] = useState<MarketNews[]>([]);
    const [newsLoading, setNewsLoading] = useState<boolean>(true);
    const [newsRefreshedAt, setNewsRefreshedAt] = useState<Date | null>(null);

    const loadNews = useCallback(async () => {
        setNewsLoading(true);
        try {
            const items = await fetchMarketNews(8);
            setNews(items);
            setNewsRefreshedAt(new Date());
        } finally {
            setNewsLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadNews();
    }, [loadNews]);

    const handleTicket = (entry: TradeBlotterEntry) => {
        exportDealTicketPdf({
            userName,
            generatedAt: new Date(),
            deal: entry,
        }).catch(() => {
            // non-blocking — errors never crash the demo
        });
    };

    return (
        <div className="sdm-dash">
            {/* ── Period selector ── */}
            <div className="sdm-dash-toolbar">
                <div className="sdm-dash-title">
                    <ActivityIcon size={14} strokeWidth={2} />
                    <span>Tableau de bord — activité {period.toLowerCase()}</span>
                </div>
                <div className="sdm-dash-periods">
                    {(["Jour", "Semaine", "Mois", "Trimestre"] as Period[]).map((p) => (
                        <button
                            key={p}
                            className={`sdm-dash-period${period === p ? " active" : ""}`}
                            onClick={() => onPeriodChange(p)}
                        >
                            {p}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── KPI cards ── */}
            <div className="sdm-dash-kpis">
                <KpiCard
                    icon={<DollarSign size={16} strokeWidth={2} />}
                    label="Notionnel traité"
                    value={fmtTnd(kpis.notionalTnd)}
                    tint="neutral"
                />
                <KpiCard
                    icon={kpis.pnlDay >= 0 ? <TrendingUp size={16} strokeWidth={2} /> : <TrendingDown size={16} strokeWidth={2} />}
                    label={`P&L ${period}`}
                    value={fmtTndSigned(kpis.pnlDay)}
                    tint={kpis.pnlDay >= 0 ? "up" : "down"}
                />
                <KpiCard
                    icon={<Target size={16} strokeWidth={2} />}
                    label="Deals · Hit rate"
                    value={`${kpis.dealsCount} · ${(kpis.hitRate * 100).toFixed(0)}%`}
                    tint="neutral"
                />
                <KpiCard
                    icon={kpis.pnlYtd >= 0 ? <TrendingUp size={16} strokeWidth={2} /> : <TrendingDown size={16} strokeWidth={2} />}
                    label="P&L YTD"
                    value={fmtTndSigned(kpis.pnlYtd)}
                    tint={kpis.pnlYtd >= 0 ? "up" : "down"}
                />
            </div>

            {/* ── Row 1 : intraday P&L + exposure donut ── */}
            <div className="sdm-dash-row">
                <div className="sdm-dash-card sdm-dash-card-wide">
                    <div className="sdm-dash-card-head">
                        <span>P&L intraday</span>
                        <span className="sdm-dash-card-sub">granularité 15 min</span>
                    </div>
                    <div className="sdm-dash-chart">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={intraday} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="pnlGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="var(--brand-primary, #C43A92)" stopOpacity={0.28} />
                                        <stop offset="95%" stopColor="var(--brand-primary, #C43A92)" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#F0F0F0" />
                                <XAxis dataKey="t" stroke="#8C8C8C" fontSize={10} tickLine={false} axisLine={false} />
                                <YAxis
                                    stroke="#8C8C8C"
                                    fontSize={10}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v: number) => fmtCompactTnd(v)}
                                />
                                <Tooltip
                                    contentStyle={{ border: "1px solid #E5E5E5", borderRadius: 8, fontSize: 12 }}
                                    formatter={(v) => [fmtTndSigned(toNumber(v)), "P&L"]}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="pnl"
                                    stroke="var(--brand-primary, #C43A92)"
                                    strokeWidth={2}
                                    fill="url(#pnlGrad)"
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="sdm-dash-card">
                    <div className="sdm-dash-card-head">
                        <span>Exposition par devise</span>
                        <span className="sdm-dash-card-sub">brut, TND</span>
                    </div>
                    <div className="sdm-dash-chart">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={exposures}
                                    dataKey="notionalTnd"
                                    nameKey="currency"
                                    innerRadius="55%"
                                    outerRadius="85%"
                                    paddingAngle={2}
                                    stroke="none"
                                >
                                    {exposures.map((_, i) => (
                                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{ border: "1px solid #E5E5E5", borderRadius: 8, fontSize: 12 }}
                                    formatter={(v) => fmtTnd(toNumber(v))}
                                />
                                <Legend
                                    verticalAlign="bottom"
                                    iconType="circle"
                                    wrapperStyle={{ fontSize: 11 }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* ── Row 2 : volume by product + top counterparties ── */}
            <div className="sdm-dash-row">
                <div className="sdm-dash-card">
                    <div className="sdm-dash-card-head">
                        <span>Volume par produit</span>
                        <span className="sdm-dash-card-sub">TND</span>
                    </div>
                    <div className="sdm-dash-chart">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={volumeByProduct} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#F0F0F0" />
                                <XAxis dataKey="product" stroke="#8C8C8C" fontSize={11} tickLine={false} axisLine={false} />
                                <YAxis
                                    stroke="#8C8C8C"
                                    fontSize={10}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v: number) => fmtCompactTnd(v)}
                                />
                                <Tooltip
                                    contentStyle={{ border: "1px solid #E5E5E5", borderRadius: 8, fontSize: 12 }}
                                    formatter={(v) => [fmtTnd(toNumber(v)), "Volume"]}
                                />
                                <Bar dataKey="notionalTnd" radius={[6, 6, 0, 0]} fill="var(--brand-accent, #EF4D7A)" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="sdm-dash-card">
                    <div className="sdm-dash-card-head">
                        <span>Top 5 contreparties</span>
                        <span className="sdm-dash-card-sub">volume TND</span>
                    </div>
                    <div className="sdm-dash-chart">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={topCounterparties}
                                layout="vertical"
                                margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" stroke="#F0F0F0" horizontal={false} />
                                <XAxis
                                    type="number"
                                    stroke="#8C8C8C"
                                    fontSize={10}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v: number) => fmtCompactTnd(v)}
                                />
                                <YAxis
                                    type="category"
                                    dataKey="name"
                                    stroke="#8C8C8C"
                                    fontSize={11}
                                    tickLine={false}
                                    axisLine={false}
                                    width={110}
                                />
                                <Tooltip
                                    contentStyle={{ border: "1px solid #E5E5E5", borderRadius: 8, fontSize: 12 }}
                                    formatter={(v) => [fmtTnd(toNumber(v)), "Volume"]}
                                />
                                <Bar dataKey="notionalTnd" radius={[0, 6, 6, 0]} fill="var(--brand-gradient-from, #F5822E)" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* ── Live news feed (SerpAPI → Google News Tunisie/FR) ── */}
            <div className="sdm-dash-card sdm-dash-news">
                <div className="sdm-dash-card-head sdm-dash-news-head">
                    <div className="sdm-dash-news-title">
                        <Newspaper size={14} strokeWidth={2} />
                        <span>Revue de presse marchés</span>
                        <span className="sdm-dash-news-live">
                            <span className="sdm-dash-news-live-dot" />
                            LIVE
                        </span>
                    </div>
                    <div className="sdm-dash-news-meta">
                        {newsRefreshedAt && (
                            <span className="sdm-dash-card-sub">
                                Mis à jour {newsRefreshedAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                        )}
                        <button
                            className="sdm-dash-news-refresh"
                            onClick={() => {
                                try { sessionStorage.removeItem("sdm:market-news:v1"); } catch { /* noop */ }
                                void loadNews();
                            }}
                            disabled={newsLoading}
                            title="Rafraîchir les actualités"
                            aria-label="Rafraîchir les actualités"
                        >
                            <RefreshCw size={12} strokeWidth={2.2} className={newsLoading ? "sdm-dash-spin" : ""} />
                        </button>
                    </div>
                </div>
                <div className="sdm-dash-news-list">
                    {newsLoading && news.length === 0 && (
                        <div className="sdm-dash-news-empty">Chargement des actualités…</div>
                    )}
                    {!newsLoading && news.length === 0 && (
                        <div className="sdm-dash-news-empty">Aucune actualité disponible.</div>
                    )}
                    {news.map((n, i) => (
                        <a
                            key={`${n.link}-${i}`}
                            className="sdm-dash-news-item"
                            href={n.link}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            <div className="sdm-dash-news-item-body">
                                <div className="sdm-dash-news-item-source">
                                    <span className="sdm-dash-news-item-source-name">{n.source}</span>
                                    {n.date && <span className="sdm-dash-news-item-date">· {n.date}</span>}
                                </div>
                                <div className="sdm-dash-news-item-title">{n.title}</div>
                                {n.snippet && (
                                    <div className="sdm-dash-news-item-snippet">{n.snippet}</div>
                                )}
                            </div>
                            <ExternalLink size={12} strokeWidth={2} className="sdm-dash-news-item-link" />
                        </a>
                    ))}
                </div>
            </div>

            {/* ── Blotter table ── */}
            <div className="sdm-dash-card sdm-dash-blotter">
                <div className="sdm-dash-card-head sdm-dash-blotter-head">
                    <div className="sdm-dash-blotter-title">
                        <FileSignature size={14} strokeWidth={2} />
                        <span>Blotter · {filteredBlotter.length} deal{filteredBlotter.length > 1 ? "s" : ""}</span>
                    </div>
                    <div className="sdm-dash-blotter-filter">
                        <Filter size={12} strokeWidth={2} />
                        {(["Tout", "Spot", "Forward", "Swap", "Option"] as ProductFilter[]).map((p) => (
                            <button
                                key={p}
                                className={`sdm-dash-chip${productFilter === p ? " active" : ""}`}
                                onClick={() => setProductFilter(p)}
                            >
                                {p}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="sdm-dash-blotter-scroll">
                    <table className="sdm-dash-table">
                        <thead>
                            <tr>
                                <th>Heure</th>
                                <th>ID</th>
                                <th>Produit</th>
                                <th>Paire</th>
                                <th>Sens</th>
                                <th className="sdm-r">Notionnel</th>
                                <th className="sdm-r">Taux</th>
                                <th>Val. date</th>
                                <th>Contrepartie</th>
                                <th className="sdm-r">P&L</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredBlotter.map((b) => (
                                <tr key={b.id}>
                                    <td className="sdm-mono">{b.timestamp}</td>
                                    <td className="sdm-mono sdm-dash-id">{b.id}</td>
                                    <td>
                                        <span className={`sdm-dash-tag sdm-dash-tag-${b.product.toLowerCase()}`}>{b.product}</span>
                                    </td>
                                    <td className="sdm-dash-pair">{b.pair}</td>
                                    <td>
                                        <span className={`sdm-dash-side sdm-dash-side-${b.side === "Achat" ? "buy" : "sell"}`}>
                                            {b.side}
                                        </span>
                                    </td>
                                    <td className="sdm-r sdm-mono">
                                        {b.notional.toLocaleString("fr-FR")} {b.notionalCcy}
                                    </td>
                                    <td className="sdm-r sdm-mono">{b.rate.toFixed(4)}</td>
                                    <td className="sdm-mono">{b.valueDate}</td>
                                    <td className="sdm-dash-cp">{b.counterparty}</td>
                                    <td className={`sdm-r sdm-mono ${b.pnl >= 0 ? "sdm-up" : "sdm-down"}`}>
                                        {b.pnl >= 0 ? "+" : ""}
                                        {b.pnl.toLocaleString("fr-FR")}
                                    </td>
                                    <td>
                                        <button
                                            className="sdm-dash-ticket-btn"
                                            onClick={() => handleTicket(b)}
                                            aria-label={`Ticket PDF ${b.id}`}
                                            title="Télécharger le ticket PDF"
                                        >
                                            <FileSignature size={12} strokeWidth={2.2} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

// ── KPI card ───────────────────────────────────────────────────────────────
const KpiCard: React.FC<{
    icon: React.ReactNode;
    label: string;
    value: string;
    tint: "up" | "down" | "neutral";
}> = ({ icon, label, value, tint }) => (
    <div className={`sdm-dash-kpi sdm-dash-kpi-${tint}`}>
        <div className="sdm-dash-kpi-head">
            <span className="sdm-dash-kpi-icon">{icon}</span>
            <span className="sdm-dash-kpi-label">{label}</span>
        </div>
        <div className="sdm-dash-kpi-value">{value}</div>
    </div>
);

export default SalleDesMarchesDashboard;
