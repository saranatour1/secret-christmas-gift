# Plan: OAuth sign-in with Convex Auth for dev, preview and production

Status: proposal. Nothing is implemented yet.

- **Sign-in:** OAuth only, with GitHub and Google. Apple and Discord follow the same pattern and can be added later.
- **Not included:** passwords and email-based sign-in, so no Resend.
- **Package:** implementing it adds one package, `@convex-dev/auth`, pinned to an exact version.

## Goals

- People sign in to the app with their GitHub or Google account.
- Dev, preview and production each have their own Convex deployment and their own OAuth apps.
- No secrets in the repo or in GitHub. OAuth client secrets live on Convex deployments, and Convex deploy keys live in Cloudflare.
- The setup works with Claude Code cloud sessions. See "Checked in a Claude Code cloud session" below.

## What Convex Auth gives us

Checked against Convex's docs in November 2026.

- **Version:** Convex Auth v2 (`@convex-dev/auth` 2.x) is the current stable release, and Convex recommends it for new projects.
- **Providers:** it has built-in OAuth for Apple, Google, GitHub and Discord. Each provider is its own component, registered in `convex/convex.config.ts`.
- **No signing secrets:** each deployment signs its own access tokens. `convex/auth.config.ts` only declares `convexAuthProvider()`.
- **Frameworks:** it officially supports React single-page apps and Next.js. TanStack Start, which this app uses, isn't listed. So sign-in runs in the browser, and server-rendered HTML doesn't know who's signed in.

## How an OAuth sign-in travels

1. On the app (for example `https://secrets.428.lol`), the person clicks "Continue with GitHub". The app calls the Convex function `startSignInWithGithub` and passes its own origin as the place to come back to.
2. The browser goes to GitHub, and the person approves.
3. GitHub sends the browser to the **callback URL**, which lives on the Convex deployment, not on your domain: `https://<deployment>.convex.site/oauth/github/callback`.
4. Convex checks that the return address is in its allowed list, then sends the browser back to the **app**.
5. The app calls `completeSignInWithGithub`, and the person is signed in.

So every environment needs two addresses set correctly.

| Address                                         | What it is                                                   | Where you set it                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **Callback URL** (also called the redirect URI) | `https://<deployment>.convex.site/oauth/<provider>/callback` | In the GitHub or Google app settings                                                          |
| **App URL** (the "main app" address)            | The frontend's origin, such as `https://secrets.428.lol`     | In GitHub's "Homepage URL", Google's "Authorized JavaScript origins", and Convex's `SITE_URL` |

- `<deployment>` is the Convex deployment's name. To print the exact base address, run `npx convex env get CONVEX_SITE_URL`. Add `--prod` for production, or `--deployment <ref>` for another deployment.
- `/oauth/<provider>` is set by `httpPrefix` in `convex/convex.config.ts`, for example `/oauth/github` and `/oauth/google`.
- `SITE_URL` is used in `convex/auth.ts` as `allowedRedirectOrigins`. Convex only sends people back to origins in that list, which must be exact, with no wildcards.

## The three environments

|                        | Dev                                                     | Preview (staging)                                       | Production                                    |
| ---------------------- | ------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------- |
| App URL                | `http://localhost:3000`, inside the cloud container     | `https://staging.secrets.428.lol`                       | `https://secrets.428.lol`                     |
| Convex deployment      | your personal dev deployment                            | one shared staging deployment                           | the production deployment                     |
| OAuth apps             | optional, only for running the app on your own computer | "Secret Christmas Gift (staging)" for GitHub and Google | "Secret Christmas Gift" for GitHub and Google |
| Who tests real sign-in | nobody, see below                                       | you                                                     | you                                           |
| Cloudflare Access      | not involved                                            | yes                                                     | yes, unless decided otherwise                 |

### Why previews share one staging setup

The callback URL depends on the Convex deployment, so it has to be fixed before it can be registered:

- A GitHub OAuth app accepts exactly one callback URL.
- Google accepts a list, but every entry has to be added by hand.
- Per-branch Convex preview deployments get a new `convex.site` address for every branch, which can't be registered in advance.

So previews use one long-lived staging Convex deployment and one fixed app URL:

- Every push to a branch other than `master` deploys to the Cloudflare preview named `staging`, with `npx wrangler preview --name staging`, served at `https://staging.secrets.428.lol`.
- That preview's backend is the staging Convex deployment.
- The callback URL and app URL never change, so the staging OAuth apps are registered once.

The trade-off is that one branch is on staging at a time: the last push wins. That's fine when working on one branch at a time.

