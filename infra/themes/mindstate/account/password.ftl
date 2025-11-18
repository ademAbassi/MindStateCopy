<#import "template.ftl" as layout>

<@layout.mainLayout active="password" bodyClass="account"; section>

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

        <h2 class="section-title">${msg("changePasswordHtmlTitle")! "Change password"}</h2>

        <form id="kc-account-password-form" action="${url.passwordUrl}" method="post">

            <div class="form-group">
                <label for="password-old">${msg("password")}</label>
                <input type="password" id="password-old" name="password-old" required />
            </div>

            <div class="form-group">
                <label for="password-new">${msg("passwordNew")}</label>
                <input type="password" id="password-new" name="password-new" required />
            </div>

            <div class="form-group">
                <label for="password-confirm">${msg("passwordConfirm")}</label>
                <input type="password" id="password-confirm" name="password-confirm" required />
            </div>

            <button type="submit" class="save-btn">
                ${msg("doSave")! "Update Password"}
            </button>
        </form>

    </div>
</div>

    </#if>
</@layout.mainLayout>
