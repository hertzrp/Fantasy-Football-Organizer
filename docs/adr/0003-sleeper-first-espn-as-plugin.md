# ADR-0003: Deliver Sleeper first, ESPN as a plug-in adapter

Status: Decided · Date: 2026-12-20

## Context
ESPN league IDs are not available yet, and private ESPN leagues need login cookies from a league member. Sleeper needs only a username and covers the larger share of the user's leagues.

## Decision
- Release 1 is Sleeper-only.
- A provider-adapter interface is built from the start. Sleeper is the first implementation; ESPN is added when league links exist, with no change to the UI or domain model.
- Phase 0 is split: 0a Sleeper spike now, 0b ESPN spike when a link is available.

## Consequences
- Value ships sooner and ESPN risk (unofficial API, cookies, IP blocking) no longer blocks it.
- The adapter boundary must be real: the UI and status engine never see platform-specific shapes.
- ESPN league IDs are expected to persist across seasons (to verify); cookies are the recurring maintenance item for private leagues.
