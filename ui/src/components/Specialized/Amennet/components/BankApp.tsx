import { useCallback, useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { AccountHeader } from "./AccountHeader";
import { TransactionTable } from "./TransactionTable";
import { ChatWidget } from "./ChatWidget";
import { Icon } from "./Icons";
import { fetchAccounts, fetchTransactions } from "../services/api";
import type { Account, Transaction } from "../services/api";

type Props = { token: string; userName: string; onLogout: () => void };

export function BankApp({ token, userName, onLogout }: Props) {
  const [activeMenu, setActiveMenu] = useState("compte");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAcc, setSelectedAcc] = useState<string>("");
  const [txs, setTxs] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  // Bumping this counter forces both the accounts and transactions effects to
  // re-run. Used after the chat assistant performs a mutating action so the
  // displayed balance + history reflect the change.
  const [refreshTick, setRefreshTick] = useState(0);

  // Load accounts on mount and after every refresh tick.
  useEffect(() => {
    let alive = true;
    fetchAccounts(token)
      .then((a) => {
        if (!alive) return;
        setAccounts(a);
        setSelectedAcc((cur) => (cur && a.some((x) => x.account_id === cur) ? cur : a[0]?.account_id || ""));
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [token, refreshTick]);

  // Load transactions when selected account changes (or refresh tick bumps).
  useEffect(() => {
    if (!selectedAcc) return;
    let alive = true;
    setLoading(true);
    fetchTransactions(token, selectedAcc, 50)
      .then((t) => {
        if (!alive) return;
        setTxs(t);
      })
      .catch((e) => alive && setErr(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [token, selectedAcc, refreshTick]);

  const handleMutation = useCallback((_toolName: string) => {
    // Slight delay to let the backend finalize state before we re-read.
    setTimeout(() => setRefreshTick((t) => t + 1), 250);
  }, []);

  return (
    <div className="amen-app">
      <Sidebar active={activeMenu} onSelect={setActiveMenu} />

      <main className="amen-main">
        <AccountHeader
          accounts={accounts}
          selected={selectedAcc}
          onSelect={setSelectedAcc}
          userName={userName}
          onLogout={onLogout}
          token={token}
        />

        <div className="amen-content">
          {err && (
            <div className="amen-err-banner">
              <Icon.Alert size={16} /> {err}
            </div>
          )}

          {activeMenu === "compte" && (
            <TransactionTable
              txs={txs}
              loading={loading}
              token={token}
              accountId={selectedAcc}
            />
          )}

          {activeMenu !== "compte" && (
            <div className="amen-placeholder">
              <div className="amen-placeholder-head">
                <Icon.Lock size={18} />
                <h3>Module « {activeMenu} »</h3>
              </div>
              <p>
                Cette section affiche normalement le module Amen correspondant.
                Pour la démo, <strong>tout est accessible via l'assistant IA en bas à droite</strong>.
              </p>
              <div className="amen-suggest">
                <div className="amen-suggest-head">
                  <Icon.ChatBubble size={16} /> Essayez par exemple :
                </div>
                <ul>
                  <li>« Envoie 200 TND à Mohamed »</li>
                  <li>« Bloque ma carte Visa »</li>
                  <li>« Simule un crédit auto 30 000 TND sur 60 mois »</li>
                  <li>« Aslema, chnowa solde mte3i ? »</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        <footer className="amen-footer">
          <span>© Amen Bank · Tous droits réservés</span>
          <span className="amen-footer-sep">·</span>
          <span>Assistant IA powered by <strong>MindState</strong></span>
          <span className="amen-footer-sep">·</span>
          <span>Conformité BCT 2021-05 · RGPD · ISO 27001</span>
        </footer>
      </main>

      <ChatWidget token={token} userName={userName} onMutation={handleMutation} />
    </div>
  );
}
