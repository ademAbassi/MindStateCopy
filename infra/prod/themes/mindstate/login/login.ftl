<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
    <#elseif section == "form">

    <div class="page">
      <div class="bg-grid"></div>
      <div class="bg-glow"></div>

      <div class="login-wrapper">

        <!-- Logo + copy -->
        <div class="brand">
          <div class="brand-name">Intelligo!</div>
          <div class="brand-sub">by Mindstate AI</div>
          <div class="brand-tagline">Votre IA pour les opérations métiers</div>
          <div class="brand-desc">Interface intelligente de pilotage, suivi et collaboration — déployée en quelques minutes.</div>
          <div class="brand-features">
            <div class="brand-feat">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              Chat &amp; agents
            </div>
            <div class="brand-feat">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              SSO sécurisé
            </div>
            <div class="brand-feat">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              Gestion utilisateurs
            </div>
            <div class="brand-feat">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              Monitoring &amp; logs
            </div>
          </div>
        </div>

        <!-- Glass card -->
        <div class="login-card">

          <div class="card-header">
            <h1>Bienvenue !</h1>
            <p class="subtitle">Connectez-vous à votre espace</p>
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
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
                  required
                  autofocus
                  autocomplete="username"
                />
              </div>
            </div>

            <div class="form-group">
              <label for="password">Mot de passe</label>
              <div class="input-wrapper">
                <span class="input-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
                  <svg id="eye-closed" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                  <svg id="eye-open" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none">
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
