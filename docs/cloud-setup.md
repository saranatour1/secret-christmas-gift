# Cloud setup: Convex, Claude Code cloud environments and Cloudflare

This repo is built by Claude Code in a cloud session, uses Convex as its backend, and is deployed to Cloudflare Workers behind Cloudflare Access. This guide covers how that's set up and how to reuse the same setup for new repositories.

- **One-time setup** happens once per account and is shared by every project.
- **Per-project setup** happens for each new repository.

Values in `<angle brackets>` are placeholders. Never commit tokens, keys or `.env` files.

## How the pieces fit

- **Claude Code cloud environment**: the container Claude works in. It holds the network rules, credentials and setup script, and every repository that uses it shares them.
- **Convex**: the backend. Claude uses your Convex account through a token that the environment's network proxy adds to requests.
- **GitHub**: the source. Claude pushes branches and opens pull requests.
- **Cloudflare Workers Builds**: builds the default branch from GitHub and deploys it to a custom domain.
- **Cloudflare Access**: puts a sign-in in front of production and previews.

## One-time setup

### 1. Claude Code cloud environment

Create one personal environment and use it for every Convex project. Here it's called **Convex projects**.

- **Network access:** Limited, with package managers allowed, plus these hosts:
  - `*.convex.dev`
  - `*.convex.site`
  - `*.convex.cloud`
- **Network secrets:** add these under Network secrets in the environment's settings. Enter the values in the settings form, never in chat. The proxy adds them to requests, so they never enter the container.
  - `api.convex.dev`: your Convex account token, sent as `Authorization: Bearer`. Sign in at https://dashboard.convex.dev/auth to get it.
  - `api.cloudflare.com` (optional): a Cloudflare API token, sent as `Authorization: Bearer`. It lets Claude read build status and logs and manage Access apps. Create it from the **Edit Cloudflare Workers** template, with your account under Account Resources. It needs:
    - Account → Workers Scripts → Edit
    - Account → Account Settings → Read
    - User → Memberships → Read
- **Environment variable:** `CONVEX_OVERRIDE_ACCESS_TOKEN=placeholder`. The Convex CLI won't start without some value, and the proxy swaps in the real token. Don't put the real token here: variables are stored in plain text, and any command in a session can read them.
- **Setup script:** this runs in every fresh container and installs each repository's dependencies:

```bash
for d in */; do
  [ -f "$d/package.json" ] || continue
  if [ -f "$d/pnpm-lock.yaml" ]; then (cd "$d" && pnpm install --frozen-lockfile) || echo "pnpm install failed in $d"
  elif [ -f "$d/package-lock.json" ]; then (cd "$d" && npm ci) || echo "npm ci failed in $d"
  elif [ -f "$d/bun.lock" ] && command -v bun >/dev/null; then (cd "$d" && bun install --frozen-lockfile) || echo "bun install failed in $d"
  fi
done
```

Setup scripts can't read the environment's secrets or variables. Changes to variables take effect from the next session.

### 2. Cloudflare's GitHub app

Cloudflare builds from GitHub through the **Cloudflare Workers and Pages** GitHub app. Manage it at https://github.com/settings/installations, then **Configure**.

- With **Only select repositories**, add each new repository there.
- **All repositories** skips that step for future projects, but lets Cloudflare read every repository you own.

Only you can change this setting. Claude's GitHub access can't.

### 3. Cloudflare Zero Trust

Zero Trust has to be enabled on the Cloudflare account. Reuse one Access policy that admits only members of your Cloudflare account, and attach it to each project's Access app.

## Per-project setup

### 1. Start the session

Start a Claude Code cloud session on the **Convex projects** environment with the new repository.

### 2. Convex

Claude runs these in the session. The first adds the package, pinned to an exact version:

```bash
pnpm add -E convex@<version>
```

The second creates the Convex project and a cloud dev deployment:

```bash
pnpm exec convex dev --once --configure new --team <team-slug> --project <project-name> --dev-deployment cloud
```

