# Project plan (updated 2026-12-21)

## Done 2026-12-21 (Sleeper)
- Bracket screen redo, Sleeper style: this week's games on top, full tree underneath, Sleeper usernames, seed badges, BYE cards, championship box, "userA / userB" for undecided slots.
- Leagues tab rewritten in plain English.
- GitHub is linked to the cloud session, so pushes no longer depend on the laptop being on.

## ESPN: on hold (decided 2026-12-21)
Mac has only two ESPN leagues, so ESPN is not worth the setup for now. The code stays hidden until `WORKER_URL` is set.

### Possible later: self-serve ESPN on the Connect page
Only if Mac (or anyone using the site) wants it:
- Short, direct steps on the Connect page with copy-and-paste links.
- Check whether each league is public or private, say which it is, and explain in plain words what to do in each case.
- No step may need a commissioner to change settings, and nothing secret is ever pasted into chat or the repo.

If ESPN is picked up again, start from `docs/runbooks/deploy.md`. ESPN data shapes are still unproven against a real account (league discovery, matchups, bracket). Play-by-play and the feed are Sleeper only.

## Later enhancement (noted 2026-12-21)
- Live projections: account for time left in each game, so team projections move during games as Sleeper's do. Today each live player counts as the higher of his points so far or his pre-game projection. Scores are not affected.

## Not yet checked
- On a real iPhone (Safari and the home screen icon).
- The Tuesday roll-over to the next week.
- (Done 2026-12-21: best ball score matched the Sleeper app, 192.48 to 84.88.)

## Known limits
- The bracket assumes one week per playoff round. A league with two-week rounds would show wrong week numbers and scores.
- Sleeper publishes no seeds. They are worked out from standings and hidden when they do not match the bracket.
- Some 6-team leagues do not say who plays the top seeds until round one ends; the tree shows BYE cards without connector lines until then.
- Consolation games Sleeper leaves unnumbered are listed under the tree, labelled "Consolation".
- Optional, only if asked: strip emoji from league names (the check mark in one league is part of its real name).
