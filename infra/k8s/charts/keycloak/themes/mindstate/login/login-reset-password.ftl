<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
    <#elseif section == "form">

<div class="background">
    <div class="gradient-sphere sphere1"></div>
    <div class="gradient-sphere sphere2"></div>
    <div class="gradient-sphere sphere3"></div>
</div>

<div class="grid-pattern"></div>

<div class="login-container">
    <div class="login-card">

        <div class="logo-section">
            <img src="${url.resourcesPath}/images/MSAI.svg" alt="MindState Logo" class="logo-img">
            <h1>Reset Password</h1>
            <p class="tagline">${msg("emailForgotTitle")! "We’ll send you a reset link"}</p>
        </div>

        <form id="kc-reset-password-form" action="${url.loginAction}" method="post">
            <input type="hidden" name="client_id" value="${client.clientId?html}" />
            <input type="hidden" name="tab_id" value="${tabId}" />

            <div class="form-group">
                <label for="username">${msg("usernameOrEmail")}</label>
                <input type="text" id="username" name="username"
                       value="${(login.username!'')}" required />
            </div>

            <button type="submit" class="login-btn">
                ${msg("doSubmit")}
            </button>
        </form>

        <div class="signup-link">
            <a href="${url.loginUrl}">${msg("backToLogin")! "Back to login"}</a>
        </div>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
