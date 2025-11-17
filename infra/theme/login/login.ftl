<#import "template.ftl" as layout>
<@layout.registrationLayout>
    <div class="kc-login-wrapper">
        <div class="kc-header">
            <img src="${url.resourcesPath}/images/logo.png" alt="MindState Logo" class="logo"/>
            <h1>Welcome to MindState</h1>
        </div>

        <form id="kc-form-login" action="${url.loginAction}" method="post">
            <div class="form-group">
                <label for="username">Email</label>
                <input id="username" name="username" type="text" class="input" autofocus />
            </div>

            <div class="form-group">
                <label for="password">Password</label>
                <input id="password" name="password" type="password" class="input" />
            </div>

            <input type="hidden" name="credentialId" />

            <div class="actions">
                <button type="submit" class="btn-primary">Sign in</button>
            </div>
        </form>

        <#if social.providers?has_content>
            <div class="social-login">
                <h3>Sign in with</h3>
                <#list social.providers as p>
                <a class="social-btn" href="${p.loginUrl}">
                    ${p.displayName}
                </a>
                </#list>
            </div>
        </#if>
    </div>
</@layout.registrationLayout>
