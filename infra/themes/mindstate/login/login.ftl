<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
    <#elseif section == "form">
    <style>#kc-header-wrapper{display:none !important;}</style>
    <div class="page">
      <div class="side">
        <div class="side-logo">
          <span class="side-logo-badge">Intelligo!</span>
          <div class="side-logo-sub">by Mindstate AI</div>
        </div>
        <h1>Votre IA pour les opérations métiers</h1>
        <p>Accédez à une interface intelligente de pilotage, suivi et collaboration en quelques secondes.</p>
        <div class="side-features">
          <div class="side-feat"><span>✓</span> Chat + agents métiers</div>
          <div class="side-feat"><span>✓</span> Connexions sécurisées</div>
          <div class="side-feat"><span>✓</span> Gestion des utilisateurs</div>
          <div class="side-feat"><span>✓</span> Monitoring & logs</div>
        </div>
      </div>
      <div class="main">
        <div class="login-card">
            <div class="card-title">
                <h1>Bienvenue !</h1>
                <p class="subtitle">Accédez à votre espace IA</p>
            </div>
            
            <#if message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                <div class="alert alert-${message.type}">
                    ${message.summary?no_esc}
                </div>
            </#if>
            
            <form id="kc-form-login" action="${url.loginAction}" method="post">
                
                <div class="form-group">
                    <label for="username">Nom d'utilisateur ou e-mail</label>
                    <div class="input-wrapper">
                        <span class="input-icon">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                                <path d="M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12Z" 
                                      stroke="currentColor" stroke-width="2"/>
                                <path d="M20 21V19C20 16.79 18.21 15 16 15H8C5.79 15 4 16.79 4 19V21" 
                                      stroke="currentColor" stroke-width="2"/>
                            </svg>
                        </span>
                        <input
                            type="text"
                            id="username"
                            name="username"
                            value="${(login.username!'')}"
                            placeholder="Entrez votre nom d'utilisateur"
                            required autofocus
                            autocomplete="username"
                        />
                    </div>
                </div>
                
                <div class="form-group">
                    <label for="password">Mot de passe</label>
                    <div class="input-wrapper">
                        <span class="input-icon">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                                <rect x="3" y="11" width="18" height="11" rx="2"
                                      stroke="currentColor" stroke-width="2"/>
                                <path d="M7 11V7C7 4.24 9.24 2 12 2C14.76 2 17 4.24 17 7V11"
                                      stroke="currentColor" stroke-width="2"/>
                            </svg>
                        </span>
                        <input
                            type="password"
                            id="password"
                            name="password"
                            placeholder="Entrez votre mot de passe"
                            required
                            autocomplete="current-password"
                        />
                        <span class="password-toggle" onclick="togglePassword()">
                            <!-- Œil fermé (affiché quand mot de passe masqué) -->
                            <svg id="eye-closed" width="18" height="18" viewBox="0 0 24 24" fill="none" style="display: block;">
                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <line x1="1" y1="1" x2="23" y2="23" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            <!-- Œil ouvert (affiché quand mot de passe visible) -->
                            <svg id="eye-open" width="18" height="18" viewBox="0 0 24 24" fill="none" style="display: none;">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                        </span>
                    </div>
                </div>
                
                <div class="form-options">
                    <div class="checkbox-wrapper">
                        <input type="checkbox" id="rememberMe" name="rememberMe"
                               <#if login.rememberMe??>checked</#if>>
                        <label for="rememberMe">Se souvenir de moi</label>
                    </div>
                    
                    <#if realm.resetPasswordAllowed>
                        <a href="${url.loginResetCredentialsUrl}" class="forgot-link">
                            Mot de passe oublié ?
                        </a>
                    </#if>
                </div>
                
                <button type="submit" class="login-btn" id="kc-login">
                    Se connecter
                </button>
                
                <#if social?? && social.providers?? && social.providers?size != 0>
                    <div class="divider">
                        <div class="divider-line"></div>
                        <span class="divider-text">ou</span>
                        <div class="divider-line"></div>
                    </div>
                    
                    <#list social.providers as p>
                        <button type="button" onclick="location.href='${p.loginUrl}'" class="microsoft-btn">
                            <span class="microsoft-icon"></span>
                            Se connecter avec Microsoft
                        </button>
                    </#list>
                </#if>
                
                <div class="contact-section">
                    Vous n'avez pas de compte ?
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
            var passwordInput = document.getElementById('password');
            var eyeOpen = document.getElementById('eye-open');
            var eyeClosed = document.getElementById('eye-closed');
            
            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                eyeOpen.style.display = 'block';
                eyeClosed.style.display = 'none';
            } else {
                passwordInput.type = 'password';
                eyeOpen.style.display = 'none';
                eyeClosed.style.display = 'block';
            }
        }
    </script>
    
    </#if>
</@layout.registrationLayout>
