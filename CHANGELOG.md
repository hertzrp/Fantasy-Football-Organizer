# Changelog

## Unreleased
- **Fix**: refreshing the feed shows the last plays right away instead of flashing the "points so far" summary.
- The summary now appears only when ESPN play-by-play is down, with a banner saying so.
- **Fix**: the page follows the week Sleeper's app shows, so scores and the feed stay until Sleeper moves on.
- Bye weeks roll up into one "Bye week (N)" section, like "Out of the playoffs".
- **Fix**: when the NFL week turns over before results are posted, playoff leagues keep last week's final instead of showing "Check" and zeros.
- **Fix**: guillotine leagues now read as "Out" once your team is cut (or "Alive"), not "Check".
- Cards and matchups now show **active** (in a game now) separately from **to play** (not kicked off).
- **Tap a player** on a matchup to see the stats behind his points, under that league's scoring.
- **Fix**: best ball "to play" count and projection now match the players in the lineup shown.
- **Fix: best ball leagues** showed the wrong score during a week (bench players who should count did not). The app now picks the highest legal lineup, on cards, detail, projections and brackets.
- **Fix**: on a computer, some league filters on the Feed sat off screen.
- **Full test pass 2026-12-21** on the live site: all six live scores matched an independent calculation during Monday night; phone and computer layouts; sign-in, link and wrong-username flows.
- **Bracket redo (Sleeper style)**: this week's games on top, the full tree underneath with connector lines, Sleeper usernames, seed badges, BYE and Championship cards, and the possible teams for undecided slots.
- **Bracket, checked on 22 real brackets**: consolation games kept out of the title tree; bye cards shown when Sleeper has not linked the semifinals.
- **Leagues tab**: plain English statuses, no internal codes.
- **Plan**: ESPN on hold; possible self-serve ESPN setup on the Connect page noted in `docs/NEXT.md`.
- **Playoff bracket**: "View playoff bracket" button on every playoff matchup. Sleeper winners bracket with rounds, placement games, live points and your status ("Playing now: Wild card"). Checked against all 14 of Mac's leagues. ESPN mapper written with tests, not yet proven on a real account.
- **Feed**: injury-update tail removed from play text.
- **Fix**: Split view columns grew with long text and pushed the page wider than the phone. Columns are now fixed at half width and text wraps. Regression check: `scripts/overflow-check.py`.
- **Feed tab**: live feed of every points change across all leagues. Mine on the left, opponents on the right; green for gains, red for losses. Feed/Split switch, Both/Mine/Opponents and per-league filters, a score header for the selected league, and a "while you were away" catch-up. Built by comparing each poll with the last, so it adds no extra requests.
- Sleeper-first app: eligibility engine, live stat-feed scoring, mobile UI, PWA/offline, sample-data mode (?mock=1).
- ESPN: Cloudflare Worker (encrypted login store, origin lock, league auto-discovery), Chrome/Edge connector extension, ESPN matchup reader. Off until `WORKER_URL` is set.
- GitHub Pages deploy workflow (tests gate the build). ADR-0005.

## Unreleased

### Added
- Planning documents: approach (v0.3), requirements, ADR-0001 to ADR-0003.
- `.gitignore` that excludes secrets and local account config.
- Research note on existing GitHub projects for ESPN access, and approach v0.4.
- Solution design (v0.5) and ESPN renewal runbook.
- ADR-0004 (proposed): one-click ESPN connection through a browser extension, replacing manual cookie copying as the main path.
