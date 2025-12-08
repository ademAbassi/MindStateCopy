<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false; section>
    <#if section = "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
        <style>
            /* Style pour le logo seul */
            .logo-alone {
                position: absolute;
                top: 20px;
                left: 40px;
                z-index: 100;
            }
            
          
            
            /* Style pour le lien contact */
            .contact-link {
                color: var(--primary-blue);
                text-decoration: none;
                font-weight: 500;
                margin-left: 4px;
                cursor: pointer;
            }
            
            .contact-link:hover {
                text-decoration: underline;
            }
        </style>
    <#elseif section = "form">

<div class="fullscreen-container">
    <!-- Logo seul en haut à gauche -->
   

    <!-- Main Content - Centré verticalement -->
    <div class="main-content">
        <div class="login-box">
            <!-- Titre -->
            <div class="title-section">
                <h1>Se connecter</h1>
                <p class="subtitle">Transformez votre entreprise avec l'IA</p>
            </div>

            <!-- Formulaire -->
            <form id="kc-form-login" action="${url.loginAction}" method="post">
                <!-- Username -->
                <div class="input-field">
                    <label for="username">Nom d'utilisateur ou e-mail</label>
                    <input
                        type="text"
                        id="username"
                        name="username"
                        value="${(login.username!'')}"
                        placeholder="Entrez le nom d'utilisateur"
                        required
                        autofocus
                    />
                </div>

                <!-- Password -->
                <div class="input-field">
                    <label for="password">Mot de passe</label>
                    <input
                        type="password"
                        id="password"
                        name="password"
                        placeholder="Entrez le mot de passe"
                        required
                    />
                </div>

                <!-- Options -->
                <div class="form-options">
                    <div class="remember-me">
                        <input type="checkbox" id="rememberMe" name="rememberMe"
                               <#if login.rememberMe??>checked</#if>>
                        <label for="rememberMe">Se souvenir de moi</label>
                    </div>
                    
                    <#if realm.resetPasswordAllowed>
                        <a href="${url.loginResetCredentialsUrl}" class="forgot-password">
                            Mot de passe oublié ?
                        </a>
                    </#if>
                </div>

                <!-- Login Button -->
                <button type="submit" class="login-btn">
                    Se connecter
                </button>
            </form>

            <!-- Separator -->
            <div class="separator">
                <div class="line"></div>
                <span>Ou</span>
                <div class="line"></div>
            </div>

            <!-- Microsoft Button -->
            <#if social?? && social.providers?? && social.providers?size != 0>
                <#list social.providers as p>
                    <#if p.alias == "microsoft">
                        <a href="${p.loginUrl}" class="microsoft-btn">
                            <svg width="20" height="20" viewBox="0 0 21 21">
                                <rect x="1" y="1" width="9" height="9" fill="#F25022"/>
                                <rect x="11" y="1" width="9" height="9" fill="#7FBA00"/>
                                <rect x="1" y="11" width="9" height="9" fill="#00A4EF"/>
                                <rect x="11" y="11" width="9" height="9" fill="#FFB900"/>
                            </svg>
                            Se connecter avec Microsoft
                        </a>
                    </#if>
                </#list>
            </#if>

            <!-- Contact -->
            <div class="contact-info">
                Vous n'avez pas de compte ? 
                <a href="mailto:ai@mindstate.tech" class="contact-link">
                    Contactez-nous
                </a>
            </div>
        </div>
    </div>
</div>

    </#if>
</@layout.registrationLayout>