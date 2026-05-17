<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
        <link rel="stylesheet" href="${url.resourcesPath}/styles/register.css" />
    <#elseif section == "form">

    <div class="page">

      <!-- ── LEFT PANEL ── -->
      <div class="side">
        <div class="side-blob"></div>
        <div class="side-blob2"></div>

        <div class="side-logo">
          <div class="side-logo-name">Intelligo!</div>
          <div class="side-logo-sub">by Mindstate AI</div>
        </div>

        <div class="side-hero">
          <div class="side-badge">
            <div class="side-badge-dot"></div>
            Plateforme IA entreprise
          </div>

          <h1>Votre IA d'entreprise,<br><em>prête en 2 minutes.</em></h1>

          <p class="side-desc">Créez votre compte et accédez immédiatement au chat multi-LLM et aux agents métier personnalisés.</p>

          <div class="side-features">
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </div>
              Chat IA multi-modèles intégrés
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="3"/>
                  <circle cx="12" cy="4" r="1.5" fill="currentColor"/>
                  <circle cx="18" cy="8" r="1.5" fill="currentColor"/>
                  <circle cx="18" cy="16" r="1.5" fill="currentColor"/>
                  <circle cx="12" cy="20" r="1.5" fill="currentColor"/>
                  <circle cx="6" cy="16" r="1.5" fill="currentColor"/>
                  <circle cx="6" cy="8" r="1.5" fill="currentColor"/>
                </svg>
              </div>
              +10 agents métier intégrés
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                </svg>
              </div>
              Souveraineté totale des données
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                </svg>
              </div>
              Monitoring &amp; logs temps réel
            </div>
          </div>
        </div>

        <div class="side-proof">
          <div class="trust-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            Données sécurisées
          </div>
          <div class="trust-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            Conforme RGPD
          </div>
          <div class="trust-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
            Chiffrement bout en bout
          </div>
        </div>
      </div>

      <!-- ── RIGHT PANEL ── -->
      <div class="main reg-main">
        <div class="login-form reg-form">

          <div class="form-header">
            <h1>Créer votre compte</h1>
            <p>Pas encore de compte ? Inscription et essai gratuit 14 jours — accès complet à la plateforme.</p>
          </div>

          <#if message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
            <div class="alert alert-${message.type}">
              ${message.summary?no_esc}
            </div>
          </#if>

          <form id="kc-register-form" action="${url.registrationAction}" method="post">

            <div class="form-row">
              <div class="form-group">
                <label for="firstName">Prénom</label>
                <input
                  type="text" id="firstName" name="firstName"
                  value="${(register.formData.firstName!'')}"
                  placeholder="John" required autocomplete="given-name"
                />
              </div>
              <div class="form-group">
                <label for="lastName">Nom</label>
                <input
                  type="text" id="lastName" name="lastName"
                  value="${(register.formData.lastName!'')}"
                  placeholder="Smith" required autocomplete="family-name"
                />
              </div>
            </div>

            <div class="form-group">
              <label for="company">Entreprise</label>
              <input
                type="text" id="company" name="user.attributes.company"
                value="${(register.formData['user.attributes.company']!'')}"
                placeholder="Nom de votre entreprise"
                autocomplete="organization"
              />
            </div>

            <div class="form-group">
              <label for="email">Adresse e-mail</label>
              <input
                type="email" id="email" name="email"
                value="${(register.formData.email!'')}"
                placeholder="vous@entreprise.com" required autocomplete="email"
              />
            </div>

            <div class="form-group">
              <label for="password">Mot de passe</label>
              <div class="input-wrapper">
                <input
                  type="password" id="password" name="password"
                  placeholder="8 caractères minimum" required
                  autocomplete="new-password"
                  class="pw-field"
                />
                <button type="button" class="password-toggle" onclick="toggleReg('password','eye1c','eye1o')" aria-label="Afficher / masquer">
                  <svg id="eye1c" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                  <svg id="eye1o" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="form-group">
              <label for="password-confirm">Confirmer le mot de passe</label>
              <div class="input-wrapper">
                <input
                  type="password" id="password-confirm" name="password-confirm"
                  placeholder="Répétez votre mot de passe" required
                  autocomplete="new-password"
                  class="pw-field"
                />
                <button type="button" class="password-toggle" onclick="toggleReg('password-confirm','eye2c','eye2o')" aria-label="Afficher / masquer">
                  <svg id="eye2c" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                  <svg id="eye2o" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="form-group reg-plans-group">
              <span class="reg-plans-label">Choisissez votre formule</span>

              <div class="reg-plans plan-selector">

                <label class="plan-option reg-plan reg-plan--hero selected" id="opt-trial" onclick="selectPlan('trial')">
                  <input type="radio" name="user.attributes.plan" value="trial" checked/>
                  <span class="reg-plan__radio"></span>
                  <div class="reg-plan__main">
                    <div class="reg-plan__heading">
                      <span class="reg-plan__name">Essai gratuit</span>
                      <span class="reg-plan__chip reg-plan__chip--trial">14 jours</span>
                    </div>
                    <p class="reg-plan__desc">Accès complet à la plateforme · Tous les agents métier · Sans carte bancaire, sans engagement.</p>
                  </div>
                  <div class="reg-plan__price">
                    <strong>0 DT</strong>
                    <span class="reg-plan__price-note" id="trial-countdown"></span>
                  </div>
                </label>

                <div class="reg-plans-row">
                  <label class="plan-option reg-plan reg-plan--compact" id="opt-starter" onclick="selectPlan('starter')">
                    <input type="radio" name="user.attributes.plan" value="starter"/>
                    <span class="reg-plan__radio"></span>
                    <div class="reg-plan__main">
                      <div class="reg-plan__heading">
                        <span class="reg-plan__name">Starter</span>
                        <span class="reg-plan__chip reg-plan__chip--save">−50 DT</span>
                      </div>
                      <p class="reg-plan__desc">Chat multi-LLM · 3 agents métier · Support e-mail.</p>
                    </div>
                    <div class="reg-plan__price">
                      <span class="reg-plan__old">129</span>
                      <strong>79 DT</strong>
                      <small>/mois</small>
                    </div>
                  </label>

                  <label class="plan-option reg-plan reg-plan--compact" id="opt-pro" onclick="selectPlan('pro')">
                    <input type="radio" name="user.attributes.plan" value="pro"/>
                    <span class="reg-plan__radio"></span>
                    <span class="reg-plan__ribbon">Populaire</span>
                    <div class="reg-plan__main">
                      <div class="reg-plan__heading">
                        <span class="reg-plan__name">Pro</span>
                        <span class="reg-plan__chip reg-plan__chip--save">−150 DT</span>
                      </div>
                      <p class="reg-plan__desc">Tout Starter + 10 agents avancés · Support prioritaire.</p>
                    </div>
                    <div class="reg-plan__price">
                      <span class="reg-plan__old">349</span>
                      <strong>199 DT</strong>
                      <small>/mois</small>
                    </div>
                  </label>
                </div>

              </div>
            </div>

            <button type="submit" class="login-btn" id="kc-register">
              Créer mon compte →
            </button>

            <div class="contact-section">
              Déjà un compte ?
              <a href="${url.loginUrl}" class="contact-link">Se connecter</a>
            </div>

          </form>
        </div>
      </div>

    </div>

    <script>
      // Save registration data as a cookie (not localStorage — Keycloak runs on :8080, app on :80, different origins)
      document.getElementById('kc-register-form').addEventListener('submit', function() {
        var plan = (document.querySelector('input[name="user.attributes.plan"]:checked') || {}).value || 'starter';
        var amounts = { pro: '199', starter: '79', trial: '0' };
        var data = {
          first_name: (document.getElementById('firstName').value || '').trim(),
          last_name:  (document.getElementById('lastName').value  || '').trim(),
          email:      (document.getElementById('email').value     || '').trim(),
          company:    (document.getElementById('company').value   || '').trim(),
          plan:       plan,
          amount:     amounts[plan] || '79'
        };
        try {
          // On prod (auth.mindstate.tech → ai.mindstate.tech) the cookie must be
          // shared across subdomains. On localhost the browser silently drops a
          // cookie that declares domain=.mindstate.tech, so omit it.
          var cookie = 'intelligo_pending_reg=' + encodeURIComponent(JSON.stringify(data)) + ';path=/;max-age=600;SameSite=Lax';
          if (location.hostname.endsWith('mindstate.tech')) {
            cookie += ';domain=.mindstate.tech';
          }
          document.cookie = cookie;
        } catch(e) {}
      });

      function selectPlan(plan) {
        document.getElementById('opt-trial').classList.toggle('selected', plan === 'trial');
        document.getElementById('opt-starter').classList.toggle('selected', plan === 'starter');
        document.getElementById('opt-pro').classList.toggle('selected', plan === 'pro');
      }

      // Trial offer expires December 31, 2027 at 23:59 Tunisia time (UTC+1)
      (function() {
        var trialExpiry = new Date('2027-12-31T23:59:00+01:00');
        var trialCard = document.getElementById('opt-trial');
        var countdownEl = document.getElementById('trial-countdown');

        function updateCountdown() {
          var now = new Date();
          var diff = trialExpiry - now;
          if (diff <= 0) {
            // Offer expired — hide trial card and default to starter
            trialCard.style.display = 'none';
            selectPlan('starter');
            document.querySelector('input[name="user.attributes.plan"][value="starter"]').checked = true;
            return;
          }
          var d = Math.floor(diff / 86400000);
          var h = Math.floor((diff % 86400000) / 3600000);
          var m = Math.floor((diff % 3600000) / 60000);
          if (d > 1) {
            countdownEl.textContent = 'Offre de lancement · ' + d + ' jours restants';
          } else if (d === 1) {
            countdownEl.textContent = 'Plus que 1 jour';
          } else {
            countdownEl.textContent = 'Expire dans ' + h + 'h ' + m + 'min';
          }
          setTimeout(updateCountdown, 60000);
        }
        updateCountdown();
      })();

      function toggleReg(inputId, eyeClosedId, eyeOpenId) {
        var input     = document.getElementById(inputId);
        var eyeOpen   = document.getElementById(eyeOpenId);
        var eyeClosed = document.getElementById(eyeClosedId);
        if (input.type === 'password') {
          input.type = 'text';
          eyeOpen.style.display   = 'block';
          eyeClosed.style.display = 'none';
        } else {
          input.type = 'password';
          eyeOpen.style.display   = 'none';
          eyeClosed.style.display = 'block';
        }
      }
    </script>

    </#if>
</@layout.registrationLayout>
