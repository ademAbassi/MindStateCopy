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
            <h1>${msg("updatePasswordTitle")! "Update password"}</h1>
            <p class="tagline">${msg("updatePasswordMessage")! "Choose a new secure password"}</p>
        </div>

        <form id="kc-passwd-update-form" action="${url.loginAction}" method="post">

            <#if password?? && password.isSet()>
                <div class="form-group">
                    <label for="password-old">${msg("password")}</label>
                    <input type="password" id="password-old" name="password-old" required />
                </div>
            </#if>

            <div class="form-group">
                <label for="password-new">${msg("passwordNew")! "New password"}</label>
                <input type="password" id="password-new" name="password-new" required />
            </div>

            <div class="form-group">
                <label for="password-confirm">${msg("passwordConfirm")}</label>
                <input type="password" id="password-confirm" name="password-confirm" required />
            </div>

            <button type="submit" class="login-btn">
                ${msg("doSubmit")}
            </button>
        </form>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