The alternative is a per-branch preview at `https://<branch>.secrets.428.lol`, all sharing the staging backend. Then the build script has to add each branch's origin to an allowed-origins variable on the staging deployment. That allows parallel previews, but every branch shares staging's data and schema.

## Setting up the OAuth apps

Repeat these steps for each environment that needs real sign-in: staging and production. Use separate OAuth apps per environment, so production's secrets are never used anywhere else.

### GitHub

1. Go to GitHub → **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**.
2. Fill in:
   - **Application name:** `Secret Christmas Gift`, or `Secret Christmas Gift (staging)`.
   - **Homepage URL:** the app URL, `https://secrets.428.lol` or `https://staging.secrets.428.lol`.
   - **Authorization callback URL:** the callback URL, `https://<deployment>.convex.site/oauth/github/callback`, using the production or staging deployment.
3. Choose **Register application**, then **Generate a new client secret**.
4. Copy the **Client ID** and **Client secret** straight into the Convex dashboard. See "Setting the values in Convex" below.

### Google

1. In Google Cloud Console → **APIs & Services**, set up the **OAuth consent screen** first, if the project doesn't have one yet.
2. Go to **Credentials** → **Create credentials** → **OAuth client ID** → **Web application**.
3. Fill in:
   - **Authorized JavaScript origins:** the app URL, `https://secrets.428.lol` or `https://staging.secrets.428.lol`.
   - **Authorized redirect URIs:** the callback URL, `https://<deployment>.convex.site/oauth/google/callback`.
4. Choose **Create**, then copy the **Client ID** and **Client secret** straight into the Convex dashboard.

### Setting the values in Convex

In the Convex dashboard, open the deployment (production or staging) → **Settings** → **Environment Variables**, and add:

- `AUTH_GITHUB_CLIENT_ID` and `AUTH_GITHUB_CLIENT_SECRET`
- `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET`
- `SITE_URL`: the app URL. That's `https://secrets.428.lol` for production, or `https://staging.secrets.428.lol` for staging.

Paste the secrets only into the Convex dashboard. Never paste them into chat, GitHub or the repo. Claude can set non-secret values such as `SITE_URL` from the cloud session with `npx convex env set`.

## How each environment works

### Dev, in the cloud container

- The app runs at `http://localhost:3000` inside the container, against your personal dev deployment, with `SITE_URL=http://localhost:3000`.
- A real OAuth sign-in can't be completed there. It needs your actual GitHub or Google login, and you can't open the container's `localhost` from your browser.
- Claude tests everything around it:
  - The signed-out screens.
  - That "Continue with GitHub" sends the browser to GitHub with the right callback URL.
  - The backend logic, with Convex Auth's `convex-test` helpers (`registerGithubOauth`). That needs `convex-test` as a dev dependency, which would be asked about first.
- A dev OAuth app is only needed if you run the app on your own computer. Its homepage would be `http://localhost:3000`, and its callback would be the dev deployment's `convex.site` callback.

### Preview (staging)

- Created once:
  - A long-lived cloud deployment in the Convex project, for example with `npx convex deployment create`.
  - A deploy key scoped to it, from `npx convex deployment token create`.
  - The staging OAuth apps described above.
- Each push to a non-`master` branch runs, in Cloudflare's build:
  - `npx convex deploy` with the staging key and `--cmd "pnpm run build" --cmd-url-env-var-name VITE_CONVEX_URL`,
  - then `npx wrangler preview --name staging`.
- You test real sign-in at `https://staging.secrets.428.lol`, after passing Cloudflare Access.

### Production

- The production Convex deployment is created by the first `npx convex deploy` with the production key. Its callback URL is known only after that, so register the production OAuth apps once it exists.
- Each push to `master` runs `npx convex deploy` with the production key, then `npx wrangler deploy`.
- The OAuth callback lives on `convex.site`, which Cloudflare Access doesn't cover. So Access never blocks the callback, and people still pass Access before reaching the app.

## Cloudflare build changes

- **A build script** in the repo, `scripts/cloudflare-build.sh`, picks the key by branch:
  - On `master`: `CONVEX_PROD_DEPLOY_KEY`.
  - On other branches: `CONVEX_STAGING_DEPLOY_KEY`.
  - Either way it then runs `npx convex deploy ... --cmd "pnpm run build" --cmd-url-env-var-name VITE_CONVEX_URL`.
- **Cloudflare settings:**
  - Build command: `bash scripts/cloudflare-build.sh`
  - Deploy command: `npx wrangler deploy`
  - Preview builds: on, with the preview command `npx wrangler preview --name staging`
