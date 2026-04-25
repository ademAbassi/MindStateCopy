import { useState } from "react";
import { Icon } from "./Icons";
import { downloadRib } from "../services/api";
import type { Account } from "../services/api";

const fmtTND = (n: number) =>
  new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n);

type Props = {
  accounts: Account[];
  selected: string;
  onSelect: (id: string) => void;
  userName: string;
  onLogout: () => void;
  token: string;
};

export function AccountHeader({ accounts, selected, onSelect, userName, onLogout, token }: Props) {
  const acc = accounts.find((a) => a.account_id === selected);
  const [ribLoading, setRibLoading] = useState(false);
  const [ribErr, setRibErr] = useState<string | null>(null);

  const today = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const handleRib = async () => {
    if (!acc || ribLoading) return;
    setRibErr(null);
    setRibLoading(true);
    try {
      await downloadRib(token, acc.account_id);
    } catch (e) {
      setRibErr((e as Error).message || "Téléchargement échoué");
    } finally {
      setRibLoading(false);
    }
  };

  return (
    <div className="amen-app-header">
      <div className="amen-topbar">
        <div className="amen-topbar-welcome">
          <span>Bienvenue, <strong>{userName}</strong></span>
          <span className="amen-topbar-date">{today}</span>
        </div>
        <div className="amen-topbar-actions">
          <button className="amen-icon-btn" title="Messagerie">
            <Icon.Mail size={15} /> <em>3</em>
          </button>
          <button className="amen-icon-btn" title="Notifications">
            <Icon.Bell size={15} /> <em>1</em>
          </button>
          <button className="amen-logout" onClick={onLogout}>
            <Icon.Logout size={14} /> Déconnexion
          </button>
        </div>
      </div>

      <div className="amen-account-strip">
        <div className="amen-account-tabs">
          {accounts.map((a) => (
            <button
              key={a.account_id}
              className={`amen-account-tab ${selected === a.account_id ? "active" : ""}`}
              onClick={() => onSelect(a.account_id)}
            >
              <div className="amen-tab-num">{a.account_number}</div>
              <div className="amen-tab-label">{a.label}</div>
            </button>
          ))}
        </div>

        {acc && (
          <div className="amen-account-card">
            <div className="amen-account-info">
              <div className="amen-info-row">
                <span className="amen-info-key">N° de compte</span>
                <span className="amen-info-val mono">{acc.account_number}</span>
              </div>
              <div className="amen-info-row">
                <span className="amen-info-key">Libellé</span>
                <span className="amen-info-val">{acc.label}</span>
              </div>
              <div className="amen-info-row">
                <span className="amen-info-key">Agence</span>
                <span className="amen-info-val">{acc.agency || "—"}</span>
              </div>
              <div className="amen-info-row">
                <span className="amen-info-key">IBAN</span>
                <span className="amen-info-val mono">{acc.iban}</span>
              </div>
              <div className="amen-info-actions">
                <button
                  className="amen-btn-ghost"
                  onClick={handleRib}
                  disabled={ribLoading}
                  title="Télécharger le RIB en PDF"
                >
                  {ribLoading ? (
                    <Icon.Loader size={13} className="spin" />
                  ) : (
                    <Icon.Download size={13} />
                  )}{" "}
                  Télécharger RIB (PDF)
                </button>
                {ribErr && <span className="amen-info-err">{ribErr}</span>}
              </div>
            </div>
            <div className="amen-balance-block">
              <div className="amen-balance-label">Solde disponible</div>
              <div className={`amen-balance-amount ${acc.balance < 0 ? "neg" : "pos"}`}>
                {fmtTND(acc.balance)} <span className="amen-balance-currency">{acc.currency}</span>
              </div>
              <div className="amen-balance-date">au {today}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
