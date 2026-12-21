# Fantasy Hub: Approach & Architecture (v0.4, for review)

Changelog:
- v0.5: developed solution moved to `docs/solution-design.md`; renewal process in `docs/runbooks/espn-renewal.md`.
- v0.4: added prior-art research (`docs/research/espn-prior-art.md`) and its effect on the ESPN plan (section 10A).
- v0.3: delivery is now **Sleeper first, ESPN as a plug-in** (section 10A); adds a finding from real Sleeper data to section 4A; section 11 updated.
- v0.2: added section 4A (season-proof eligibility) and updated phases and open decisions.

Status: **Proposal, awaiting approval. No code has been written.**
Owner: Ryan · Author: Claude · Date: 2026-12-20

---

## 1. Purpose and success criteria

One page where a user with ~8 fantasy football teams, split across **Sleeper and ESPN**, sees every matchup at a glance, then drills into any one for a full Sleeper/ESPN-style roster view.

| # | Success criterion | How we will prove it |
|---|---|---|
| S1 | All active matchups visible on one screen, no scrolling on desktop | Visual acceptance against approved mockup |
| S2 | Clear win/loss state per matchup (green winning, red losing) | Status-engine unit tests + approved color spec |
| S3 | Drill-in shows starters, bench, IR/reserve, taxi per team, both sides of the matchup | Contract tests against recorded Sleeper and ESPN payloads |
| S4 | Score updates feel as fast as the Sleeper and ESPN apps | Latency harness: measured upstream-change-to-pixel time, compared side by side with the native apps |
| S5 | Works during the fantasy playoffs, including playoff/consolation/eliminated states | Fixtures for each phase |
| S6 | One platform failing never blanks the page | Failure-injection tests; stale-data banner |

S4 is the hard one. See section 5.

## 2. Facts that shape the design

These come from the provider docs and community docs I checked today. Items marked **VERIFY** are things I could not confirm from docs and will test in the Phase 0 spike.

**Sleeper**
- Public, read-only API, no auth, free for non-commercial use. Keep under ~1,000 calls/minute.
- Docs list matchups, rosters, league users, NFL state, and a ~5 MB player database. The player database should be fetched at most once a day and cached.
- The docs list **no websocket or streaming option**. We poll.
- Docs page does not list the `taxi` roster field or per-player points in matchups. In practice the API is widely known to return them. **VERIFY.**
- Browser CORS behavior from a GitHub Pages origin. **VERIFY.**

**ESPN**
- No official API. The community-documented v3 endpoints require two cookies (`espn_s2`, `SWID`) for private leagues. Public leagues need none.
- The working base is `lm-api-reads.fantasy.espn.com`. The older `fantasy.espn.com` v3 host is reported unreliable, and the base URL has changed before (about April 2024). It can change again, so the integration must be isolated and easy to repair.
- Useful views: `mMatchupScore`, `mBoxscore`, `mRoster`, `mTeam`, `mSettings`. Combining views in one call can return different results than separate calls.
- Cookie lifetime is undocumented. Treat expiry as a certainty and design a re-auth path.
- A browser on another origin cannot send those cookies to ESPN. **We need a server-side hop.**

**Hosting**
- GitHub Pages is static only. It cannot hold secrets. Free plan requires a **public** repo for Pages. Soft limits: 100 GB/month bandwidth, 10 builds/hour (not applicable when deploying via Actions).
- Cloudflare Workers free tier: 100k requests/day, 10 ms CPU per request, 50 subrequests per request. The 10 ms CPU cap is the one to watch.

**Consequence:** a pure static site cannot do this alone. Architecture is **static front end on GitHub Pages + a thin edge proxy that holds the ESPN cookies**.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (GitHub Pages, static)"]
    UI[React UI]
    SCH[Adaptive poll scheduler]
    NORM[Provider adapters + normalizer]
    STAT[Status engine]
    UI --> SCH --> NORM --> STAT --> UI
  end
  subgraph Edge["Cloudflare Worker (thin proxy)"]
    PROXY["/espn/* passthrough\n+ cookies from secrets\n+ short edge cache"]
  end
  SLP[(Sleeper API\npublic)]
  ESPN[(ESPN fantasy API\ncookie auth)]
  NORM -- direct, if CORS ok --> SLP
  NORM -- via proxy --> PROXY --> ESPN
  NORM -. fallback if Sleeper CORS blocked .-> PROXY
