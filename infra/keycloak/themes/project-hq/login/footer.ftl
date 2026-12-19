<#macro content>
  <aside class="hq-art" aria-label="Project HQ">
    <img class="hq-logo" src="${url.resourcesPath}/hq/logo-on-dark.svg" alt="Project HQ" width="176" height="33" />
    <div class="hq-art-copy hq-copy-default">
      <p class="hq-art-title">Pick up where<br class="hq-art-break" /> you left off.</p>
      <p>Your projects, decisions and next steps are right where you left them.</p>
    </div>
    <div class="hq-art-copy hq-copy-register">
      <p class="hq-art-title">Great ideas start here.</p>
      <p>Create your workspace and turn your next idea into a working project.</p>
    </div>
    <div class="hq-art-copy hq-copy-verify">
      <p class="hq-art-title">Check your inbox.</p>
      <p>Verify your email to finish setting up Project HQ.</p>
    </div>
    <div class="hq-art-copy hq-copy-recovery">
      <p class="hq-art-title">Get back to your work.</p>
      <p>Follow the steps to recover access to your account.</p>
    </div>
  </aside>
  <div class="hq-auth-footer">
    <#if properties.phqSignIn?has_content>
      <a class="hq-return-signin" href="${properties.phqSignIn}">Return to sign in</a>
    </#if>
    <#if properties.phqHomepage?has_content>
      <a href="${properties.phqHomepage}">← Back to homepage</a>
    </#if>
  </div>
</#macro>
