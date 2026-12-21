# Deploy runbook

## Site (GitHub Pages)
Settings > Pages > Source = **GitHub Actions**. Workflow: `.github/workflows/pages.yml` (tests, then build, then deploy). Every push to `main` redeploys.

## ESPN server (Cloudflare Worker), one time
1. `npx wrangler login`
2. `npx wrangler kv namespace create ESPN_KV`, paste the id into `worker/wrangler.toml`.
3. Make two secrets: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (run twice). First = `ENC_KEY`, second = `CONNECT_TOKEN`.
4. `npx wrangler secret put ENC_KEY --config worker/wrangler.toml`, then the same for `CONNECT_TOKEN`.
5. `npx wrangler deploy --config worker/wrangler.toml` prints the `workers.dev` address.
6. Check it: open `<address>/health`. Expect `{"ok":true,"secretsConfigured":true,...}`.
7. GitHub repo > Settings > Secrets and variables > Actions > **Variables** > new variable `WORKER_URL` = that address. Re-run the deploy (Actions tab > Deploy site > Run workflow). ESPN UI appears.

## Extension (on the computer of whoever owns the ESPN logins)
1. `node scripts/extension-config.mjs <worker address> <CONNECT_TOKEN>` (writes the git-ignored `extension/config.local.js`).
2. Copy the `extension` folder to that computer. Chrome: `chrome://extensions` (Edge: `edge://extensions`), Developer mode on, Load unpacked, pick the folder.
3. Sign in to ESPN in that browser. Click the extension icon > Connect now. Expect "Connected".
4. Open `<worker address>/health`: `espn.connected` should be true. Open the site on the phone: ESPN leagues appear by themselves.

## If ESPN cards say "signed you out"
Open espn.com on that computer and sign in. The extension re-sends the login within moments.

## Not yet proven against a real account
League auto-discovery (`/espn/leagues`) and the ESPN response shapes were written from public knowledge of ESPN's API. First real run may need a small fix.
