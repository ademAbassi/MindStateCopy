<#import "template.ftl" as layout>

<@layout.mainLayout active="federatedIdentity" bodyClass="account"; section>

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

        <h2 class="section-title">${msg("federatedIdentitiesHtmlTitle")! "Linked identities"}</h2>

        <#if identities?has_content>
            <ul>
                <#list identities as idp>
                    <li style="margin-bottom: 12px;">
                        <strong>${idp.identityProviderDisplayName}</strong>
                        <#if idp.connected>
                            – ${msg("federatedIdentityConnected")! "Connected"}
                        <#else>
                            – ${msg("federatedIdentityNotActive")! "Not connected"}
                        </#if>
                    </li>
                </#list>
            </ul>
        <#else>
            <p>${msg("noFederatedIdentities")! "No linked identities."}</p>
        </#if>

    </div>
</div>

    </#if>
</@layout.mainLayout>