- **Encrypted build variables in Cloudflare:** `CONVEX_PROD_DEPLOY_KEY` and `CONVEX_STAGING_DEPLOY_KEY`.

## Implementation, split into PRs

1. **Convex Auth with GitHub and Google:**
   - Add `@convex-dev/auth`, pinned.
   - Register the core and the GitHub and Google components in `convex/convex.config.ts`, with `httpPrefix` `/oauth/github` and `/oauth/google`.
   - Add `convex/auth.config.ts` and `convex/auth.ts` (with `setupGithub`, `setupGoogle` and `allowedRedirectOrigins: [SITE_URL]`).
   - Add a `users` table in `convex/schema.ts`, and `createUser` callbacks in `convex/model/users.ts`.
   - In the app, create the Convex client in the browser only, wrap the root route (`src/routes/__root.tsx`) in `ConvexAuthProvider`, and add "Continue with GitHub", "Continue with Google" and sign-out.
   - Test as far as the container allows.
2. **Staging and production deploys from Cloudflare builds:**
   - Create the staging deployment and its key.
   - Add `scripts/cloudflare-build.sh`.
   - Update Cloudflare's build settings.
   - The first production deploy creates the production Convex deployment.
3. **Register the OAuth apps** for staging and production, and set their values in Convex. Then you test sign-in on staging, then on production.

## What only you can do

- **Create the OAuth apps** on GitHub and Google, for staging and production.
- **Paste the client IDs and secrets** into each Convex deployment's environment variables in the Convex dashboard.
- **Store the Convex deploy keys** for production and staging as encrypted Cloudflare build variables.
- **Turn on preview builds** in the Worker under **Settings** → **Build** → **Branch control**.
- **Make the decisions** below.

## Decisions needed

- **Providers:** GitHub and Google, or only one of them?
- **Previews:** one fixed staging preview (recommended), or per-branch previews sharing the staging backend?
- **Cloudflare Access on production:**
  - Today only members of your Cloudflare account can reach the app.
  - If anyone else should sign in, such as gift recipients, production needs Access removed or a policy that admits them.
  - Staging keeps Access either way.

## Checked in a Claude Code cloud session

On November 30, 2026, these were run in a Claude Code cloud session on the shared **Convex projects** environment, against this project's Convex dev deployment.

**Works:**

- **Convex login:** the environment's `CONVEX_OVERRIDE_ACCESS_TOKEN` variable reached the session automatically. With the Convex token supplied by the network proxy, `npx convex login status` and `npx convex dev --once` both worked.
- **Reconnecting:** with `.env.local` removed, as in a brand-new session, `npx convex dev --once --configure existing --team <team-slug> --project <project-name> --dev-deployment cloud` recreated an identical `.env.local` for the same dev deployment.
- **Live connection:** headless Chromium in the container, which is what Claude uses for testing, opened the Convex WebSocket through the network proxy in about 1 second, with no extra proxy settings.
- **Round trip:**
  - Claude pushed a temporary query and mutation, which wrote no data, to the dev deployment.
  - From the browser, a query subscription returned its first result in 636 ms, and a mutation returned in 225 ms.
  - Claude then removed the temporary functions and pushed again.
  - The sign-in functions use the same connection.

**Not checked yet:**

- **The setup script in a fresh container.** This session was resumed, and setup scripts only run when a container is built fresh.
- **Convex Auth itself.** That comes with the first implementation PR.
- **A complete OAuth sign-in.** It can't happen in the container. You check it on staging.
- **Convex deploys from Cloudflare builds,** which need the deploy keys.

**Keep the token variable a placeholder.** `CONVEX_OVERRIDE_ACCESS_TOKEN` only needs to exist so the Convex CLI starts, because the proxy replaces the header with the network secret anyway. Set its value to `placeholder`. A real token there is stored in plain text, and any command in a session can read it.

## To verify while implementing

- That `npx wrangler preview --name staging` works as Cloudflare's preview command, and that `https://staging.secrets.428.lol` is covered by the existing Access app (`*.secrets.428.lol`).
- How to create the long-lived staging deployment and its scoped key with `npx convex deployment create` and `npx convex deployment token create`, and that `npx convex deploy` targets it with that key.
- That `ConvexAuthProvider` and the Convex client work in TanStack Start when created only in the browser, with no errors during server rendering on Cloudflare Workers.

## Out of scope

- Passwords, magic links and email (Resend).
- Server-side sign-in state, where server-rendered pages know the user. Convex Auth doesn't support TanStack Start for that today.