- `convex dev` creates `convex/` and writes `CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL` and `VITE_CONVEX_SITE_URL` to `.env.local`, which is gitignored.
- Exclude `convex/_generated/**` from the formatter. Convex rewrites it on every push.
- To see which teams the token can reach, run `pnpm exec convex login status`.
- Claude works against your personal dev deployment. If you also run `npx convex dev` on your own computer for the same project, you share that deployment.

`.env.local` doesn't carry over between cloud sessions. To reconnect at the start of a new session:

```bash
pnpm exec convex dev --once --configure existing --team <team-slug> --project <project-name> --dev-deployment cloud
```

### 3. Cloudflare config in the repo

In `package.json`, pin the package manager. Without it, Cloudflare's build image uses pnpm 9.10.0, which rejects a pnpm 10 lockfile:

```json
"packageManager": "pnpm@<version>"
```

In `wrangler.jsonc`, serve the app only on the custom domain:

```jsonc
{
  "name": "<worker-name>",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [
    {
      "pattern": "<app>.<your-domain>",
      "custom_domain": true,
      "previews_enabled": true,
    },
  ],
}
```

- `workers_dev` and `preview_urls` set to `false` turn off the `workers.dev` addresses, so the Access-protected custom domain is the only way in.
- `previews_enabled` serves previews of other branches at `<preview-name>.<app>.<your-domain>`.

### 4. Cloudflare Access

Before the first deploy, create a self-hosted Access application covering `<app>.<your-domain>` and `*.<app>.<your-domain>`, using the account-members policy. That way the site is never public, not even for a moment. Claude can create it through the API if the Cloudflare token is in the environment.

### 5. Connect the repo in Cloudflare

Merge the config into the default branch first, so the first build uses the right name and domain. Then go to **Workers & Pages** → **Create application** → **GitHub**, pick the repository, and set:

- Project name: the same as `name` in `wrangler.jsonc`
- Build command: `pnpm run build`
- Deploy command: `npx wrangler deploy`
- Production branch: the repository's default branch (`master` in this repo)
- Preview builds: on

### 6. Check it

- Claude can follow the build and read its logs through the Cloudflare API.
- Open the domain. You should see the Access sign-in, then the app.

## Seeing the work

- **Changes card** (web and desktop apps): click the `+/-` counts to see the diff.
- **Files** (desktop app): a read-only view of the container's files.
- **On your own computer:** `claude --teleport`, from a clean checkout, pulls the session's pushed branch down.
- **Running app:** a cloud session's dev server can't be opened in your browser. Ask Claude for screenshots, or use a preview deploy for a clickable version.
- **No SSH server needed:** everything runs over HTTPS.

## What doesn't work, and why

- **`wrangler deploy` from the cloud container.** The proxy replaces the `Authorization` header on every request to `api.cloudflare.com`. That includes the one-time token wrangler uses for uploading files, so the upload fails with a 401. Deploy through Cloudflare's GitHub builds instead.
- **Cloudflare Tunnel (`cloudflared`).** It connects directly on port 7844, and the container only lets traffic out as HTTPS through its proxy.
- **Changing which repositories Cloudflare's GitHub app can see.** That's a setting on your GitHub account, so you have to change it on GitHub.
- **A Worker created by a failed deploy.** A failed `wrangler deploy` can leave an empty Worker with no deployments, and the dashboard's Connect option doesn't work on it. Delete it and use **Create application** instead.
- **GitHub Actions deploys.** These work, but they need a Cloudflare token stored as a GitHub secret. Cloudflare's own GitHub builds avoid storing a token in GitHub.

## Where this repository stands

- **Production:** `secrets.428.lol`, behind Access. Cloudflare builds and deploys it from `master`.
- **Convex:** the project and its cloud dev deployment exist, but the app doesn't use Convex yet.
- **Still to do:**
  - Turn on preview builds in the Worker, under **Settings** → **Build** → **Branch control**. Right now Cloudflare only builds `master`.
  - Connect the React app to Convex and write the first functions.
  - Once the app uses Convex, give production a Convex deployment. That needs a production deploy key as a Cloudflare build variable, and a deploy step that runs `npx convex deploy` around the build. The setup still has to be decided.
  - `vp test` fails at startup with `depsOptimizer is required in dev mode`. There are no tests yet.
