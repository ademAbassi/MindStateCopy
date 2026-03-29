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
            <h1>MindState AI</h1>
            <p class="tagline">${msg("registerTitle")! "Create your account"}</p>
        </div>

        <form id="kc-register-form" action="${url.registrationAction}" method="post">

            <div class="form-group">
                <label for="firstName">${msg("firstName")}</label>
                <input type="text" id="firstName" name="firstName"
                       value="${(register.formData.firstName!'')}" required />
            </div>

            <div class="form-group">
                <label for="lastName">${msg("lastName")}</label>
                <input type="text" id="lastName" name="lastName"
                       value="${(register.formData.lastName!'')}" required />
            </div>

            <div class="form-group">
                <label for="email">${msg("email")}</label>
                <input type="email" id="email" name="email"
                       value="${(register.formData.email!'')}" required />
            </div>

            <div class="form-group">
                <label for="username">${msg("username")}</label>
                <input type="text" id="username" name="username"
                       value="${(register.formData.username!'')}" required />
            </div>

            <div class="form-group">
                <label for="password">${msg("password")}</label>
                <input type="password" id="password" name="password" required />
            </div>

            <div class="form-group">
                <label for="password-confirm">${msg("passwordConfirm")}</label>
                <input type="password" id="password-confirm" name="password-confirm" required />
            </div>

            <button type="submit" class="login-btn">
                ${msg("doRegister")}
            </button>
        </form>

        <div class="signup-link">
            ${msg("alreadyHaveAccount")! "Already have an account?"}
            <a href="${url.loginUrl}">${msg("doLogIn")}</a>
        </div>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
