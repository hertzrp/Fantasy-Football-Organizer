import type { Decision } from '../../domain/eligibility';
import type { ELeague, ESchedule } from './types';

/** Same contract as the Sleeper engine: decide what to show for ONE ESPN league. Pure; fails visible ("Check") when unsure. */
const d = (visibility: Decision['visibility'], reason: Decision['reason'], phase: Decision['phase'], note: string): Decision => ({ visibility, reason, phase, note });

export function mySide(e: ESchedule, teamId: number): 'home' | 'away' | null {
  return e.home?.teamId === teamId ? 'home' : e.away?.teamId === teamId ? 'away' : null;
}

export function classifyEspn(league: ELeague, teamId: number | null, nflSeason: string): { decision: Decision; entry: ESchedule | null } {
  const none = (dec: Decision) => ({ decision: dec, entry: null });
  if (String(league.seasonId) !== nflSeason) return none(d('HIDE', 'PRIOR_SEASON', null, `League is from ${league.seasonId}, current season is ${nflSeason}.`));
  const me = teamId == null ? undefined : league.teams?.find(t => t.id === teamId);
  if (teamId == null || !me) return none(d('HIDE', 'NOT_IN_LEAGUE', null, 'You have no team in this league.'));
  const st = league.status ?? {};
  if (st.finalScoringPeriod && league.scoringPeriodId > st.finalScoringPeriod) return none(d('HIDE', 'SEASON_COMPLETE', null, 'The season is over.'));

  const period = st.currentMatchupPeriod ?? 0;
  const regularCount = league.settings?.scheduleSettings?.matchupPeriodCount ?? 0;
  const playoffCount = league.settings?.scheduleSettings?.playoffTeamCount ?? 0;
  if (period <= 0) return none(d('CHECK', 'UNCLASSIFIED', null, 'Could not read the current matchup period. Showing it anyway.'));
  const sched = league.schedule ?? [];
  const entry = sched.find(e => e.matchupPeriodId === period && mySide(e, teamId)) ?? null;
  const playoffsStarted = regularCount > 0 && period > regularCount;

  if (entry) {
    const tier = entry.playoffTierType ?? 'NONE';
    if (tier === 'WINNERS_BRACKET') return { decision: d('SHOW', 'ACTIVE_MATCHUP', 'PLAYOFF', 'Playoff matchup this week.'), entry };
    if (tier === 'LOSERS_CONSOLATION_LADDER') return none(d('OUT', 'CONSOLATION_ONLY', null, 'Playing the consolation bracket.'));
    return { decision: d('SHOW', 'ACTIVE_MATCHUP', playoffsStarted ? 'PLAYOFF' : 'REGULAR', 'Matchup this week.'), entry };
  }
  // No game this period.
  if (!playoffsStarted) return none(d('SHOW_DIM', 'BYE_WEEK', 'BYE', 'No game this week.'));
  const lost = sched.some(e => e.playoffTierType === 'WINNERS_BRACKET' && e.matchupPeriodId < period && (() => {
    const s = mySide(e, teamId); return s && e.winner && e.winner !== 'UNDECIDED' && e.winner.toLowerCase() !== s;
  })());
  if (lost) return none(d('OUT', 'ELIMINATED', null, 'Lost in the title bracket.'));
  const seed = me.playoffSeed ?? 0;
  if (seed > 0 && playoffCount > 0 && seed <= playoffCount) return none(d('SHOW_DIM', 'PLAYOFF_BYE', 'BYE', 'Playoff bye; still alive.'));
  if (seed > playoffCount && playoffCount > 0) return none(d('OUT', 'ELIMINATED', null, 'Did not make the playoffs.'));
  return none(d('CHECK', 'UNCLASSIFIED', null, 'Could not tell if you are still alive. Showing it anyway.'));
}
