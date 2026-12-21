# Changelog

## Unreleased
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
