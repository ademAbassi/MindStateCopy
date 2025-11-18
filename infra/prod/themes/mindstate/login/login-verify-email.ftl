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
            <h1>${msg("emailVerifyTitle")! "Verify your email"}</h1>
            <p class="tagline">
                ${msg("emailVerifyInstruction1")! "We sent a verification link to your email address."}
            </p>
        </div>

        <div class="contact-support">
            ${msg("emailVerifyInstruction2")! "If you don’t see it, check your spam folder."}
        </div>

        <form action="${url.loginAction}" method="post" style="margin-top: 24px;">
            <button type="submit" class="login-btn">
                ${msg("doContinue")! "Continue"}
            </button>
        </form>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
