# Project HQ portfolio deployment

The portfolio mode is a static showcase of Project HQ. It uses the redesigned React workspace with synthetic data and a browser-only adapter. The full application uses the FastAPI service, Keycloak sessions and the configured database.

## Preview locally

Use Node.js 22 or a later version supported by the project. From the repository root, run:

```bash
cd apps/web
npm ci
npm run lint
npm run typecheck
npm run build:portfolio
python -m http.server 4173 --bind 127.0.0.1 --directory out
```

Use `python3` on systems where that is the Python launcher. Open [the landing page](http://127.0.0.1:4173/) and choose **Try live demo**, or open the [workspace directly](http://127.0.0.1:4173/?demo=1). The static server serves the exported files. You can use any static file server in its place. Use Ctrl+C to stop the preview.

On this Windows checkout, you can run the first four commands in PowerShell and start the static server from the same `apps/web` directory with:

```powershell
wsl.exe -d Ubuntu-24.04 -- python3 -m http.server 4173 --bind 127.0.0.1 --directory out
```

To preview the full application, use the [local Docker, PostgreSQL and Keycloak instructions](IDENTITY.md). The normal build command is `npm run build`. Plain SQLite setup is in the [local installation guide](LOCAL_SETUP.md).

## Configure Vercel after publication approval

1. Import the approved GitHub repository into Vercel and set the **Root Directory** to `apps/web`.
2. Use **Other** as the Framework Preset and **Node.js 22.x**. The checked-in [Vercel configuration](../apps/web/vercel.json) specifies `npm ci` as the Install Command, `npm run build:portfolio` as the Build Command, and `out` as the Output Directory. Only that exported directory is served. [Vercel build settings](https://vercel.com/docs/builds/configure-a-build) · [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports)
3. Set `NEXT_PUBLIC_PORTFOLIO_GITHUB_URL` only if the repository has moved. Use a credential-free `https://github.com/OWNER/REPOSITORY` URL. This is a public link. The build script sets `NEXT_PUBLIC_PROJECT_HQ_MODE=portfolio` and clears `NEXT_PUBLIC_API_URL`. The showcase needs no environment secrets.
4. Check the deployment preview. Open the landing page, enter the demo, create a task, reload the project URL, ask Copilot a question, approve a proposal and reset the demo. Check the mobile menu and GitHub link. Add the verified demo URL to the README after the deployment is approved.

## Browser data and feature scope

- The first visit starts with Project LUNA, Smart Energy Monitor and Project HQ. Dates are relative to the sample’s initialization. Each origin and browser profile has its own records and conversation history.
- **Reset demo** asks for confirmation, then restores the three samples and clears changes, drafts, and chat history in that browser. If the browser refuses storage, edits show a save error.
- Copilot uses deterministic rules and the selected demo project’s records. Plan generation uses the submitted description. The preview has no real AI-provider, credential, identity, team-membership, attachment or integration services.
- The full app retains its server-side workspace checks, Keycloak authentication, managed providers, custom keys, Ollama, and existing data. Use that mode to evaluate those features.

## Publication audit

The local history was inspected without rewriting any refs. Commit metadata includes an email address outside GitHub’s no-reply domain. Publishing those existing commits would publish that metadata too. A separate local Codex snapshot ref contains the design-reference archive. That archive is absent from the branch and tag history and from the publication candidate. Publish only the intended branch after reviewing its commit metadata. The publication candidate keeps authored source, documentation and selected synthetic screenshots. Reference archives, raw review galleries, local databases, dependencies, secrets and build output stay outside it.
