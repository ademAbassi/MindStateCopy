<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false; section>
  <#if section == "styles">
    <link rel="icon" type="image/png" href="${url.resourcesPath}/images/favicon.png" />
    <link rel="shortcut icon" type="image/png" href="${url.resourcesPath}/images/favicon.png" />
    <link rel="stylesheet" href="${url.resourcesPath}/styles/admin-login.css" />
  <#elseif section == "form">
    <main class="ms-admin-login">
      <section class="ms-admin-shell">
        <div class="ms-admin-brand">
          <div class="ms-admin-logo-mark">
            <img src="${url.resourcesPath}/images/MSAI.svg" alt="MindState AI" />
          </div>
          <div>
            <div class="ms-admin-product">MindState AI</div>
            <div class="ms-admin-subtitle">Admin Console</div>
          </div>
        </div>

        <div class="ms-admin-copy">
          <p class="ms-admin-eyebrow">Accès interne sécurisé</p>
          <h1>Console d'identité MindState AI</h1>
          <p>
            Supervisez les realms, clients, accès et paramètres de sécurité
            depuis une interface réservée à l'équipe d'administration.
          </p>
        </div>

        <div class="ms-admin-signals" aria-hidden="true">
          <span>Realm master</span>
          <span>Security Admin Console</span>
          <span>IAM sécurisé</span>
        </div>
      </section>

      <section class="ms-admin-card">
        <div class="ms-admin-card-header">
          <p>Connexion interne</p>
          <h2>Accès administrateur</h2>
        </div>

        <#if message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
          <div class="ms-admin-alert ms-admin-alert-${message.type}">
            ${message.summary?no_esc}
          </div>
        </#if>

        <form id="kc-form-login" action="${url.loginAction}" method="post">
          <div class="ms-admin-field">
            <label for="username">
              <span>Identifiant ou e-mail</span>
            </label>
            <input
              tabindex="1"
              id="username"
              name="username"
              value="${(login.username!'')}"
              type="text"
              autofocus
              autocomplete="username"
              placeholder="admin@mindstate.tech"
            />
          </div>

          <div class="ms-admin-field">
            <label for="password">
              <span>Mot de passe</span>
            </label>
            <div class="ms-admin-password">
              <input
                tabindex="2"
                id="password"
                name="password"
                type="password"
                autocomplete="current-password"
                placeholder="Mot de passe"
              />
              <button type="button" class="ms-admin-toggle" onclick="togglePassword()" aria-label="Afficher le mot de passe">
                <svg id="ms-eye-closed" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20C5 20 1 12 1 12a18.45 18.45 0 0 1 5.06-5.94"/>
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                  <path d="M14.12 14.12a3 3 0 0 1-4.24-4.24"/>
                  <path d="M1 1l22 22"/>
                </svg>
                <svg id="ms-eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display:none">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
            </div>
          </div>

          <#if auth.selectedCredential?has_content>
            <input type="hidden" name="credentialId" value="${auth.selectedCredential}" />
          </#if>

          <button tabindex="4" class="ms-admin-submit" name="login" id="kc-login" type="submit">
            Ouvrir la console admin
          </button>
        </form>

        <div class="ms-admin-footnote">
          Console interne. Accès réservé aux administrateurs autorisés.
        </div>
      </section>
    </main>

    <script>
      document.title = "MindState AI Admin Console";

      function togglePassword() {
        var input = document.getElementById("password");
        var open = document.getElementById("ms-eye-open");
        var closed = document.getElementById("ms-eye-closed");
        if (input.type === "password") {
          input.type = "text";
          open.style.display = "block";
          closed.style.display = "none";
        } else {
          input.type = "password";
          open.style.display = "none";
          closed.style.display = "block";
        }
      }
    </script>
  </#if>
</@layout.registrationLayout>
