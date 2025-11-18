<#import "template.ftl" as layout>

<@layout.mainLayout active="account" bodyClass="account"; section>

    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/account.css" />
    <#elseif section == "content">

<div class="background">
    <div class="gradient-sphere sphere1"></div>
    <div class="gradient-sphere sphere2"></div>
    <div class="gradient-sphere sphere3"></div>
</div>

<div class="grid-pattern"></div>

<div class="account-container">
    <div class="account-card">

        <div class="logo-section">
            <img src="${url.resourcesPath}/images/MSAI.svg" alt="MindState Logo" class="logo-img" />
            <h1>MindState AI</h1>
            <p class="tagline">ACCOUNT SETTINGS</p>
        </div>

        <form id="kc-account-form" action="${url.accountUrl}" method="post">

            <div class="form-group">
                <label for="username">${msg("username")}</label>
                <input type="text" id="username" name="username"
                       value="${(account.username!'')}" readonly />
            </div>

            <div class="form-group">
                <label for="email">${msg("email")}</label>
                <input type="email" id="email" name="email"
                       value="${(account.email!'')}" />
            </div>

            <div class="form-group">
                <label for="firstName">${msg("firstName")}</label>
                <input type="text" id="firstName" name="firstName"
                       value="${(account.firstName!'')}" />
            </div>

            <div class="form-group">
                <label for="lastName">${msg("lastName")}</label>
                <input type="text" id="lastName" name="lastName"
                       value="${(account.lastName!'')}" />
            </div>

            <button type="submit" class="save-btn">
                ${msg("doSave")! "Save Changes"}
            </button>
        </form>

        <div class="signup-link">
            <a href="${url.logoutUrl}">${msg("doSignOut")! "Log out"}</a>
        </div>

    </div>
</div>

    </#if>
</@layout.mainLayout>
