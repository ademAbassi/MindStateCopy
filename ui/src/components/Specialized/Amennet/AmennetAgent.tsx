import React, { useState, useEffect, useRef } from "react";
import { Loader2, ExternalLink, RefreshCw, AlertCircle } from "lucide-react";
import "./AmennetAgent.css";

/**
 * Amennet (Version Beta)
 * ----------------------
 * Wrapper qui embarque l'application Amen Bank AI (amen-bank-ai) dans un iframe.
 * L'application est servie par son propre backend FastAPI + frontend Vite.
 *
 * URL configurable via VITE_AMENNET_URL (défaut : http://localhost:5173).
 * Pour la prod : VITE_AMENNET_URL=https://amennet.mindstate.tech
 */

const AMENNET_URL =
  (import.meta as any).env?.VITE_AMENNET_URL || "http://localhost:5173";

const AmennetAgent: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const currentLanguage =
    typeof window !== "undefined"
      ? localStorage.getItem("selectedLanguage") || "Français"
      : "Français";

  const t =
    currentLanguage === "English"
      ? {
          title: "Amennet (Beta)",
          subtitle: "Amen Bank — Online banking AI assistant",
          loading: "Loading Amennet…",
          errorTitle: "Cannot reach Amennet",
          errorBody:
            "The Amennet service appears to be unreachable. Make sure the backend is running.",
          retry: "Retry",
          openTab: "Open in new tab",
        }
      : {
          title: "Amennet (Beta)",
          subtitle: "Amen Bank — Assistant IA banque en ligne",
          loading: "Chargement d'Amennet…",
          errorTitle: "Impossible de joindre Amennet",
          errorBody:
            "Le service Amennet semble injoignable. Vérifiez que le backend est démarré.",
          retry: "Réessayer",
          openTab: "Ouvrir dans un nouvel onglet",
        };

  // Reset loading when reloadKey changes (manual reload)
  useEffect(() => {
    setLoading(true);
    setError(null);
  }, [reloadKey]);

  // Safety timeout : if iframe doesn't fire onLoad after 8 s, surface an error
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      if (loading) setError(t.errorBody);
    }, 8000);
    return () => clearTimeout(timer);
  }, [loading, reloadKey, t.errorBody]);

  return (
    <div className="amennet-wrapper">
      <header className="amennet-wrapper-header">
        <div className="amennet-wrapper-titles">
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="amennet-wrapper-actions">
          <button
            type="button"
            className="amennet-wrapper-btn"
            onClick={() => setReloadKey((k) => k + 1)}
            title={t.retry}
          >
            <RefreshCw size={16} />
          </button>
          <a
            href={AMENNET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="amennet-wrapper-btn"
            title={t.openTab}
          >
            <ExternalLink size={16} />
          </a>
        </div>
      </header>

      <div className="amennet-wrapper-frame">
        {loading && !error && (
          <div className="amennet-wrapper-overlay">
            <Loader2 size={28} className="amennet-wrapper-spin" />
            <span>{t.loading}</span>
          </div>
        )}

        {error && (
          <div className="amennet-wrapper-error">
            <AlertCircle size={32} className="amennet-wrapper-error-icon" />
            <h2>{t.errorTitle}</h2>
            <p>{t.errorBody}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="amennet-wrapper-retry"
            >
              <RefreshCw size={14} /> {t.retry}
            </button>
            <code className="amennet-wrapper-url">{AMENNET_URL}</code>
          </div>
        )}

        <iframe
          key={reloadKey}
          ref={iframeRef}
          src={AMENNET_URL}
          title="Amennet"
          className="amennet-wrapper-iframe"
          allow="clipboard-write; clipboard-read; microphone"
          onLoad={() => {
            setLoading(false);
            setError(null);
          }}
          onError={() => {
            setLoading(false);
            setError(t.errorBody);
          }}
        />
      </div>
    </div>
  );
};

export default AmennetAgent;
