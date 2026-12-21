# Research: existing GitHub work for connecting to ESPN leagues

Date: 2026-12-20 · Purpose: reduce build effort and ongoing upkeep for the ESPN integration.
Confidence note: everything below comes from public README pages and search snippets. Nothing was run or code-reviewed. Items marked **unverified** need the Phase 0b spike.

## Bottom line

1. **No project removes the cookie step for private ESPN leagues.** Every one asks the owner to copy `espn_s2` and `SWID` from a logged-in browser. One states plainly that ESPN has no OAuth flow and that the app never automates a login.
2. **Nothing found is mature enough to adopt wholesale.** The full dashboards are small personal projects (a few commits, zero or few stars, several with no license stated). Adopting one means inheriting unmaintained code and an architecture that may not fit (databases, local-only hosting).
3. **The reusable value is patterns and field knowledge, not code.** Borrow designs, not files. Check a license before copying any code.
4. **Upkeep comes down to one recurring item: refreshing cookies for private leagues.** Public leagues need none.

## What exists

### Libraries (reference for endpoints and field meanings)
| Project | Language | Notes |
|---|---|---|
| `cwendt94/espn-api` | Python | MIT, about 1k stars, 846 commits. Covers football; public and private leagues. Best field-meaning reference; cannot run in a browser or Worker. |
| `mkreiser/ESPN-Fantasy-Football-API` | JavaScript | LGPL-3.0. Its README says private-league support is Node-only. Avoid depending on it (license and runtime). |
| `ffscrapr` | R | MIT. Documents the endpoint structure and views. States ESPN does **not** support looking up a user's leagues by email or user ID. |

### Dashboards that combine Sleeper and ESPN
| Project | Shape | Useful for us |
|---|---|---|
| `abaloga/fantasy-dash` | Next.js + Supabase | **Best design reference.** Provider interface with a `getLeagueSnapshot` composite call, one multi-view ESPN request per league, permissive schemas, a `needs_reauthentication` state, adaptive sync cadence (about 45 s live to about 24 h offseason). No license stated; 11 commits. |
| `mgptk/sleepyhead-scoreboard` | Cloudflare Worker + plain HTML | **Best hosting reference.** ESPN cookies as Cloudflare secrets, 20 s server cache, typed error codes (`missing_secrets`, `auth`, `forbidden`, `not_found`, `network`) and a diagnostics block. One league only; no license stated. |
| `ben2b15/Fantasy-Dashboard` | Node, run locally | Aims at 8 leagues; cookies in an `.env` file, refreshed manually. No license stated; 3 commits. |
| `thecoopeats/fantasy-scoreboard` | Next.js-style, multi-user | Sleeper + ESPN on one page, each person connects their own leagues. Could not read the full page (fetch rate limit). |
| `adityachoudhari26/league-lens` | Self-hosted | MIT; early development; runs on your own computer. Could not read the full page. |
| `adrake333/fantasy_football_scoreboard` | Go, local | Sleeper + ESPN with Server-Sent Events. Needs its own server. |
| Others (`AshwinMalkani/FantasyFootballAgent`, `fracculiahub/fantasy-dashboard`, `jensenkevinj/ff`) | Various | Not reviewed in depth. |

## Findings that change our plan

- **ESPN endpoint and views.** `lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/{season}/segments/0/leagues/{leagueId}` with views `mTeam`, `mRoster`, `mMatchup`, `mMatchupScore`, `mSettings`, `mStandings`. One request per league returns what we need. We do not need to write a client from scratch; we need a thin adapter.
- **League discovery.** `ffscrapr` says no user-league lookup exists. `fantasy-dash` says it uses an undocumented ESPN "fan" API as a best-effort suggestion. **Unverified.** If it works, it could remove the manual league-ID step. Add to spike 0b.
- **Live state for ESPN players.** `fantasy-dash` reports that it never gets an "in progress" state for ESPN from the fantasy payload and infers game state from whether stat rows exist. **One project's observation, unverified.** If true, live/final badges for ESPN players should come from the NFL game feed, not the ESPN fantasy response.
- **Cookie lifetime is disputed.** One project says about a year (and logging out ends it early); another says typically within weeks. **Unverified.** Plan for expiry either way: a visible "re-auth needed" state, a diagnostics block, and a one-minute refresh runbook.
- **Public ESPN leagues need no credentials.** League ID and season are enough. The user picks their team once, since ownership cannot be determined without a session.
- **Easier cookie capture.** A community Chrome extension ("ESPN Private League Setup", source on GitHub under `dtcarls/ESPNExtension`) reads the two values for you, so the copy step is easier. Still a manual step.

## Recommendations

1. **Do not fork or adopt a full dashboard.** Borrow the provider-interface and snapshot pattern (`fantasy-dash`) and the Worker, secrets, cache and diagnostics pattern (`sleepyhead-scoreboard`).
2. **Write a thin ESPN adapter** against the documented views, with permissive schemas and recorded fixtures, so an ESPN change is a one-file fix.
3. **Minimize upkeep:** prefer public leagues where commissioners are willing; build the re-auth state, diagnostics and runbook up front; test fan-API discovery in spike 0b.
4. **Check licenses** before copying any code. Several projects state none, which means all rights reserved by default.

## Sources
- https://github.com/abaloga/fantasy-dash
- https://github.com/mgptk/sleepyhead-scoreboard
- https://github.com/ben2b15/Fantasy-Dashboard
- https://github.com/cwendt94/espn-api
- https://github.com/cwendt94/espn-api/discussions/150
- https://github.com/mkreiser/ESPN-Fantasy-Football-API (README via npm mirrors)
- https://search.r-project.org/CRAN/refmans/ffscrapr/html/ff_userleagues.html
- Search listings for: thecoopeats/fantasy-scoreboard, adityachoudhari26/league-lens, adrake333/fantasy_football_scoreboard
