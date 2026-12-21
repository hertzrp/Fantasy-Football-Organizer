# Next up (written 2026-12-20, night before ESPN day)

## Pushed in this commit (2026-12-21 00:xx)
- Playoff bracket (Sleeper live and verified on all 14 leagues; ESPN mapper written, unproven).
- Feed overflow fix: Split columns were `1fr 1fr` and grew with long text; now `minmax(0,1fr)`, cards clamp and wrap. Regression check: `scripts/overflow-check.py` (long text at 360/390/430px, Feed and Split).
- Injury-update tail (`** Injury Update: ...`) removed from play text.

## Already on GitHub before this commit (Ryan pushed these himself)
- Desktop one-page layout, full league names in feed chips, single points figure per play.
- Play-by-play scoring bonuses (first-down, long-play, cumulative yardage).

## Improvement to make: stop depending on the laptop being on
Today files reach the repo only through the desktop bridge, so a sleeping laptop blocks pushes. Link GitHub to the cloud session (claude.ai connector for GitHub) so builds can be pushed straight to `main`.

## ESPN day (Mon 2026-12-21, at Mac's house) — steps in order
Runbook: `docs/runbooks/deploy.md`.
1. Laptop on, desktop app open. Push everything above (`git add .`, commit, push), confirm the Actions run is green.
2. Worker: `npx wrangler login`, create `ESPN_KV`, make `ENC_KEY` and `CONNECT_TOKEN`, deploy, check `<address>/health`.
3. Repo variable `WORKER_URL` = worker address, re-run "Deploy site".
4. At Mac's computer: `node scripts/extension-config.mjs <worker address> <CONNECT_TOKEN>`, copy `extension/` over, load unpacked in Chrome/Edge, Mac signs in to ESPN, click Connect now, expect "Connected". Only with Mac's knowledge and OK.
5. Phone: open the site, ESPN leagues should appear; add the site to his home screen.
6. Never paste `espn_s2` / `SWID` anywhere. Secrets stay in Worker secrets only.

## Likely first-run fixes (ESPN shapes are unproven against a real account)
- `/espn/leagues` auto-discovery response shape.
- League payload shapes in `src/providers/espn/types.ts` (schedule, `playoffTierType`, `winner`).
- Bracket: `src/providers/espn/bracket.ts` assumes `WINNERS_BRACKET` entries per matchup period.
- Play-by-play and the feed are Sleeper-only for now.
