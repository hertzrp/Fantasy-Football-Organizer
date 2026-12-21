# Solution design (v0.5)

Status: Proposed · Date: 2026-12-20
Builds on `approach.md` and incorporates the patterns found in `research/espn-prior-art.md`.
Anything marked **VERIFY** is confirmed in the Phase 0 spikes before it is relied on.

## 1. Components

```
Browser (GitHub Pages, static)                    Cloudflare Worker (free tier)
┌──────────────────────────────────────┐         ┌───────────────────────────────┐
│ UI (overview grid, matchup detail)   │         │ GET /config      (non-secret) │
│ Scoreboard service                   │ ──────► │ GET /espn/league (cookies added│
│   ├─ per-league poll scheduler       │         │     from secrets, 10-20 s cache│
│   ├─ eligibility engine (domain)     │         │ GET /health      (diagnostics) │
│   └─ provider registry               │         └──────────────┬────────────────┘
│       ├─ SleeperProvider ─► Sleeper API (public, direct)       │
│       └─ EspnProvider    ─► Worker ───────────────────────────►ESPN fantasy API
│ NFL game-state feed (shared by both)  │
└──────────────────────────────────────┘
```

No database and no always-on server. State lives in memory in the browser; the Worker only proxies, caches and reports health.

## 2. Provider contract (pattern borrowed from `fantasy-dash`)

The UI and the eligibility engine only ever see these normalized shapes. Each platform implements the same interface.

```ts
interface FantasyProvider {
  platform: 'sleeper' | 'espn';
  discoverLeagues(account: Account, season: number): Promise<LeagueRef[]>;   // Sleeper: automatic. ESPN: registry (+ optional discovery, VERIFY)
  getLeagueSnapshot(league: LeagueRef, ctx: { season: number; week: number }): Promise<LeagueSnapshot>;
}

interface LeagueSnapshot {
  league: { id; name; platform; season; phase: LeaguePhase; scoringWeek: number };
  myMatchup?: { me: TeamSide; opponent: TeamSide };       // absent on bye / eliminated
  bracketStatus: 'ALIVE' | 'BYE' | 'ELIMINATED' | 'CONSOLATION' | 'COMPLETE' | 'UNKNOWN';
  fetchedAt: string;                                       // for stale indicators
}
interface TeamSide { name; points; projected?; slots: RosterSlot[] }  // STARTER | BENCH | IR | TAXI
```

One composite `getLeagueSnapshot` call per league, because ESPN returns the data from a single multi-view request and Sleeper needs rosters, users and matchups together anyway. Provider payloads are validated with permissive schemas; an unexpected shape becomes a typed error, never a crash.

## 3. Live state and polling

- **Live/final badges come from one NFL game-state feed shared by both platforms**, mapped to players. Reason: one prior project reports ESPN's fantasy payload never says "in progress" (**VERIFY**). Sleeper's player database carries an ESPN player ID field, which gives the cross-platform mapping (**VERIFY**). Candidate feed: ESPN's public NFL scoreboard (**VERIFY** CORS and stability).
- **Polling is per league, not global** (pattern from `fantasy-dash`):

| League state | Poll interval |
|---|---|
| A rostered player is live | 10-15 s (floor set by the Worker's 10-20 s cache) |
| Game day, nothing live yet | 60 s |
| In season, no games soon | 15 min |
| Offseason / season complete | once on load |

- Page-level scheduler; pauses when the tab is hidden; jittered to avoid synchronized bursts.

## 4. Worker contract (pattern borrowed from `sleepyhead-scoreboard`)

| Endpoint | Purpose |
|---|---|
| `GET /espn/league/:id?season=&views=` | Passthrough to ESPN with the right account's cookies attached. 10-20 s edge cache. CORS locked to our origin. |
| `GET /config` | Non-secret registry (see section 5). |
| `GET /health` | Diagnostics: per account, whether each secret is set, plausible length and format, last ESPN HTTP status, cache age. Never returns secret values. |

Typed errors returned to the client: `missing_secrets`, `auth`, `forbidden`, `not_found`, `network`. The client adds `upstream_changed` when ESPN's response fails schema validation. The Worker stays a dumb pipe (10 ms CPU limit).

Secrets are named per account: `ESPN_<ACCOUNT>_S2`, `ESPN_<ACCOUNT>_SWID`. One cookie pair covers all leagues that account belongs to.

## 5. Registry (non-secret config)

Delivered by the Worker's `/config` rather than committed, so account identifiers stay out of a public repo. Local development uses a git-ignored `config/accounts.local.json` with the same shape.

```json
{
  "sleeper": [{ "username": "<sleeper-username>" }],
  "espn": {
    "accounts": [{ "key": "ACCT1" }],
    "leagues": [
      { "leagueId": "<id>", "teamId": 0, "account": "ACCT1", "access": "private", "label": "" }
    ]
  }
}
```

No season anywhere. Sleeper leagues are discovered per current season; ESPN entries are classified each season by the eligibility engine.

**Decision needed (low urgency):** league IDs and a Sleeper username are not secret, but `/config` is readable by anyone who loads the site. If the site is shared widely, add a free access gate in front of it (**VERIFY** current Cloudflare free-plan terms).

## 6. States the user sees

| Situation | What shows |
|---|---|
| Normal | Grid of active matchups |
| ESPN login expired (`auth`) | Banner "ESPN login needs refreshing"; ESPN cards stay, dimmed, with "last updated" age; Sleeper unaffected |
| One platform down (`network`, `upstream_changed`) | Same pattern; the other platform keeps updating |
| League not found for the new season | Hidden from grid; listed in diagnostics with reason `NOT_IN_CURRENT_SEASON` |
| Cannot classify a league | Shown with a "check" badge (fail visible) |

## 7. Renewal and upkeep

See `runbooks/espn-renewal.md`. Summary:

| Item | Frequency | Who | Effort |
|---|---|---|---|
| Sleeper | never | nobody | none |
| ESPN league ID, league renews in place | never (**VERIFY** ID persists) | nobody | none |
| ESPN league ID, commissioner creates a new league | when it happens | anyone with the new link | about 1 minute |
| ESPN cookies, private leagues | when they expire or the owner logs out | the owner of that ESPN login | about 2 minutes |
| ESPN cookies, public leagues | never | nobody | none |
| Preseason check of the diagnostics page | once a year | you | about 5 minutes |

## 8. Build order for release 1 (Sleeper-first)

1. Repo skeleton, CI, deploy of a hello page.
2. Domain model, eligibility engine, fixtures (Sleeper bracket states).
3. Sleeper provider with discovery, snapshot, schemas.
4. Overview grid, approved mockup first.
5. Matchup detail view.
6. Polling, NFL game-state feed, flip animation.
7. Diagnostics panel.
8. Worker, ESPN adapter slot, re-auth state (built and tested on fixtures before any real ESPN league exists).

## 9. Still unverified (spike checklist)

Sleeper CORS from a Pages origin · Sleeper `taxi` and per-player points fields · Sleeper league status and bracket fields · ESPN reachable from Cloudflare IPs · ESPN league ID persistence across seasons · ESPN fan-API league discovery · ESPN live-state gap and NFL feed CORS · Sleeper-to-ESPN player ID mapping · cookie lifetime in practice.
