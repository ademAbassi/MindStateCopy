import { useMemo, useState } from "react";
import { downloadStatementPdf, downloadStatementCsv } from "../services/api";
import type { Transaction } from "../services/api";
import { Icon } from "./Icons";

const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n);

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const TYPE_TAG: Record<string, string> = {
  virement: "VIR",
  card: "CB",
  prelevement: "PRLV",
  versement: "VER",
  cheque: "CHQ",
  retrait: "RET",
};

type Props = {
  txs: Transaction[];
  loading: boolean;
  token: string;
  accountId: string;
};

export function TransactionTable({ txs, loading, token, accountId }: Props) {
  const [filter, setFilter] = useState<"all" | "debit" | "credit">("all");
  const [period, setPeriod] = useState<"30" | "90" | "all">("30");
  const [downloading, setDownloading] = useState<"pdf" | "csv" | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  const visible = useMemo(() => {
    let out = txs;
    if (filter === "debit") out = out.filter((t) => t.amount < 0);
    else if (filter === "credit") out = out.filter((t) => t.amount > 0);
    if (period !== "all") {
      const days = parseInt(period, 10);
      const cutoff = Date.now() - days * 86_400_000;
      out = out.filter((t) => new Date(t.date).getTime() >= cutoff);
    }
    return out;
  }, [txs, filter, period]);

  const totals = useMemo(() => {
    const debit = visible.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0);
    const credit = visible.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    return { debit, credit, count: visible.length };
  }, [visible]);

  const apiPeriod: "30d" | "90d" | "all" =
    period === "30" ? "30d" : period === "90" ? "90d" : "all";

  const handleDownload = async (kind: "pdf" | "csv") => {
    if (!accountId || downloading) return;
    setDownloadErr(null);
    setDownloading(kind);
    try {
      if (kind === "pdf") {
        await downloadStatementPdf(token, accountId, apiPeriod);
      } else {
        await downloadStatementCsv(token, accountId, apiPeriod);
      }
    } catch (e) {
      setDownloadErr((e as Error).message || "Téléchargement échoué");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <section className="amen-tx-section">
      <div className="amen-tx-toolbar">
        <h3>Historique des opérations</h3>
        <div className="amen-tx-filters">
          <div className="amen-filter-group">
            <label>Période</label>
            <select value={period} onChange={(e) => setPeriod(e.target.value as any)}>
              <option value="30">30 derniers jours</option>
              <option value="90">3 derniers mois</option>
              <option value="all">Tout</option>
            </select>
          </div>
          <div className="amen-filter-group">
            <label>Type</label>
            <select value={filter} onChange={(e) => setFilter(e.target.value as any)}>
              <option value="all">Toutes</option>
              <option value="debit">Débits</option>
              <option value="credit">Crédits</option>
            </select>
          </div>
          <button
            className="amen-btn-ghost"
            title="Exporter en PDF"
            onClick={() => handleDownload("pdf")}
            disabled={!accountId || downloading !== null}
          >
            {downloading === "pdf" ? <Icon.Loader size={14} className="spin" /> : "⤓"} PDF
          </button>
          <button
            className="amen-btn-ghost"
            title="Exporter en CSV"
            onClick={() => handleDownload("csv")}
            disabled={!accountId || downloading !== null}
          >
            {downloading === "csv" ? <Icon.Loader size={14} className="spin" /> : "⤓"} CSV
          </button>
        </div>
      </div>

      {downloadErr && (
        <div className="amen-err-banner" style={{ margin: "0 0 12px" }}>
          <Icon.Alert size={14} /> {downloadErr}
        </div>
      )}

      {loading ? (
        <div className="amen-tx-empty">Chargement…</div>
      ) : visible.length === 0 ? (
        <div className="amen-tx-empty">Aucune opération sur la période.</div>
      ) : (
        <div className="amen-tx-tablewrap">
          <table className="amen-tx-table">
            <thead>
              <tr>
                <th style={{ width: 90 }}>Date</th>
                <th style={{ width: 60 }}>Type</th>
                <th>Libellé de l'opération</th>
                <th style={{ width: 130, textAlign: "right" }}>Débit</th>
                <th style={{ width: 130, textAlign: "right" }}>Crédit</th>
                <th style={{ width: 130, textAlign: "right" }}>Solde</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr key={t.tx_id}>
                  <td className="mono">{fmtDate(t.date)}</td>
                  <td>
                    <span className={`amen-tx-tag tag-${t.type}`}>
                      {TYPE_TAG[t.type] || t.type.toUpperCase().slice(0, 4)}
                    </span>
                  </td>
                  <td className="amen-tx-label">{t.label}</td>
                  <td className="amen-tx-debit mono" style={{ textAlign: "right" }}>
                    {t.amount < 0 ? fmt(Math.abs(t.amount)) : ""}
                  </td>
                  <td className="amen-tx-credit mono" style={{ textAlign: "right" }}>
                    {t.amount > 0 ? fmt(t.amount) : ""}
                  </td>
                  <td
                    className={`mono ${t.balance_after < 0 ? "neg" : ""}`}
                    style={{ textAlign: "right" }}
                  >
                    {fmt(t.balance_after)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} style={{ textAlign: "right", fontWeight: 600 }}>
                  Totaux ({totals.count} opérations)
                </td>
                <td className="amen-tx-debit mono" style={{ textAlign: "right" }}>
                  <strong>{fmt(Math.abs(totals.debit))}</strong>
                </td>
                <td className="amen-tx-credit mono" style={{ textAlign: "right" }}>
                  <strong>{fmt(totals.credit)}</strong>
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
