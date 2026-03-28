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
              Chat multi-LLM — GPT, Claude, Grok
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
            <p>Commencez avec l'offre de lancement.</p>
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
                  placeholder="Hassen" required autocomplete="given-name"
                />
              </div>
              <div class="form-group">
                <label for="lastName">Nom</label>
                <input
                  type="text" id="lastName" name="lastName"
                  value="${(register.formData.lastName!'')}"
                  placeholder="Gara" required autocomplete="family-name"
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

            <div class="form-group">
              <label>Choisissez votre plan</label>
              <div class="plan-selector plan-selector-3">

                <label class="plan-option trial-glow selected" id="opt-trial" onclick="selectPlan('trial')">
                  <input type="radio" name="user.attributes.plan" value="trial" checked/>
                  <div class="plan-popular-tag trial-tag">Offre limitée</div>
                  <div class="plan-check"></div>
                  <div class="plan-header">
                    <div class="plan-badge-pill trial-badge">Essai gratuit</div>
                    <div class="plan-name">7 jours</div>
                  </div>
                  <div class="plan-pricing">
                    <span class="plan-current-price trial-price">0 DT</span>
                  </div>
                  <div class="plan-savings trial-savings">Sans engagement, sans paiement</div>
                  <ul class="plan-features">
                    <li>Chat multi-LLM</li>
                    <li>Tous les agents métier</li>
                    <li>Accès complet 7 jours</li>
                  </ul>
                  <div class="trial-countdown" id="trial-countdown"></div>
                </label>

                <label class="plan-option" id="opt-starter" onclick="selectPlan('starter')">
                  <input type="radio" name="user.attributes.plan" value="starter"/>
                  <div class="plan-check"></div>
                  <div class="plan-header">
                    <div class="plan-badge-pill">Offre lancement</div>
                    <div class="plan-name">Starter</div>
                  </div>
                  <div class="plan-pricing">
                    <span class="plan-old-price">129 DT</span>
                    <span class="plan-current-price">79 DT</span>
                    <span class="plan-period">/mois</span>
                  </div>
                  <div class="plan-savings">Économisez 50 DT/mois</div>
                  <ul class="plan-features">
                    <li>Chat multi-LLM</li>
                    <li>3 agents métier</li>
                    <li>Support e-mail</li>
                  </ul>
                </label>

                <label class="plan-option" id="opt-pro" onclick="selectPlan('pro')">
                  <input type="radio" name="user.attributes.plan" value="pro"/>
                  <div class="plan-popular-tag">Populaire</div>
                  <div class="plan-check"></div>
                  <div class="plan-header">
                    <div class="plan-badge-pill">Offre lancement</div>
                    <div class="plan-name">Pro</div>
                  </div>
                  <div class="plan-pricing">
                    <span class="plan-old-price">349 DT</span>
                    <span class="plan-current-price">199 DT</span>
                    <span class="plan-period">/mois</span>
                  </div>
                  <div class="plan-savings">Économisez 150 DT/mois</div>
                  <ul class="plan-features">
                    <li>Tout Starter +</li>
                    <li>+10 agents métier</li>
                    <li>Support prioritaire</li>
                  </ul>
                </label>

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
          document.cookie = 'intelligo_pending_reg=' + encodeURIComponent(JSON.stringify(data)) + ';path=/;max-age=600;SameSite=Lax;domain=.mindstate.tech';
        } catch(e) {}
      });

      function selectPlan(plan) {
        document.getElementById('opt-trial').classList.toggle('selected', plan === 'trial');
        document.getElementById('opt-starter').classList.toggle('selected', plan === 'starter');
        document.getElementById('opt-pro').classList.toggle('selected', plan === 'pro');
      }

      // Trial offer expires March 30, 2026 at 23:59 Tunisia time (UTC+1)
      (function() {
        var trialExpiry = new Date('2026-03-30T23:59:00+01:00');
        var trialCard = document.getElementById('opt-trial');
        var countdownEl = document.getElementById('trial-countdown');

        function updateCountdown() {
          var now = new Date();
          var diff = trialExpiry - now;
          if (diff <= 0) {
            // Offer expired — hide trial card and select starter
            trialCard.style.display = 'none';
            selectPlan('starter');
            document.querySelector('input[name="user.attributes.plan"][value="starter"]').checked = true;
            // Revert to 2-column layout
            document.querySelector('.plan-selector').classList.remove('plan-selector-3');
            return;
          }
          var h = Math.floor(diff / 3600000);
          var m = Math.floor((diff % 3600000) / 60000);
          countdownEl.textContent = 'Expire dans ' + h + 'h ' + m + 'min';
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
