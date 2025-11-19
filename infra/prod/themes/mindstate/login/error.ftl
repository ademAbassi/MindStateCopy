<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false; section>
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
            <h1>${msg("errorTitle")! "Something went wrong"}</h1>
            <p class="tagline">${message.summary}</p>
        </div>

        <div class="contact-support">
            <a href="${url.loginUrl}" class="contact-link">
                ${msg("backToLogin")! "Back to login"}
            </a>
        </div>

    </div>
</div>

    </#if>
</@layout.registrationLayout>
