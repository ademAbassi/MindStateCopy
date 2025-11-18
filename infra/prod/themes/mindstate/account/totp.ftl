<#import "template.ftl" as layout>

<@layout.mainLayout active="totp" bodyClass="account"; section>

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

        <h2 class="section-title">${msg("authenticatorTitle")! "Two-factor authentication"}</h2>

        <#-- This uses the same variables the default theme uses for TOTP setup -->
        <#if totp.enabled>
            <p>${msg("authenticatorConfigured")! "Authenticator App is already configured."}</p>
        <#else>
            <p>${msg("authenticatorScan")! "Scan the QR code below with your authenticator app."}</p>

            <div style="margin: 16px 0;">
                <img src="data:image/png;base64,${totp.totpSecretQrCode}" alt="QR Code">
            </div>

            <p>${msg("authenticatorManual")! "Or enter this code manually:"}</p>
            <code>${totp.totpSecret}</code>

            <form action="${url.totpUrl}" method="post" style="margin-top: 24px;">
                <div class="form-group">
                    <label for="totp">${msg("authenticatorCode")! "One-time code"}</label>
                    <input type="text" id="totp" name="totp" required />
                </div>

                <button type="submit" class="save-btn">
                    ${msg("doSave")! "Enable 2FA"}
                </button>
            </form>
        </#if>

    </div>
</div>

    </#if>
</@layout.mainLayout>
