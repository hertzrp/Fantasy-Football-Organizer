import type { BracketMatch, Phase, ReasonCode, Visibility } from './types';

/**
 * Season-proof eligibility. Pure function: same input -> same answer, no clock reads, no network.
 * It decides what the page shows for ONE league using the NFL calendar and the league's own bracket,
 * never a hard-coded season, name or id. First matching rule wins. When nothing matches the league is
 * shown with a "Check" badge (fail visible) so a live team can never silently disappear.
 */
export interface EligibilityInput {
  leagueSeason: string;      // season the league belongs to
  nflSeason: string;         // current NFL season (from /state/nfl)
  nflWeek: number;           // current NFL week
  status: string;            // league.status: pre_draft | drafting | in_season | post_season | complete
  playoffWeekStart: number;  // league.settings.playoff_week_start (0/absent => unknown)
  myRosterId: number | null; // the user's roster in this league
  hasMatchupThisWeek: boolean;
  winners: BracketMatch[] | null;
  losers: BracketMatch[] | null;
  /** Set only for guillotine leagues, where the lowest score is cut each week and there is no bracket or opponent. */
  guillotine?: { choppedWeek: number | null; hasPlayers: boolean; choppingStarted: boolean };
}
export interface Decision { visibility: Visibility; reason: ReasonCode; phase: Phase | null; note: string }

const d = (visibility: Visibility, reason: ReasonCode, phase: Phase | null, note: string): Decision =>
  ({ visibility, reason, phase, note });

/** All matches the roster takes part in, including later rounds it has qualified for via t*_from. */
export function matchesFor(rid: number, bracket: BracketMatch[]): BracketMatch[] {
  const byId = new Map(bracket.map(m => [m.m, m]));
  const mine = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of bracket) {
      if (mine.has(m.m)) continue;
      const feeds = (t: number | null, from?: { w?: number; l?: number }) => {
        if (t === rid) return true;
        if (t == null && from) {
          if (from.w != null && byId.get(from.w)?.w === rid) return true;
          if (from.l != null && byId.get(from.l)?.l === rid) return true;
        }
        return false;
      };
      if (feeds(m.t1, m.t1_from) || feeds(m.t2, m.t2_from)) { mine.add(m.m); changed = true; }
    }
  }
  return bracket.filter(m => mine.has(m.m));
}

export function classify(i: EligibilityInput): Decision {
  if (i.leagueSeason !== i.nflSeason) return d('HIDE', 'PRIOR_SEASON', null, `League is from ${i.leagueSeason}, current season is ${i.nflSeason}.`);
  if (i.myRosterId == null) return d('HIDE', 'NOT_IN_LEAGUE', null, 'You have no team in this league.');
  if (i.status === 'pre_draft' || i.status === 'drafting') {
    return i.nflWeek >= 2
      ? d('HIDE', 'ABANDONED_NEVER_STARTED', null, 'Season is underway but this league never started.')
      : d('HIDE', 'NOT_STARTED_YET', null, 'League has not started yet.');
  }
  if (i.status === 'complete') return d('HIDE', 'SEASON_COMPLETE', null, 'League is marked complete.');

  const g = i.guillotine;
  if (g) {
    // A cut team is marked with the week it went; its roster is also emptied.
    return g.choppedWeek != null || (g.choppingStarted && !g.hasPlayers)
      ? d('OUT', 'CHOPPED', null, g.choppedWeek != null ? `Cut in week ${g.choppedWeek}.` : 'Roster was cut from the guillotine league.')
      : d('SHOW_DIM', 'GUILLOTINE_ALIVE', null, 'Still alive in a guillotine league.');
  }

  const regular = i.playoffWeekStart > 0 && i.nflWeek < i.playoffWeekStart;
  if (regular) {
    return i.hasMatchupThisWeek
      ? d('SHOW', 'ACTIVE_MATCHUP', 'REGULAR', 'Regular season matchup this week.')
      : d('SHOW_DIM', 'BYE_WEEK', 'BYE', 'No game this week.');
  }

  // Playoff time: the bracket, not league.status, tells alive from eliminated.
  if (!i.winners || i.winners.length === 0 || i.playoffWeekStart <= 0) {
    return d('CHECK', 'UNCLASSIFIED', null, 'No playoff bracket found, so the page cannot tell. Showing it anyway.');
  }
  const rid = i.myRosterId;
  const mine = matchesFor(rid, i.winners);
  const inConsolation = !!i.losers && matchesFor(rid, i.losers).some(m => m.w == null);
  if (mine.length === 0) {
    return inConsolation
      ? d('OUT', 'CONSOLATION_ONLY', null, 'Not in the title bracket; playing the consolation bracket.')
      : d('OUT', 'ELIMINATED', null, 'Did not make the playoffs.');
  }
  // A loss counts once the week has moved on, so this week's game stays up after its result posts.
  const lastRound = i.nflWeek - i.playoffWeekStart + 1;
  if (mine.some(m => m.l === rid && m.r < lastRound)) {
    return inConsolation
      ? d('OUT', 'CONSOLATION_ONLY', null, 'Lost in the title bracket; playing the consolation bracket.')
      : d('OUT', 'ELIMINATED', null, 'Lost in the title bracket.');
  }
  const maxRound = Math.max(...i.winners.map(m => m.r));
  const cur = i.nflWeek - i.playoffWeekStart + 1;
  const now = mine.find(m => m.r === cur);
  // The NFL week can turn over hours before the platform records who won. Until it does, keep last week's game up.
  if (!now && mine.some(m => m.r === cur - 1 && m.w == null && m.l == null)) {
    return d('SHOW', 'AWAITING_RESULTS', 'PLAYOFF', `Waiting for round ${cur - 1} results.`);
  }
  const finalWeek = i.playoffWeekStart + maxRound - 1;
  if (i.nflWeek > finalWeek) return d('HIDE', 'SEASON_COMPLETE', null, 'The championship week has passed.');
  if (now) {
    return !i.hasMatchupThisWeek && (now.t1 == null || now.t2 == null)
      ? d('SHOW_DIM', 'AWAITING_OPPONENT', 'BYE', `In round ${cur}; opponent not decided yet.`)
      : d('SHOW', 'ACTIVE_MATCHUP', 'PLAYOFF', `Playoff round ${cur}.`);
  }
  if (mine.every(m => m.r > cur)) return d('SHOW_DIM', 'PLAYOFF_BYE', 'BYE', `Bye in round ${cur}; still alive.`);
  return d('CHECK', 'UNCLASSIFIED', null, 'Alive in the bracket but no match found for this round. Showing it anyway.');
}
