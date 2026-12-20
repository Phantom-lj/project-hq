# Portfolio deployment

**Live showcase:** [project-hq-nu.vercel.app](https://project-hq-nu.vercel.app/)

The portfolio build uses synthetic projects and a context-aware simulator. It stores edits, chat history, and drafts in the visitor's browser. **Reset demo** restores the initial samples after confirmation. The full application runs separately with authentication, a database, and optional live model providers. [Full application setup](LOCAL_SETUP.md)

## Preview locally

From the repository root, use Node.js 22 and a static file server:

```bash
cd apps/web
npm ci
npm run build:portfolio
python3 -m http.server 4173 --bind 127.0.0.1 --directory out
```

Open [the local preview](http://127.0.0.1:4173/) or [enter the workspace directly](http://127.0.0.1:4173/?demo=1). Use Ctrl+C to stop the static server. On Windows with Ubuntu in WSL, run the Python command through `wsl.exe` from the same `apps/web` directory if Python is installed there.

## Vercel build settings

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` |
| Framework preset | Other |
| Node.js | 22.x |
| Install | `npm ci` |
| Build | `npm run build:portfolio` |
| Output | `out` |

The [checked-in Vercel configuration](../apps/web/vercel.json) carries the framework, install, build, and output settings. The [build script](../apps/web/scripts/build-portfolio.mjs) activates portfolio mode and clears the application API URL. The only optional configuration is `NEXT_PUBLIC_PORTFOLIO_GITHUB_URL`, a public, credential-free GitHub repository URL. The portfolio build requires no provider or identity secrets. [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build) · [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports)

## Demo walkthrough

1. Choose **Try live demo**. Open Project LUNA, Smart Energy Monitor, or Project HQ.
2. Move a task on the board, open a project timeline, and find a decision in the Knowledge Library.
3. Ask Copilot about a sample project. Edit a simulated proposal and approve selected changes or discard it.
4. Reload to verify the browser kept your edits. Use **Reset demo** to restore the starting records.

The showcase has no shared accounts, backend sync, live AI providers, file attachment service, or integration credentials. Browser storage is scoped to the current origin and profile. [Verification evidence](TESTING.md)
