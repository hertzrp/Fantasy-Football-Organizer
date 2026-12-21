# ADR-0001: Static front end on GitHub Pages with a thin edge proxy

Status: Proposed · Date: 2026-12-20

## Context
The site must be free (R-009) and combine Sleeper and ESPN (R-005). Sleeper's API is public and read-only. ESPN's fantasy API is unofficial, and private leagues need the user's `espn_s2` and `SWID` cookies. GitHub Pages is static and cannot hold secrets. A browser on another origin cannot send those cookies to ESPN.

## Decision
- Static React/TypeScript front end deployed to GitHub Pages through GitHub Actions.
- A Cloudflare Worker acts as a **thin proxy** for ESPN: it attaches secrets from the host's secret store, restricts CORS to our origin, and caches briefly. It does no heavy transformation.
- All normalization and status logic lives in shared TypeScript packages that run in the browser and are unit-tested.

## Consequences
- Fits the free tiers (Workers free: 100k requests/day, 10 ms CPU per request) at family scale.
- The 10 ms CPU limit is why the Worker stays thin. If it is ever too tight, the paid plan is the escape hatch.
- The repo must be public for free Pages, so secrets and account identifiers must never be committed.
- ESPN may block cloud IPs. The spike tests this. Fallback: a relay on a home network.

## Alternatives considered
- Pure static site: cannot read private ESPN leagues.
- Proxy on a self-hosted VM: single point of failure and ops burden.
