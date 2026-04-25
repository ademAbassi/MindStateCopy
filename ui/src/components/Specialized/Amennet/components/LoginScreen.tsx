import { useState } from "react";
import { loginStart, verifyOtp } from "../services/api";
import { Icon } from "./Icons";

type Props = {
  onAuth: (token: string, userName: string) => void;
};

export function LoginScreen({ onAuth }: Props) {
  const [step, setStep] = useState<"creds" | "otp">("creds");
  const [userId, setUserId] = useState("CLT-AMEN-001");
  const [password, setPassword] = useState("demo");
  const [otp, setOtp] = useState("");
  const [challengeRef, setChallengeRef] = useState("");
  const [otpHint, setOtpHint] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submitCreds = async () => {
    setErr("");
    setLoading(true);
    try {
      const r = await loginStart(userId, password);
      setChallengeRef(r.challenge_ref);
      setOtpHint(r.otp_sent_to);
      setStep("otp");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const submitOtp = async () => {
    setErr("");
    setLoading(true);
    try {
      const r = await verifyOtp(challengeRef, otp);
      onAuth(r.access_token, r.user.full_name);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const onCredsKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") submitCreds();
  };
  const onOtpKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") submitOtp();
  };

  return (
    <div className="amennet-login">
      {/* Header band : logo + slogan + amennet wordmark */}
      <header className="amennet-header">
        <div className="amennet-header-inner">
          <img
            src="/amen_bank_logo.png"
            alt="Amen Bank"
            className="amennet-logo-first"
          />
          <h2 className="amennet-slogan">Le Partenaire de votre Succès</h2>
          <img
            src="/amennet.png"
            alt="@mennet"
            className="amennet-logo-second"
          />
        </div>
      </header>

      {/* First row : login form (left) + marketing text (right) */}
      <main className="amennet-main">
        <section className="amennet-row">
          <div className="amennet-box amennet-box-login">
            <h3 className="amennet-box-title">Espace client</h3>

            {step === "creds" ? (
              <>
                <div className="amennet-field">
                  <label htmlFor="p1">Identifiant</label>
                  <input
                    id="p1"
                    name="p1"
                    autoComplete="username"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    onKeyDown={onCredsKey}
                  />
                </div>
                <div className="amennet-field">
                  <label htmlFor="p0">Mot de passe</label>
                  <input
                    id="p0"
                    name="p0"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={onCredsKey}
                  />
                </div>

                <a href="#forgot" className="amennet-forgot">
                  Mot de passe oublié ?
                </a>

                <button
                  type="button"
                  className="amennet-btn-primary"
                  onClick={submitCreds}
                  disabled={loading}
                >
                  {loading ? "Connexion…" : "Connexion"}
                </button>

                <div className="amennet-mfa-alert">
                  <Icon.Alert size={14} />
                  <div>
                    <strong>Authentification renforcée (MFA)</strong>
                    <p>
                      Conformément à la circulaire BCT 2021-05, un code OTP
                      vous sera envoyé après validation de vos identifiants.
                    </p>
                  </div>
                </div>

                <div className="amennet-demo">
                  <Icon.FileText size={12} /> Démo :{" "}
                  <code>CLT-AMEN-001</code> · mot de passe quelconque
                </div>
              </>
            ) : (
              <>
                <div className="amennet-otp-hint">
                  <Icon.Mail size={14} /> Code OTP envoyé au{" "}
                  <strong>{otpHint}</strong>
                  <div className="amennet-otp-demo">
                    Démo : <code>123456</code>
                  </div>
                </div>
                <div className="amennet-field">
                  <label htmlFor="otp">Code OTP (6 chiffres)</label>
                  <input
                    id="otp"
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, ""))
                    }
                    onKeyDown={onOtpKey}
                    maxLength={6}
                    placeholder="123456"
                    inputMode="numeric"
                    className="amennet-otp-input"
                  />
                </div>
                <button
                  type="button"
                  className="amennet-btn-primary"
                  onClick={submitOtp}
                  disabled={loading}
                >
                  {loading ? "Vérification…" : "Valider"}
                </button>
              </>
            )}

            {err && (
              <div className="amennet-err">
                <Icon.Lock size={13} /> {err}
              </div>
            )}
          </div>

          <div className="amennet-box amennet-box-marketing">
            <h3 className="amennet-box-title">@mennet — Banque en ligne</h3>
            <p>
              Pour vous permettre de réaliser et de gérer au mieux vos
              opérations bancaires, <strong>Amen Bank</strong> met à votre
              disposition <strong>@mennet</strong>, un espace de banque en
              ligne sécurisé, accessible 24h/24 et 7j/7 depuis votre
              ordinateur, votre tablette ou votre smartphone.
            </p>
            <p>
              Consultez vos comptes, effectuez vos virements, gérez vos
              cartes, simulez un crédit, suivez vos placements — le tout dans
              un environnement conforme aux normes <strong>BCT 2021-05</strong>,
              <strong> RGPD</strong> et <strong>ISO 27001</strong>.
            </p>
            <div className="amennet-marketing-features">
              <span><Icon.Lock size={12} /> Sécurité renforcée</span>
              <span><Icon.Globe size={12} /> Multilingue FR · AR · TN</span>
              <span><Icon.Bot size={12} /> Assistant IA intégré</span>
            </div>
          </div>
        </section>

        {/* Second row : 4 info boxes */}
        <section className="amennet-row amennet-row-4">
          <div className="amennet-box amennet-box-info">
            <h4>Bienvenue</h4>
            <p>
              Découvrez l'espace client @mennet à travers une démonstration
              interactive, sans aucun engagement.
            </p>
            <button
              type="button"
              className="amennet-btn-secondary"
              onClick={() => {
                setUserId("CLT-AMEN-001");
                setPassword("demo");
                submitCreds();
              }}
            >
              <Icon.Play size={12} /> Démonstration
            </button>
          </div>

          <div className="amennet-box amennet-box-info">
            <h4>Actualités</h4>
            <ul className="amennet-news">
              <li>
                <strong>Avril 2026</strong> — Nouvelle plateforme @mennet avec
                assistant IA powered by MindState.
              </li>
              <li>
                <strong>Mars 2026</strong> — Mise à jour de la sécurité 3D-Secure
                v2.2 pour vos paiements.
              </li>
              <li>
                <strong>Février 2026</strong> — Nouvelle gamme « Amen Plus » pour
                les particuliers.
              </li>
            </ul>
          </div>

          <div className="amennet-box amennet-box-info">
            <h4>Plus d'informations</h4>
            <ul className="amennet-links">
              <li>
                <a href="#cgu">
                  <Icon.FileText size={12} /> Conditions générales d'utilisation
                  (PDF)
                </a>
              </li>
              <li>
                <a href="#tarifs">
                  <Icon.FileText size={12} /> Conditions tarifaires 2026 (PDF)
                </a>
              </li>
              <li>
                <a href="#guide">
                  <Icon.FileText size={12} /> Guide de l'utilisateur @mennet (PDF)
                </a>
              </li>
            </ul>
            <div className="amennet-iso">
              <span className="amennet-iso-badge">ISO 27001</span>
              <span className="amennet-iso-badge">BCT 2021-05</span>
              <span className="amennet-iso-badge">RGPD</span>
            </div>
          </div>

          <div className="amennet-box amennet-box-info">
            <h4>Contactez-nous</h4>
            <ul className="amennet-contact">
              <li>
                <Icon.Phone size={12} /> Téléphone :{" "}
                <strong>71 148 000</strong>
              </li>
              <li>
                <Icon.Phone size={12} /> Fax : <strong>71 833 517</strong>
              </li>
              <li>
                <Icon.Mail size={12} />{" "}
                <a href="mailto:amenbank@amenbank.com.tn">
                  amenbank@amenbank.com.tn
                </a>
              </li>
              <li>
                <Icon.MapPin size={12} /> Av. Mohamed V, 1002 Tunis, Tunisie
              </li>
            </ul>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="amennet-footer">
        <div className="amennet-footer-inner">
          <span>© 2000 — 2026 AMEN BANK · Tous droits réservés</span>
          <span className="amennet-footer-sep">·</span>
          <span>
            Assistant IA powered by <strong>MindState</strong>
          </span>
        </div>
      </footer>

      {/* Floating social icons */}
      <aside className="amennet-social" aria-label="Réseaux sociaux">
        <a href="https://www.facebook.com/AmenBankTunisia" aria-label="Facebook">
          <Icon.Facebook size={16} />
        </a>
        <a href="https://twitter.com/AmenBank" aria-label="Twitter / X">
          <Icon.Twitter size={16} />
        </a>
        <a href="https://www.youtube.com/" aria-label="YouTube">
          <Icon.YouTube size={16} />
        </a>
        <a href="https://www.instagram.com/" aria-label="Instagram">
          <Icon.Instagram size={16} />
        </a>
        <a href="https://www.linkedin.com/company/amen-bank/" aria-label="LinkedIn">
          <Icon.LinkedIn size={16} />
        </a>
      </aside>
    </div>
  );
}
