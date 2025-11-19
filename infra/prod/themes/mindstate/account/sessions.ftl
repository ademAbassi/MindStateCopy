<#import "template.ftl" as layout>

<@layout.mainLayout active="sessions" bodyClass="account"; section>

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

        <h2 class="section-title">${msg("sessionsHtmlTitle")! "Active sessions"}</h2>

        <#if sessions?has_content>
            <ul>
                <#list sessions as s>
                    <li style="margin-bottom: 12px;">
                        <strong>${s.ipAddress}</strong> — ${s.browser} — ${s.os}
                        <br/>
                        ${s.started} • ${s.lastAccess}
                    </li>
                </#list>
            </ul>
        <#else>
            <p>${msg("sessionsEmpty")! "No active sessions."}</p>
        </#if>

        <form action="${url.sessionsUrl}" method="post" style="margin-top: 24px;">
            <button type="submit" name="logout-all" value="on" class="danger-btn">
                ${msg("doLogOutAllSessions")! "Log out all sessions"}
            </button>
        </form>

    </div>
</div>

    </#if>
</@layout.mainLayout>
