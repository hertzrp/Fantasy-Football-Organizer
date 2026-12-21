# Fantasy Football Organizer

One page that tracks every active fantasy football matchup across Sleeper and ESPN: green when winning, red when losing, click through for the full roster view (starters, bench, IR/reserve, taxi).

**Status:** Sleeper support is built and tested. ESPN support is built but unproven against a real account and stays off until the Cloudflare Worker address is set (see `docs/runbooks/deploy.md`). Requirements are approved only when marked so in `docs/requirements.md`.

## Documents

| File | What it is |
|---|---|
| `docs/approach.md` | Architecture, status model, real-time strategy, phases, risks, open decisions |
| `docs/requirements.md` | Numbered requirements, the source of truth |
| `docs/solution-design.md` | The developed solution: components, provider contract, polling, Worker contract, states |
| `docs/runbooks/deploy.md` | Deploying the site, the ESPN Worker and the connector extension |
| `docs/runbooks/espn-renewal.md` | Exactly what gets renewed, when, and by whom |
| `docs/research/espn-prior-art.md` | What already exists on GitHub for ESPN, and what we reuse |
| `docs/adr/` | One file per architectural decision |
| `CHANGELOG.md` | Human-readable history |

## Ground rules

- **No secrets in this repo.** ESPN login cookies, if ever needed, go in the host's secret store only.
- **No account identifiers in tracked files.** Usernames and league IDs live in a git-ignored local config.
- **Designs are approved before they are built.**
- **Every bug fix ships with a regression test.**
- **Cost target: free** (GitHub Pages plus Cloudflare Workers free tier).
