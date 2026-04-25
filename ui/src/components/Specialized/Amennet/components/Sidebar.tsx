import { Icon } from "./Icons";
import type { ComponentType } from "react";

type Item = {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  children?: string[];
};

const MENU: Item[] = [
  { id: "compte", label: "Compte", icon: Icon.Account, children: ["Consultation", "Relevé", "RIB"] },
  { id: "telechargement", label: "Téléchargement", icon: Icon.Download },
  { id: "virement", label: "Virement", icon: Icon.Transfer, children: ["Vers compte Amen", "Vers autre banque", "Vers bénéficiaire"] },
  { id: "monetique", label: "Monétique", icon: Icon.Card, children: ["Mes cartes", "Opposition", "Plafonds"] },
  { id: "etranger", label: "Bancaire Etranger", icon: Icon.Globe },
  { id: "services", label: "Services", icon: Icon.Tools },
  { id: "financement", label: "Financement", icon: Icon.Home, children: ["Crédit auto", "Crédit perso", "Crédit immo"] },
  { id: "change", label: "Change", icon: Icon.Refresh },
  { id: "bourse", label: "Bourse", icon: Icon.TrendUp },
  { id: "budget", label: "Gestion de budget", icon: Icon.PieChart },
  { id: "messagerie", label: "Messagerie", icon: Icon.Mail },
];

type Props = {
  active: string;
  onSelect: (id: string) => void;
};

export function Sidebar({ active, onSelect }: Props) {
  return (
    <aside className="amen-sidebar">
      <div className="amen-side-brand">
        <img src="/amen_bank_logo.png" alt="Amen Bank" className="amen-side-logo" />
      </div>
      <nav>
        <ul className="amen-menu">
          {MENU.map((item) => {
            const I = item.icon;
            return (
              <li key={item.id}>
                <button
                  className={`amen-menu-item ${active === item.id ? "active" : ""}`}
                  onClick={() => onSelect(item.id)}
                >
                  <span className="amen-menu-icon"><I size={17} /></span>
                  <span>{item.label}</span>
                  {item.children && (
                    <span className="amen-caret"><Icon.ChevronRight size={14} /></span>
                  )}
                </button>
                {active === item.id && item.children && (
                  <ul className="amen-submenu">
                    {item.children.map((c) => (
                      <li key={c}>
                        <button className="amen-submenu-item">{c}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="amen-side-footer">
        <small>v3.2.0 · powered by MindState</small>
      </div>
    </aside>
  );
}
