<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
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

          <h1>Votre IA pour les<br><em>opérations métiers</em></h1>

          <p class="side-desc"><span id="stream-text"></span><span class="stream-cursor">|</span></p>

          <div class="side-features">
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </div>
              Chat &amp; agents métiers intégrés
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
              </div>
              Connexions SSO sécurisées
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                  <circle cx="9" cy="7" r="4"/>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
                </svg>
              </div>
              Gestion fine des utilisateurs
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
      <div class="main">
        <div class="login-form">

          <div class="form-header">
            <h1>Bienvenue !</h1>
            <p>Connectez-vous à votre espace Intelligo!</p>
          </div>

          <#if message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
            <div class="alert alert-${message.type}">
              ${message.summary?no_esc}
            </div>
          </#if>

          <form id="kc-form-login" action="${url.loginAction}" method="post">

            <div class="form-group">
              <label for="username">Identifiant ou e-mail</label>
              <div class="input-wrapper">
                <span class="input-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                </span>
                <input
                  type="text"
                  id="username"
                  name="username"
                  value="${(login.username!'')}"
                  placeholder="votre@email.com"
                  required autofocus
                  autocomplete="username"
                />
              </div>
            </div>

            <div class="form-group">
              <label for="password">Mot de passe</label>
              <div class="input-wrapper">
                <span class="input-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                </span>
                <input
                  type="password"
                  id="password"
                  name="password"
                  placeholder="••••••••"
                  required
                  autocomplete="current-password"
                />
                <button type="button" class="password-toggle" onclick="togglePassword()" aria-label="Afficher / masquer">
                  <svg id="eye-closed" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                  <svg id="eye-open" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="form-options">
              <div class="checkbox-wrapper">
                <input type="checkbox" id="rememberMe" name="rememberMe"
                  <#if login.rememberMe??>checked</#if>>
                <label for="rememberMe">Se souvenir de moi</label>
              </div>
              <#if realm.resetPasswordAllowed>
                <a href="${url.loginResetCredentialsUrl}" class="forgot-link">Mot de passe oublié ?</a>
              </#if>
            </div>

            <button type="submit" class="login-btn" id="kc-login">
              Se connecter →
            </button>

            <#if social?? && social.providers?? && social.providers?size != 0>
              <div class="divider">
                <div class="divider-line"></div>
                <span class="divider-text">ou continuer avec</span>
                <div class="divider-line"></div>
              </div>
              <#list social.providers as p>
                <button type="button" onclick="location.href='${p.loginUrl}'" class="microsoft-btn">
                  <span class="microsoft-icon"></span>
                  ${p.displayName}
                </button>
              </#list>
            </#if>

            <div class="contact-section">
              Pas encore de compte ?
              <#if url.registrationUrl??>
                <a href="${url.registrationUrl}" class="contact-link">Créer un compte</a>
              <#else>
                <a href="mailto:support@mindstate.tech" class="contact-link">Contactez-nous</a>
              </#if>
            </div>

          </form>
        </div>
      </div>

    </div>

    <script>
      (function () {
        var text = "Pilotez vos opérations en temps réel avec une IA qui comprend votre métier \u2014 de la donnée à la décision, en quelques secondes.";
        var el = document.getElementById("stream-text");
        var cursor = document.querySelector(".stream-cursor");
        var i = 0;
        var delay = 28;
        function type() {
          if (i < text.length) {
            el.textContent += text.charAt(i++);
            setTimeout(type, delay);
          } else {
            cursor.style.display = "none";
          }
        }
        setTimeout(type, 600);
      })();

      function togglePassword() {
        var input     = document.getElementById('password');
        var eyeOpen   = document.getElementById('eye-open');
        var eyeClosed = document.getElementById('eye-closed');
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
