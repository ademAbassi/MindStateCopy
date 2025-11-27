<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
    <#elseif section == "form">

<!-- Background -->
<div class="background">
    <div class="gradient-sphere sphere1"></div>
    <div class="gradient-sphere sphere2"></div>
    <div class="gradient-sphere sphere3"></div>
</div>

<div class="grid-pattern"></div>

<div class="login-container">
    <div class="login-card">

        <!-- Logo -->
        <div class="logo-section">
            <img src="${url.resourcesPath}/images/MSAI.svg" alt="MindState Logo" class="logo-img">
            <h1>MindState AI</h1>
            <p class="tagline">AGENTIC AI PLATFORM</p>
        </div>

        <form id="kc-form-login" action="${url.loginAction}" method="post">

            <div class="form-group">
    <label for="username">${msg("usernameOrEmail")}</label>
    <div class="input-wrapper">
        <span class="input-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M4 4H20C21.1 4 22 4.9 22 6V18C22 19.1 21.1 20 20 20H4C2.9 20 2 19.1 2 18V6C2 4.9 2.9 4 4 4Z"
                      stroke="currentColor" stroke-width="2"/>
                <path d="M22 6L12 13L2 6" stroke="currentColor" stroke-width="2"/>
            </svg>
        </span>

        <input
            type="text"
            id="username"
            name="username"
            value="${(login.username!'')}"
            placeholder="${msg('usernameOrEmail')}"
            required autofocus
        />
    </div>
</div>


            <div class="form-group">
    <label for="password">${msg("password")}</label>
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
            placeholder="${msg('password')}"
            required
        />
    </div>
</div>


            <div class="form-options">
                <div class="checkbox-wrapper">
                    <input type="checkbox" id="rememberMe" name="rememberMe"
                           <#if login.rememberMe??>checked</#if>>
                    <label for="rememberMe">${msg("rememberMe")}</label>
                </div>

                <#if realm.resetPasswordAllowed>
                    <a href="${url.loginResetCredentialsUrl}" class="forgot-link">
                        ${msg("doForgotPassword")}
                    </a>
                </#if>
            </div>

            <button type="submit" class="login-btn">
                ${msg("doLogIn")}
            </button>
        </form>

        <div class="contact-support">
            Don't have an account?
            <a href="mailto:ai@mindstate.tech" class="contact-link">Contact us!</a>
        </div>

        <!-- Identity Providers -->
        <#if social?? && social.providers?? && social.providers?size != 0>
            <div class="divider">
                <div class="divider-line"></div>
                <span class="divider-text">${msg("identity-provider-login-label")! "Or continue with"}</span>
                <div class="divider-line"></div>
            </div>

            <div class="social-login">
                <#list social.providers as p>
                    <a href="${p.loginUrl}" class="social-btn">
                        <#if p.alias == "Microsoft">
                            <svg width="18" height="18" viewBox="0 0 21 21">
                                <rect x="1" y="1" width="9" height="9" fill="#F25022"/>
                                <rect x="11" y="1" width="9" height="9" fill="#7FBA00"/>
                                <rect x="1" y="11" width="9" height="9" fill="#00A4EF"/>
                                <rect x="11" y="11" width="9" height="9" fill="#FFB900"/>
                            </svg>
                        </#if>
                        ${p.displayName?cap_first}
                    </a>
                </#list>
            </div>
        </#if>

        <#if realm.registrationAllowed && !registrationDisabled??>
            <div class="signup-link">
                ${msg("noAccount")}
                <a href="${url.registrationUrl}">${msg("doRegister")}</a>
            </div>
        </#if>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