```

Design rules:
1. **Worker is a dumb pipe.** It attaches cookies, restricts CORS to our origin, caches ~10 s, and returns the payload. No heavy JSON transforms there, which keeps us inside the 10 ms CPU limit.
2. **All normalization lives in shared TypeScript packages** run in the browser. That keeps it unit-testable and keeps the Worker trivial.
3. **Provider adapters are the only code that knows Sleeper or ESPN shapes.** UI and status engine only see the normalized domain model. When ESPN changes something, exactly one package changes.
4. **Secrets never touch the repo.** Cookies live in Worker secrets. Repo is public, so the rule is enforced by secret scanning in CI.

Alternative considered: run the proxy on his Oracle server. Rejected as the default because a single VM is an availability and ops burden, and cloud-IP blocking is a risk for ESPN too (same pattern we hit with the cologne bot). **Cloudflare IPs might also be blocked by ESPN. That is a spike test item, with a home-network relay (Pi) as the fallback.**

## 4. Domain model and status engine

Normalized types (names indicative):

- `Account` (platform, credentials ref) → `League` → `Team` → `Matchup` (home, away, week) → `RosterSlot` (slot type: STARTER, BENCH, IR/RESERVE, TAXI) → `PlayerLine` (player, nfl game state, points, projected).

**Status is two dimensions, not one.** This is what handles "playoff instead of active":

| Dimension | Values |
|---|---|
| Lifecycle (derived from the NFL games of rostered players) | `SCHEDULED`, `LIVE`, `FINAL` |
| Phase (derived from league settings, playoff bracket, and week) | `REGULAR`, `PLAYOFF`, `CONSOLATION`, `BYE`, `ELIMINATED` |
| Outcome (derived from points) | `WINNING`, `LOSING`, `TIED`, `WON`, `LOST` |

The grid shows only phase ∈ {`PLAYOFF`, `REGULAR`} as active. `CONSOLATION` and `ELIMINATED` collapse into a quiet "Out" strip, with a toggle to expand. Platform labels differ (Sleeper vs ESPN naming for playoff states), so the adapters map them into this one vocabulary. The mapping lives in one table with tests per platform.

## 4A. Season-proof eligibility: showing only active teams

Goal: the page works next season with **zero code or config changes for Sleeper**, and never shows a dead, old, or abandoned league. "Active" is **computed from data every load**, never hand-maintained.

### Principle 1: nothing is season-bound in code or config
- Config stores **accounts** (Sleeper username, ESPN league registry), not seasons. The current season comes from the platform's own NFL state (Sleeper exposes an NFL state endpoint; ESPN takes the season in the URL path).
- Sleeper leagues are **discovered by querying the current season only**, so last year's leagues are never even fetched.
- ESPN has no discovery we can rely on (**VERIFY** whether the league ID persists across seasons and whether a user-leagues lookup exists). Until the spike answers that, ESPN leagues live in a small registry (`leagueId`, `teamId`, `label`) with **no season field**. A league that no longer exists for the current season is classified, not crashed on.
- Every cache key includes the season; a season change invalidates everything automatically. The ~5 MB Sleeper player database refreshes daily.

### Principle 2: a pure, tested eligibility function
`classify(leagueSnapshot, nflState, now) → { visibility, reasonCode }`, with an injectable clock so we can time-travel in tests. Lives in `packages/domain`, no I/O.

Evaluated in order, first match wins (platform field names to be confirmed in the spike):

| # | Check | Result | reasonCode |
|---|---|---|---|
| 1 | League not found for the current season (404/empty) | HIDDEN | `NOT_IN_CURRENT_SEASON` |
| 2 | League season ≠ current NFL season | HIDDEN | `PRIOR_SEASON` |
| 3 | League never started (stuck in pre-draft or drafting after the NFL regular season began) | HIDDEN | `ABANDONED_NEVER_STARTED` |
| 4 | League status is complete / championship week is over | HIDDEN (moves to archive) | `SEASON_COMPLETE` |
| 5 | My team is eliminated (not in the winners bracket) | OUT strip, collapsed | `ELIMINATED` |
| 6 | My team is in a consolation bracket only | OUT strip, collapsed | `CONSOLATION_ONLY` |
| 7 | My team is alive but has no matchup this week (playoff bye) | SHOWN, dimmed with "Bye" | `PLAYOFF_BYE` |
| 8 | My team has a matchup this week | **SHOWN (active)** | `ACTIVE_MATCHUP` |
| 9 | Anything else, or data is missing or unreadable | **SHOWN with a "check" badge** | `UNCLASSIFIED` |

### Finding from real Sleeper data (2026-12-20)
A Sleeper account with 14 current-season leagues showed the **same league status (`post_season`) on every one**, including leagues where the user's team is already out. So **league status alone cannot separate active from eliminated.** The engine must read each league's playoff bracket (Sleeper documents winners and losers bracket endpoints) to decide whether the team is still alive. Rows 5 and 6 of the table above depend on this.

### Principle 3: fail visible, not fail hidden
Hiding a live team is worse than showing a dead one. Rule 9 means when the engine cannot decide, the team stays on screen with a warning and appears in diagnostics. Nothing silently disappears.

### Principle 4: explainable
A hidden `/status` panel lists **every league the app knows about**, its visibility, and the reason code ("Why is this hidden?"). Stale leagues are not on the page, but you can always see why. It also lists any league needing attention.

### Principle 5: time rules, not manual cleanup
- A finished matchup stays on the grid through the end of its scoring week, then it rolls into the Out strip (retention window is a config value, default to be agreed).
- Offseason: the grid shows a calm "Season complete" state. When next season's leagues appear (Sleeper pre-draft/drafting/in-season, ESPN registry entries that resolve for the new season), the page wakes up by itself.
- Optional per-league **manual override** (pin / hide) in config for edge cases the rules cannot know about. Overrides are visible in diagnostics so they do not rot unnoticed.

### Test matrix (fixtures, per platform)
Drafting · mid-season active · playoff alive · playoff bye · eliminated · consolation · season complete · league deleted (404) · last season's league · never-drafted zombie league · malformed payload · week-rollover boundary. Plus time-travel tests across a full season (preseason to offseason to next preseason). Any bug you find adds a fixture so it cannot return.

### Spike items this adds (Phase 0)
- Confirm the Sleeper league status and NFL-state fields and the playoff bracket endpoints (winners/losers).
- Confirm ESPN's league-status and playoff-tier fields (to tell winners bracket from consolation).
- Confirm ESPN league ID persistence across seasons and any user-leagues lookup.
- Capture zombie and ended leagues from your brother's real account as fixtures, if he has any.

## 5. Real-time strategy ("as fast as Sleeper and ESPN")

Be honest about the ceiling: **we can only be as fast as what the upstream APIs publish and how often we ask.** The native apps may use private push channels we cannot (and should not) rely on. So we make the target measurable instead of assumed.

- **Adaptive polling** by game-state: no games within 3 h → 5 min; pregame window → 60 s; any rostered player live → 10-15 s; all final → one last fetch then stop. Pause when the tab is hidden.
- **Edge cache (~10 s) + coalescing** in the Worker so extra viewers do not multiply upstream calls.
- **One page-level poll,** not one per card.
- **Budget:** one viewer at 15 s for 12 h ≈ 2,900 Worker requests/day. A single `/espn/*` call fans out to well under the 50-subrequest cap for 8 leagues. Free tier is ample for family-scale use.
- **Latency harness (Phase 0 and ongoing):** log the timestamp a score changes upstream vs when it renders. Parity is accepted when we are within an agreed gap (proposal: ≤ one poll interval behind the native app on average). Number to be agreed after we measure.
- **Perceived speed:** flip-down score animation on every change (reuse from the Pi dashboard), optimistic render from cache on load, skeleton states.
- **Optional later accelerator (not in scope until approved):** compute live points ourselves from the NFL game feed using each league's scoring settings, reconciling to the platform's official number. Faster, but custom scoring makes it a real project.

## 6. UI plan

Reuse from the Pi dashboard work (what carried over and what to avoid):
- Sleeper matchup/roster rendering with per-player points, both sides of the matchup, starters then bench.
- Fixed-size score cards that do not stretch when neighbors change.
- Digital flip-down animation on score change.
- Render at a **fixed design canvas and scale** (the phone ticker-distortion fix). Applies to the overview grid on mobile.
- Spec-first process: one requirements doc, versioned releases, designs approved before building.

Views:
1. **Overview grid (the one page).** One card per active matchup: league name + platform badge, my team vs opponent, scores, win probability bar if available, lifecycle badge, outcome color. Sorted by kickoff/live first. "Out" strip for eliminated teams.
2. **Matchup detail (click-through, same page, no reload).** Sleeper/ESPN-style: starters by slot with points, bench, IR/reserve, taxi. Finished players and playing-now players visually distinct.
3. **States:** loading, partial (one platform down), stale ("Last updated 40 s ago"), offseason, week rollover.

**Design decision needed:** green/red means winning/losing at the card level. On the Maria scoreboard, red border meant "playing now." Those collide. Proposal: **LIVE = pulsing dot + badge (not red), red/green reserved for outcome only.**

All screens get mockups for your approval before any build.

## 7. Repo structure and engineering standards

```
fantasy-hub/
├─ docs/                  requirements, architecture, ADRs, runbooks
│  ├─ adr/                one file per decision, immutable once accepted
│  └─ requirements.md     numbered requirements, source of truth
├─ apps/
│  ├─ web/                Vite + React + TypeScript (static build)
│  └─ edge/               Cloudflare Worker (thin proxy)
├─ packages/
│  ├─ domain/             types, status engine (pure, no I/O)
│  ├─ provider-sleeper/   adapter + schema validation
│  ├─ provider-espn/      adapter + schema validation
│  └─ ui-kit/             cards, badges, tokens
├─ fixtures/              recorded real payloads per phase/state (scrubbed)
└─ .github/workflows/     CI, deploy
```

Standards:
- TypeScript strict; pnpm workspaces; ESLint + Prettier.
- Runtime schema validation (zod) at every provider boundary. Bad payload → typed error + stale banner, never a crash.
- Tests: unit (domain, adapters), **contract tests against recorded fixtures**, component tests, Playwright end-to-end on fixtures, visual regression on the overview.
- CI gates: typecheck, lint, tests, secret scan, bundle-size budget. Deploy to Pages via GitHub Actions only after gates pass.
- Conventional Commits, SemVer tags, CHANGELOG, ADR for every non-trivial decision.
- Config over code: leagues and accounts in a config file; Sleeper leagues auto-discovered from a username so a new season needs no code change.
- Accessibility: color is never the only signal (icons/labels alongside green/red).
- Observability: client error reporting and a hidden `/status` panel (last fetch per provider, latency, cache age).

## 8. Change and bug process (rework done properly)

1. Every bug or enhancement becomes a numbered issue with a reproduction (fixture or screenshot).
2. Root cause first. If the cause is a design flaw, we amend the ADR/requirements doc, then refactor, rather than patching around it.
3. Every fix ships with a regression test.
4. Changes affecting a provider go through the adapter only.
5. Releases are versioned with a changelog line you can read.
6. Anything that changes visible design gets shown to you before building.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| ESPN changes or blocks the unofficial API | ESPN cards go stale | Adapter isolation, fixtures, stale banner, other platform unaffected |
| ESPN blocks Cloudflare IPs | No ESPN data | Spike tests it; fallback relay on a home network (Pi) |
| ESPN cookies expire | ESPN cards go stale | Visible "re-auth needed" state; short runbook to refresh the secret |
| Worker 10 ms CPU cap | Errors under load | Thin proxy design; paid plan (about $5/mo) is the escape hatch |
| Sleeper CORS blocks browser calls | Need proxy for Sleeper too | Same Worker serves it; spike confirms |
| Public repo and public site | Anyone with the URL can load the page | No secrets in repo; Worker only allows our origin; optional lightweight access gate |
| Parity with native apps not reachable | Disappointment | Measure first, agree the number up front |
| Cookies are effectively his ESPN login session | Security | Worker secrets only, never logged, he controls revocation (log out/rotate) |

## 10. Phases and exit criteria

| Phase | Output | Exit criteria |
|---|---|---|
| 0. Discovery spike | Throwaway scripts + recorded fixtures + latency numbers | ESPN reachable from Worker; Sleeper CORS known; `taxi` and per-player points confirmed; league-status and playoff-bracket fields confirmed on both platforms (section 4A); baseline latency measured |
| 1. Design | Mockups: overview, detail, all states, mobile | **You approve** |
| 2. Foundations | Repo, CI/CD, domain model, adapters, contract tests | Pipeline green; deploy of a hello page |
| 3. Overview page | Grid + status engine | Matches approved design on fixtures |
| 4. Matchup detail | Starters/bench/IR/taxi for both platforms | Matches approved design |
| 5. Live | Adaptive polling, animations, stale/failure states | Latency target met on a real game day |
| 6. Hardening | A11y, observability, runbook, load check | Checklist signed off |
| 7. Season rollover | Auto-discovery, offseason mode | New season needs zero code changes |

Because fantasy playoffs are happening now, Phase 0 should run against the current week so the playoff payloads get recorded as fixtures.

## 10A. Delivery order: Sleeper first, ESPN as a plug-in (decision 2026-12-20)

- The ESPN league IDs are not available yet and will be captured later. Rather than wait, **the first release is Sleeper-only**, and the ESPN adapter slot exists from day one so adding it later needs no redesign.
- Phase 0 splits: **0a Sleeper spike** (can start now; only needs the account username) and **0b ESPN spike** (starts when at least one league link exists).
- ESPN league IDs are expected to persist when a league renews into a new season (**VERIFY in 0b**). If so, each ESPN league is captured once. Cookies, not links, are what need refreshing over time, and only for private leagues.
- Account identifiers (usernames, league IDs) live in a git-ignored local config, never in this repo's tracked files.
- **Reuse patterns, not projects.** Prior-art research (`docs/research/espn-prior-art.md`) found no mature project to adopt and none that removes the cookie step for private leagues. We write a thin ESPN adapter and borrow the provider-interface and Worker-diagnostics patterns. Spike 0b also tests ESPN league discovery, and whether ESPN player live/final state must come from the NFL game feed.
- **Upkeep is one item:** refreshing cookies for private leagues. Public leagues need none. We build a visible re-auth state, a diagnostics block and a short runbook up front.

## 11. What I need from you (ESPN items deferred, see 10A)

**Accounts and setup**
- [ ] The docs repo (you are creating it). Tell me whether the **app repo should be public** (free Pages) or private (needs GitHub Pro/Team for Pages).
- [ ] A **free Cloudflare account** (or let me know if you prefer a different host for the proxy).

**From your brother**
- [ ] His **Sleeper username**.
- [ ] For each **ESPN** league: league ID (from the league URL), his team ID, and whether the league is public or private.
- [ ] His OK to use his ESPN session cookies (`espn_s2`, `SWID`) for private leagues. These are effectively his login, so they go only into Worker secrets, never into chat, files, or the repo. I will give a step-by-step for setting them directly in Cloudflare so I never see them.
- [ ] Which of his 8 teams are Sleeper vs ESPN, and any league he does not want shown.

**Decisions**
1. App repo public vs private (above).
2. Who uses this: only him, or shared widely? (Decides whether we add an access gate.)
3. Primary device: phone-first or desktop-first for the overview.
4. Color semantics: confirm LIVE is a badge/pulse, and red/green mean outcome only.
5. Name for the project.
6. Parity target: after Phase 0 we agree on the latency number together.
7. Is the optional "compute points ourselves" accelerator interesting, or out of scope?
8. Eliminated or consolation teams: fully hidden, or kept behind a small collapsed "Out (n)" strip? (Proposed: collapsed strip, never in the main grid.)
9. Playoff bye: show dimmed, or hide until the team plays again? (Proposed: show dimmed.)
10. Finished-matchup retention: how long a final stays on the grid before moving to Out. (Proposed: until the next scoring week starts.)
11. Does he have old or zombie leagues on either platform we can use as test fixtures?

## 12. Sources

- Sleeper API docs: https://docs.sleeper.com
- ESPN fantasy API community docs: https://github.com/pseudo-r/Public-ESPN-Fantasy-API/blob/main/README.md
- ESPN views and endpoints: https://packages.oit.ncsu.edu/cran/web/packages/ffscrapr/vignettes/espn_getendpoint.Rmd
- ESPN base URL change note: https://stmorse.github.io/journal/espn-fantasy-projections.html
- ESPN cookie guidance: https://github.com/cwendt94/espn-api/discussions/150
- Example of ESPN via a Cloudflare Worker with secrets: https://github.com/mgptk/sleepyhead-scoreboard
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits
- GitHub Pages limits: https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits
