// Plain-English wording for the eligibility decision. The codes are for developers and never reach the screen.
import type { Phase, ReasonCode } from './types';

export interface LeagueStatus { label: string; detail: string; tone: 'live' | 'plain' | 'dim' | 'warn'; order: number }

const playing = (phase: Phase | null) => (phase === 'PLAYOFF' ? 'Playoff game this week.' : 'Regular season game this week.');

const TEXT: Record<ReasonCode, Omit<LeagueStatus, 'detail'> & { detail?: string }> = {
  ACTIVE_MATCHUP: { label: 'Playing', tone: 'live', order: 1 },
  PLAYOFF_BYE: { label: 'Bye week', detail: 'Still alive in the playoffs.', tone: 'plain', order: 2 },
  BYE_WEEK: { label: 'No game', detail: 'No game this week.', tone: 'plain', order: 3 },
  UNCLASSIFIED: { label: 'Check', detail: "We couldn't confirm the status, so it stays visible.", tone: 'warn', order: 0 },
  GUILLOTINE_ALIVE: { label: 'Alive', detail: 'Guillotine league: still in. No head-to-head matchup to show.', tone: 'plain', order: 3 },
  CHOPPED: { label: 'Out', detail: 'Cut from this guillotine league.', tone: 'dim', order: 5 },
  AWAITING_RESULTS: { label: 'Waiting', detail: "Showing last week's game until the results are posted.", tone: 'plain', order: 2 },
  AWAITING_OPPONENT: { label: 'Alive', detail: 'Waiting to find out who you play.', tone: 'plain', order: 2 },
  CONSOLATION_ONLY: { label: 'Out', detail: 'Out of the title race. Playing consolation games.', tone: 'dim', order: 4 },
  ELIMINATED: { label: 'Out', detail: 'Season over for your team.', tone: 'dim', order: 5 },
  SEASON_COMPLETE: { label: 'Finished', detail: "This league's season is over.", tone: 'dim', order: 6 },
  PRIOR_SEASON: { label: 'Last season', detail: 'From an earlier season, so it is hidden.', tone: 'dim', order: 7 },
  NOT_STARTED_YET: { label: 'Not started', detail: "This league hasn't started yet.", tone: 'dim', order: 8 },
  ABANDONED_NEVER_STARTED: { label: 'Never started', detail: 'This league never got going, so it is hidden.', tone: 'dim', order: 9 },
  NOT_IN_LEAGUE: { label: 'No team', detail: "You don't have a team in this league.", tone: 'dim', order: 10 },
};

export function leagueStatus(d: { reason: ReasonCode; phase: Phase | null }): LeagueStatus {
  const t = TEXT[d.reason];
  return { ...t, detail: t.detail ?? playing(d.phase) };
}
