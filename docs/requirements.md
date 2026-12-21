# Requirements

Status key: **Captured** = stated by the owner, not yet formally reviewed. **Decided** = explicitly decided.
Last updated: 2026-12-20.

| ID | Requirement | Status |
|---|---|---|
| R-001 | One page shows all of the user's active matchups at a glance (about 8 today; must scale beyond). | Captured |
| R-002 | Each matchup is clearly green when winning and red when losing. | Captured |
| R-003 | Status labels follow the league phase: a live team in the fantasy playoffs is tagged "playoff", not "active". | Captured |
| R-004 | Clicking a matchup opens an in-depth view like the Sleeper app: starters, bench, IR/reserve, taxi, per-player points. | Captured |
| R-005 | Sleeper and ESPN leagues are combined in one interface. | Captured |
| R-006 | Scores update as fast as the Sleeper and ESPN apps so users do not go back to them. The numeric target is set after measuring (approach section 5). | Captured |
| R-007 | The site keeps working in future seasons with no code changes (Sleeper) and minimal config changes (ESPN). | Captured |
| R-008 | Stale, prior-season, abandoned, completed, or eliminated leagues are never shown in the main view. | Captured |
| R-009 | Runs for free. | Captured |
| R-010 | Enterprise-grade engineering: clear structure, tests, CI/CD, versioning, decision records. | Captured |
| R-011 | Bugs and enhancements are fixed by proper rework (root cause, regression test), not quick patches. | Captured |
| R-012 | Designs are shown for approval before building. | Captured |
| R-013 | First release is Sleeper-only. ESPN is added later through the adapter slot once league links are available. | Decided (2026-12-20) |
| R-014 | Hidden leagues are explainable: a status panel lists every known league and why it is shown or hidden. | Captured |
| R-015 | When the app cannot classify a league, it shows it with a warning rather than hiding it. | Captured |

## Open questions

See approach doc, section 11. Items 8 to 11 (Out strip, byes, retention, fixtures) need answers before the design phase.
