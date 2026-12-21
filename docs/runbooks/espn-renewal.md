# Runbook: renewing ESPN access

Applies only to ESPN. Sleeper needs no renewal. Public ESPN leagues need no cookies.

> **Note (ADR-0004, proposed):** the manual steps below become the **fallback**. The planned main path is a one-click browser extension that connects and renews automatically.

## What actually expires

| Thing | Expires? | Notes |
|---|---|---|
| ESPN league link / league ID | Normally no | Expected to stay the same when a league renews into a new season. Confirmed in spike 0b. |
| ESPN login cookies (`espn_s2`, `SWID`) | Yes | Private leagues only. Lifetime unclear (sources say anywhere from weeks to about a year). Logging out of ESPN in that browser may end them early. |
| Cloudflare / GitHub setup | No | Free tiers, nothing to renew. |

## A. A league link or ID changes (new season, new league)

You will know because the new league never shows up, or diagnostics lists "league not found for current season".

1. Anyone in the league opens it on ESPN and copies the address bar link.
2. Send the link to whoever maintains the registry.
3. Add one entry: league ID, team ID, which account, public or private. About 1 minute.
4. Reload the site. The league appears once it has a matchup this season.

## B. The ESPN login cookies expire (private leagues)

You will know because the site shows **"ESPN login needs refreshing"** and the ESPN cards are dimmed with a "last updated" time. Sleeper cards keep working.

Done by the **owner of that ESPN login** (the account the cookies came from). About 2 minutes:

1. In a browser, sign in at fantasy.espn.com and open any league.
2. Copy the two cookie values `espn_s2` and `SWID`. Either use the browser's developer tools (Application, then Cookies, then fantasy.espn.com), or a community extension that reads them for you.
3. In the Cloudflare dashboard, open the Worker, then Settings, then Variables and Secrets, and replace the two secrets for that account (`ESPN_<ACCOUNT>_S2` and `ESPN_<ACCOUNT>_SWID`).
4. Reload the site. The banner should clear within a minute. No code change or redeploy is needed.

Rules:
- Never paste the cookie values into chat, email, a file or the repo. They are the owner's ESPN login.
- Tip: do not click "Log out" of ESPN in that browser afterwards; it may invalidate the cookies.
- One cookie pair covers every league that ESPN account belongs to. Leagues owned by different accounts need one pair per account.

## C. Yearly preseason check (about 5 minutes, in August)

1. Open the diagnostics panel.
2. Confirm every account shows its ESPN login as healthy.
3. Resolve anything listed as "league not found for current season" (section A).
4. Confirm the current-season leagues that you expect are showing.

## D. Lowering the upkeep further

- Ask commissioners whether a league can be made viewable to the public. Public leagues need no cookies at all.
- Optional later: an alert when ESPN login health goes bad, so you hear about it before a game day.
