# ADR-0002: "Active" is computed from data, not maintained by hand

Status: Proposed · Date: 2026-12-20

## Context
Leagues come and go. Requirements R-007 and R-008 need next season to work untouched and stale leagues to stay hidden. Real Sleeper data shows every league can carry the same status (`post_season`) regardless of whether the user's team is alive, so league status alone is not enough.

## Decision
- A pure function `classify(leagueSnapshot, nflState, now) → { visibility, reasonCode }` in the domain package decides what is shown. The clock is injectable.
- Rules run in a fixed order, first match wins (see approach section 4A). Playoff brackets decide alive vs eliminated.
- **Fail visible:** if it cannot decide, the league is shown with a "check" badge.
- Config stores accounts, not seasons. Sleeper leagues are discovered per current season. ESPN leagues sit in a registry with no season field.
- A diagnostics panel lists every known league with its reason code.
- Optional per-league pin/hide overrides, visible in diagnostics.

## Consequences
- No yearly cleanup. New seasons appear automatically.
- Needs a fixture per state and time-travel tests across a full season.
- Requires confirming platform field names (spike).
