# Plan: sign-in with Convex Auth for dev, preview and production

Status: proposal. Nothing is implemented yet. Implementing it adds `@convex-dev/auth`, plus `@convex-dev/resend` if an email-based sign-in is chosen. Both get pinned to exact versions.

## Goals

- People sign in to the app with Convex Auth.
- Dev, preview and production each have their own Convex deployment, with separate users, data and settings.
- No auth secrets in the repo or in GitHub. Settings live on each Convex deployment, and deploy keys live in Cloudflare.
- Every environment can be tested: dev by Claude inside the cloud container, previews and production by you in your browser.

## What Convex Auth gives us

Checked against Convex's docs in November 2026.

- **Version:** Convex Auth v2 (`@convex-dev/auth` 2.x) is the current stable release, and Convex recommends it for new projects. It's built on Convex components, which keep passwords and other sensitive data isolated.
- **No signing secrets:** each deployment signs its own access tokens. `convex/auth.config.ts` only declares `convexAuthProvider()`.
- **Frameworks:** it officially supports React single-page apps and Next.js. TanStack Start, which this app uses, isn't listed. So the plan uses the single-page-app mode: sign-in runs in the browser, and server-rendered HTML doesn't know who's signed in.
- **Per-deployment settings:** these are environment variables on each Convex deployment:
  - `SITE_URL`: the frontend's origin. It defaults to `http://localhost:5173`, while our dev server runs on port 3000.
  - `RP_ID`: passkeys only.
  - `RESEND_API_KEY` and `SENDER_EMAIL`: email-based methods only.
  - `AUTH_<PROVIDER>_*`: OAuth only.
- **Preview deployments** (a beta feature): with a preview deploy key, `npx convex deploy --preview-name <name>` creates a Convex deployment per branch, or reuses an existing one. Convex deletes them automatically after 5 days on the Free and Starter plans, and after 14 days on paid plans.
- **Project defaults:** environment-variable defaults can be set per deployment type, including preview (`npx convex env default set --type preview`), and new deployments pick them up.

## The three environments

|                   | Dev                                                 | Preview                                        | Production                    |
| ----------------- | --------------------------------------------------- | ---------------------------------------------- | ----------------------------- |
| Frontend          | `http://localhost:3000`, inside the cloud container | `https://<preview-name>.secrets.428.lol`       | `https://secrets.428.lol`     |
| Convex deployment | your personal dev deployment                        | `preview/<preview-name>`, created by the build | the production deployment     |
| Who tests         | Claude, with a headless browser and screenshots     | you                                            | you                           |
| Cloudflare Access | not involved                                        | yes                                            | yes, unless decided otherwise |
| Data              | dev data                                            | starts empty, optionally seeded                | real users                    |

## Sign-in method

Start with **username + password**. It works the same in all three environments:

- It needs no `SITE_URL`, no email provider, no OAuth apps and no per-branch settings.
- Claude can test sign-up, sign-in and sign-out from start to finish in the cloud container.
- Rate limiting and typed errors are built in.

The trade-off is that there's no self-service password reset, because there's no email. Someone who forgets their password needs an admin reset. That's acceptable for a small private app.

Other methods we can add later, and what each needs per environment:

- **Passkeys:**
  - With `RP_ID=secrets.428.lol`, passkeys work on production and on every preview subdomain.
  - Each preview still needs its own `SITE_URL`, because the passkey check compares exact origins.
  - Passkeys made in dev, which are tied to `localhost`, never work anywhere else. That's fine, since dev has separate users anyway.
- **Email + password, or magic link:**
  - Needs a Resend account, a verified sending domain such as `428.lol`, and `RESEND_API_KEY` and `SENDER_EMAIL` on each deployment. Set those once as project defaults per deployment type.
  - Each environment also needs a `SITE_URL` for the links in the emails.
  - Claude can't read an inbox, so you test email flows on previews.
- **OAuth (Google, GitHub, Apple, Discord):**
  - The callback address lives on each Convex deployment's `convex.site` host, so every deployment needs its own registered callback.
  - Previews get a new host for every branch, so OAuth isn't practical there. Use it in production, with a separate OAuth app for dev.

## How each environment works

### Dev

- Uses the personal dev deployment that already exists.
- Set `SITE_URL=http://localhost:3000` on it. It's only needed by methods that use `SITE_URL`, but it's harmless to set now.
- Claude runs `pnpm exec convex dev` and the app's dev server in the cloud session, tests sign-in with a headless browser, and sends you screenshots.
- You can't open the container's dev server in your own browser, so you review on previews.

### Preview

