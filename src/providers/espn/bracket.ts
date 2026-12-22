// ESPN playoff bracket. Built from the same league payload the matchups already use (schedule + teams), so it needs
// no extra endpoint. UNVERIFIED against a real ESPN account: it is covered by tests on a typical payload only.
import { gameLabel, myStatus, roundName, type BracketGame, type BracketRound, type BracketSlot, type BracketView } from '../../domain/bracket';
import type { BracketMatch, MatchupView } from '../../domain/types';
import { nflState } from '../sleeper/sleeper';
import { teamName } from './normalize';
import { VIEWS, worker } from './espn';
import type { ELeague, ESide } from './types';

const WINNERS = 'WINNERS_BRACKET';

export function buildEspnBracket(lg: ELeague, myTeamId: number | null): { rounds: BracketRound[]; status: string } {
  const entries = (lg.schedule ?? []).filter(s => s.playoffTierType === WINNERS);
  if (entries.length === 0) return { rounds: [], status: '' };
  const teams = new Map((lg.teams ?? []).map(t => [t.id, t]));
  const periods = [...new Set(entries.map(e => e.matchupPeriodId))].sort((a, b) => a - b);
  const current = lg.status?.currentMatchupPeriod ?? 0;
  const last = periods.length;
  // A team that appears in a later round without having played the first one had a bye.
  const firstIds = new Set(entries.filter(e => e.matchupPeriodId === periods[0]).flatMap(e => [e.home?.teamId, e.away?.teamId]));
  const hasByes = entries.some(e => e.matchupPeriodId !== periods[0] && [e.home?.teamId, e.away?.teamId].some(id => id != null && !firstIds.has(id)))
    && periods.length >= 3;
  const slot = (s: ESide | undefined, e: { winner?: string }, which: 'HOME' | 'AWAY', started: boolean): BracketSlot => {
    if (!s || s.teamId == null || s.teamId < 0) return { id: null, name: 'To be decided', avatar: null, pts: null, mine: false, won: false, lost: false };
    const t = teams.get(s.teamId);
    const decided = e.winner === 'HOME' || e.winner === 'AWAY';
    return {
      id: s.teamId, name: t ? teamName(t) : `Team ${s.teamId}`, avatar: t?.logo ?? null,
      pts: started && s.totalPoints != null ? Math.round(s.totalPoints * 100) / 100 : null,
      mine: s.teamId === myTeamId, won: decided && e.winner === which, lost: decided && e.winner !== which,
    };
  };
  const rounds: BracketRound[] = periods.map((p, i) => {
    const r = i + 1;
    const name = roundName(r, last, hasByes);
    const started = p <= current;
    const games = entries.filter(e => e.matchupPeriodId === p).map((e, k): BracketGame => {
      let a = slot(e.home, e, 'HOME', started), b = slot(e.away, e, 'AWAY', started);
      if (b.mine) [a, b] = [b, a];
      const done = e.winner === 'HOME' || e.winner === 'AWAY';
      const known = a.id != null && b.id != null;
      const place = r === last && entries.filter(x => x.matchupPeriodId === p).length === 1 ? 1 : null;
      const order: [BracketSlot, BracketSlot] = [slot(e.home, e, 'HOME', started), slot(e.away, e, 'AWAY', started)];
      return { id: e.id ?? k + 1, round: r, label: gameLabel(place, name), place, consolation: false, state: done ? 'DONE' : !known ? 'WAITING' : started ? 'ACTIVE' : 'UPCOMING', a, b, order };
    });
    return { r, name, week: p, games };
  });
  const asMatches: BracketMatch[] = rounds.flatMap(r => r.games.map(g => ({ m: g.id, r: r.r, t1: g.a.id, t2: g.b.id, w: null, l: null })));
  return { rounds, status: myStatus(rounds, myTeamId, asMatches) };
}

export async function loadEspnBracket(m: MatchupView): Promise<BracketView> {
  const { season } = await nflState();
  const lg = await worker<ELeague>(`/espn/league/${m.leagueId}?season=${season}&views=${VIEWS}`);
  const { rounds, status } = buildEspnBracket(lg, m.me.rosterId);
  return { key: m.key, leagueName: m.leagueName, platform: 'espn', rounds, status, currentWeek: lg.status?.currentMatchupPeriod ?? 0, live: m.lifecycle === 'LIVE', updatedAt: Date.now() };
}
