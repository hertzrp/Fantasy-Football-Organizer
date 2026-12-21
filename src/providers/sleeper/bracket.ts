import { buildBracket, type BracketView, type RawTeam } from '../../domain/bracket';
import type { BracketMatch, MatchupView } from '../../domain/types';
import { cached } from '../cache';
import { getJson } from '../http';
import { nflState } from './sleeper';
import type { SLeague, SMatchup, SRoster, SState, SUser } from './types';

const API = 'https://api.sleeper.app/v1';
const soft = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/** Winners bracket for one Sleeper league, with team names and the points each round's games have so far. */
export async function loadSleeperBracket(m: MatchupView): Promise<BracketView> {
  const id = m.leagueId;
  const state: SState = await nflState();
  const [league, matches, rosters, users] = await Promise.all([
    cached(`lg:${id}`, 300_000, () => getJson<SLeague>(`${API}/league/${id}`)),
    cached(`w:${id}`, 30_000, () => getJson<BracketMatch[]>(`${API}/league/${id}/winners_bracket`)),
    cached(`r:${id}`, 300_000, () => getJson<SRoster[]>(`${API}/league/${id}/rosters`)),
    cached(`u:${id}`, 300_000, () => getJson<SUser[]>(`${API}/league/${id}/users`)),
  ]);
  const startWeek = Number(league.settings?.playoff_week_start ?? 0);
  const last = matches.length ? Math.max(...matches.map(x => x.r)) : 0;
  const teams: Record<number, RawTeam> = {};
  for (const r of rosters) {
    const u = users.find(x => x.user_id === r.owner_id);
    teams[r.roster_id] = {
      name: (u?.metadata?.team_name || u?.display_name || `Team ${r.roster_id}`).trim(),
      avatar: u?.avatar ? `https://sleepercdn.com/avatars/thumbs/${u.avatar}` : null,
    };
  }
  const points: Record<number, Record<number, number>> = {};
  const weeks: number[] = [];
  for (let w = startWeek; w < startWeek + last && w <= state.week; w++) weeks.push(w);
  await Promise.all(weeks.map(async w => {
    const mu = await soft(cached(`bm:${id}:${w}`, w === state.week ? 12_000 : 600_000, () => getJson<SMatchup[]>(`${API}/league/${id}/matchups/${w}`, 10000, 1, true)));
    if (mu) points[w] = Object.fromEntries(mu.map(x => [x.roster_id, Math.round((x.points ?? 0) * 100) / 100]));
  }));
  const { rounds, status } = buildBracket({ matches, teams, points, startWeek, currentWeek: state.week, myId: m.me.rosterId });
  return { key: m.key, leagueName: m.leagueName, platform: 'sleeper', rounds, status, live: m.lifecycle === 'LIVE', updatedAt: Date.now() };
}
