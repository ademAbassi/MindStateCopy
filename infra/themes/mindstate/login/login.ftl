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
                <div class="input-wrapper">
                    <input
                        type="text"
                        id="username"
                        name="username"
                        value="${(login.username!'')}"
                        required autofocus
                    />
                </div>
            </div>

            <div class="form-group">
                <div class="input-wrapper">
                    <input
                        type="password"
                        id="password"
                        name="password"
                        required
                    />
                </div>
            </div>

            <div class="form-options">
                <div class="checkbox-wrapper">
                </div>

                <#if realm.resetPasswordAllowed>
                </#if>
            </div>

            <button type="submit" class="login-btn">
            </button>
        </form>

        <div class="contact-support">
            Don't have an account?
            <a href="mailto:ai@mindstate.tech" class="contact-link">Contact us!</a>
        </div>

        <!-- Identity Providers -->
            <div class="divider">
                <div class="divider-line"></div>
                <div class="divider-line"></div>
            </div>

            <div class="social-login">
                    <a href="${p.loginUrl}" class="social-btn">
                        <#if p.alias == "microsoft">
                            <svg width="18" height="18" viewBox="0 0 21 21">
                                <rect x="1" y="1" width="9" height="9" fill="#F25022"/>
                                <rect x="11" y="1" width="9" height="9" fill="#7FBA00"/>
                                <rect x="1" y="11" width="9" height="9" fill="#00A4EF"/>
                                <rect x="11" y="11" width="9" height="9" fill="#FFB900"/>
                            </svg>
                        </#if>
                        ${p.displayName}
                    </a>
                </#list>
            </div>
        </#if>

            <div class="signup-link">
            </div>
        </#if>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
