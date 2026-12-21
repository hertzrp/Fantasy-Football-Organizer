# ADR-0005: Sleeper called directly from the browser; live scoring from the stat feed

Status: Accepted (verified against Mac's real account, Dec 2026)

## Decisions
- **No server for Sleeper.** All Sleeper endpoints used are CORS-open (verified from a foreign origin). Only ESPN needs the Worker.
- **Live scoring.** Sleeper's `matchups` endpoint is edge-cached ~60 s, so live players are scored from the 4 s stats feed times the league's `scoring_settings`; finished players use Sleeper's official points. Validated on 116 starters, max diff 0.1. Non-live totals match Sleeper exactly.
- **Game status** comes from ESPN's public scoreboard (state, clock, period).
- **Mac is always the left side.** Opponent on the right, everywhere.
- **No win %.** Sleeper's API has none; a homemade number could disagree with the app. Replaced by a points-share bar, "to play" counts and a labelled "proj" estimate.
- **Projected final** = finished: actual; not started: projection; live: max(actual, projection).
- **Eligibility** is a pure function (`classify`) that fails visible ("Check") when unsure; stale/prior-season/eliminated leagues are never shown as live.
- **Offline.** Last good data is cached; the page shows "Offline · showing data from X". PWA for add-to-home-screen.
- **Polling:** 12 s live, 60 s game days, 5 min otherwise, paused when the tab is hidden.

## Known limits
- Projections/stats endpoints are undocumented; the app degrades to official points and hides "proj" if they fail.
- ESPN stays behind `ESPN_ENABLED = false` until a spike with a real league link (ADR-0004).