- Each branch builds on Cloudflare, gets a Convex preview deployment named after the branch, and is served at `https://<preview-name>.secrets.428.lol`.
- A build script in the repo, such as `scripts/cloudflare-build.sh`, runs `npx convex deploy` with the right key:
  - On `master`, the production deploy key.
  - On other branches, the preview deploy key and `--preview-name <preview-name>`.
  - Either way, `--cmd "pnpm run build" --cmd-url-env-var-name VITE_CONVEX_URL`, so the frontend is built against the matching Convex deployment.
- Cloudflare's build settings change as follows:
  - Build command: `bash scripts/cloudflare-build.sh`
  - Deploy command: `npx wrangler deploy` (production)
  - Preview builds: on, with the preview command `npx wrangler preview`
  - Two encrypted build variables: `CONVEX_PROD_DEPLOY_KEY` and `CONVEX_PREVIEW_DEPLOY_KEY`
- Settings shared by every preview are set as project defaults for the preview type. If a method needs it, a per-branch `SITE_URL` is set by the build script.
- A `--preview-run` seed function can create sample data when a preview deployment is first created.
- Cloudflare Access stays in front of previews.

### Production

- The production Convex deployment is created by the first `npx convex deploy` with the production key.
- Set `SITE_URL=https://secrets.428.lol` once with `npx convex env set --prod`, along with any method-specific settings.
- The build on `master` runs `npx convex deploy` with the production key, then `npx wrangler deploy`.

## Implementation, split into PRs

One feature per branch and PR:

1. **Convex Auth in dev:**
   - Add `@convex-dev/auth`, pinned.
   - Register the core and the username and password components in `convex/convex.config.ts`.
   - Add `convex/auth.config.ts` and `convex/auth.ts`.
   - Add a `users` table in `convex/schema.ts` and a `createUser` callback in `convex/users.ts`.
   - In the app, create the Convex client in the browser only, wrap the root route (`src/routes/__root.tsx`) in `ConvexAuthProvider`, and add sign-up, sign-in and sign-out screens. Signed-in content renders on the client.
   - Test sign-up, sign-in and sign-out with a headless browser in the container.
2. **Convex deploys from Cloudflare builds:**
   - Add `scripts/cloudflare-build.sh` and the preview seed function.
   - Update Cloudflare's build settings.
   - The first production deploy creates the production Convex deployment.
3. **More sign-in methods (optional):** passkeys, email or OAuth, following the per-environment notes above.

## What only you can do

- **Generate Convex deploy keys** in the Convex dashboard, under Project Settings: a production deploy key and a preview deploy key.
- **Store the keys in Cloudflare** as encrypted build variables named `CONVEX_PROD_DEPLOY_KEY` and `CONVEX_PREVIEW_DEPLOY_KEY`. Don't paste them into chat, GitHub or the repo.
- **Turn on preview builds** in the Worker under **Settings** → **Build** → **Branch control**.
- **Make the decisions** below.
- **For email sign-in only:** set up Resend and a verified domain, then set `RESEND_API_KEY` on each deployment with `npx convex env set RESEND_API_KEY` (it asks for the value), or as a project default.

## Decisions needed

- **Sign-in method:** username + password to start?
- **Cloudflare Access on production:**
  - Today only members of your Cloudflare account can reach the app, so Convex Auth would only tell those people apart.
  - If anyone else should sign in, such as gift recipients, production needs Access removed or a policy that admits them.
  - Previews keep Access either way.
- **Preview data:** start each preview empty, or seed sample data?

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
  - Sign-in uses the same connection, so Claude can test sign-up, sign-in and sign-out end to end in the container.

**Not checked yet:**

- **The setup script in a fresh container.** This session was resumed, and setup scripts only run when a container is built fresh. To check it, start a new session on the environment and confirm that `node_modules` exists before installing anything.
- **Convex Auth itself.** That needs `@convex-dev/auth`, which comes with the first implementation PR.
- **Convex deploys from Cloudflare builds,** for previews and production. Those need the deploy keys.
- **Passkeys.** Headless Chromium should be able to test them with a virtual authenticator, but this hasn't been tried.

**Keep the token variable a placeholder.** `CONVEX_OVERRIDE_ACCESS_TOKEN` only needs to exist so the Convex CLI starts, because the proxy replaces the header with the network secret anyway. Set its value to `placeholder`. A real token there is stored in plain text, and any command in a session can read it.

## To verify while implementing

- The branch variable Cloudflare's build sets (other projects on this account use `WORKERS_CI_BRANCH`), and a preview name that's valid for both Convex and Cloudflare. Branch names like `claude/...` contain `/`.
- Whether a preview deploy key can run `npx convex env set ... --deployment preview/<name>` for a per-branch `SITE_URL`.
- That `ConvexAuthProvider` and the Convex client work in TanStack Start when created only in the browser, with no errors during server rendering on Cloudflare Workers.

## Out of scope

- Server-side sign-in state, where server-rendered pages know the user. Convex Auth doesn't support TanStack Start for that today. Revisit if it does.
