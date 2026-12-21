# ADR-0004: One-click ESPN connection through a small browser extension

Status: Proposed · Date: 2026-12-20

## Context
Private ESPN leagues can only be read with the account's `espn_s2` and `SWID` cookies. Manually finding those in browser developer tools and pasting them into Cloudflare is not acceptable for non-technical users, and it recurs when they expire (R-009 free, R-007 next season, and the project goal of making things easier). Prior art shows extensions are the accepted pattern: a commercial tool requires its own extension to sync ESPN leagues, and a community extension exists to read these cookies.

## Decision
Use three tiers, best first, per league:
1. **Public league:** no credentials at all.
2. **Private league, one-click:** a small open-source browser extension (desktop Chrome/Edge) reads the two cookies with the browser's cookie permission, limited to ESPN domains, and sends them to our Worker. It re-sends them whenever ESPN changes them, so renewal is automatic while the user stays signed in to ESPN.
3. **Fallback:** the manual copy-and-paste runbook, only if the extension cannot be used.

Worker changes:
- `POST /espn/connect` accepts cookies from the extension, authenticated with a per-account connection token created at setup.
- Cookies are stored encrypted (AES-GCM, key held as a Worker secret) in Workers KV. Nobody pastes anything into the Cloudflare dashboard.
- `GET /health` reports connection age and last successful ESPN call.

## Consequences
- Setup for the ESPN account owner becomes: install extension, sign in to ESPN, click Connect.
- Renewal needs no action while the user keeps using ESPN in that browser. If ESPN ends the session, the user signs in to ESPN as usual and the extension re-syncs.
- Limits: desktop Chrome/Edge only (not mobile browsers); the extension cannot revive an expired session by itself; unpacked extensions show a developer-mode notice, and publishing to a browser store may involve a fee and review (to check).
- Security: the extension handles a login session. Keep permissions to ESPN domains only, open-source the code, encrypt at rest, never log values, and let the user disconnect (deletes stored cookies).
- Adds work: extension, connect endpoint, token flow. Estimated as its own phase after the Sleeper release.
- Free-tier fit: KV free tier allows 1,000 writes/day, far above what this needs (**VERIFY** current terms).
