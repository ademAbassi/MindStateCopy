<#import "template.ftl" as layout>

<@layout.mainLayout active="log" bodyClass="account"; section>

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

        <h2 class="section-title">${msg("accountLogHtmlTitle")! "Account activity"}</h2>

        <#if log?has_content>
            <ul>
                <#list log as e>
                    <li style="margin-bottom: 12px;">
                        <strong>${e.date}</strong> – ${e.operationType}
                        <#if e.details??>
                            <br/>
                            ${e.details?join(", ")}
                        </#if>
                    </li>
                </#list>
            </ul>
        <#else>
            <p>${msg("noLog")! "No recent activity."}</p>
        </#if>

    </div>
</div>

    </#if>
</@layout.mainLayout>
