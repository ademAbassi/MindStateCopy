<#import "template.ftl" as layout>

<@layout.mainLayout active="applications" bodyClass="account"; section>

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

        <h2 class="section-title">${msg("applicationsHtmlTitle")! "Connected applications"}</h2>

        <#if applications?has_content>
            <ul>
                <#list applications as app>
                    <li style="margin-bottom: 12px;">
                        <strong>${app.client.name!app.client.clientId}</strong>
                        <br/>
                        ${msg("applicationAccess")! "Has access to your account"}
                    </li>
                </#list>
            </ul>
        <#else>
            <p>${msg("noApplications")! "No applications with active access."}</p>
        </#if>

    </div>
</div>

    </#if>
</@layout.mainLayout>
