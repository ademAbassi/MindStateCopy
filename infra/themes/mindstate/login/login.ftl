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

        <!-- Login form -->
        <form id="kc-form-login" action="${url.loginAction}" method="post">

            <div class="form-group">
                <label for="username">Username or email</label>
                <div class="input-wrapper">
                    <input 
                        type="text" 
                        id="username" 
                        name="username" 
                        value="${(login.username!'')}" 
                        placeholder="Enter your username or email" 
                        required autofocus
                    />
                </div>
            </div>

            <div class="form-group">
                <label for="password">Password</label>
                <div class="input-wrapper">
                    <input 
                        type="password" 
                        id="password" 
                        name="password" 
                        placeholder="Enter your password" 
                        required
                    />
                </div>
            </div>

            <div class="form-options">
                <div class="checkbox-wrapper">
                    <input type="checkbox" id="rememberMe" name="rememberMe" <#if login.rememberMe??>checked</#if>>
                    <label for="rememberMe">Remember me</label>
                </div>

                <#if realm.resetPasswordAllowed>
                    <a href="${url.loginResetCredentialsUrl}" class="forgot-link">Forgot password?</a>
                </#if>
            </div>

            <button type="submit" class="login-btn">
                Sign In
            </button>
        </form>
        <!-- Identity Providers Debug -->
        <#if .data_model?keys?seq_contains("identityProviders")>
            <p style="color:white">IDP variable exists</p>
            <p style="color:white">IDP count: ${(identityProviders?size)!0}</p>
            <#list identityProviders as p>
                <p style="color:white">
                    Provider: alias=${p.alias!''}, display=${p.displayName!''}, url=${p.loginUrl!''}
                </p>
            </#list>
        <#else>
            <p style="color:red">No identityProviders injected by Keycloak</p>
        </#if>

        <!-- Identity Providers -->
                <#if social?? && social.providers?? && social.providers?size != 0>
                <div class="divider">
                    <div class="divider-line"></div>
                    <span class="divider-text">Or continue with</span>
                    <div class="divider-line"></div>
                </div>

                <div class="social-login">
                    <#list social.providers as p>
                        <a href="${p.loginUrl}" class="social-btn">
                            <#if p.alias == "microsoft">
                                <!-- Microsoft Icon -->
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

        <!-- Registration -->
        <#if realm.registrationAllowed>
            <div class="signup-link">
                Don't have an account? 
                <a href="${url.registrationUrl}">Sign up for free</a>
            </div>
        </#if>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
