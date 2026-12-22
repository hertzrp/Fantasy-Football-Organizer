import { buildBracket, provenSeeds, type BracketView, type RawTeam } from '../../domain/bracket';
import type { BracketMatch, MatchupView } from '../../domain/types';
import { bestLineup } from '../../domain/bestball';
import { cached } from '../cache';
import { getJson } from '../http';
import { isBestBall, positionsOf } from './normalize';
import { loadPlayers, nflState } from './sleeper';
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
      name: (u?.display_name || `Team ${r.roster_id}`).trim(), // the Sleeper username, as Sleeper's own bracket shows
      avatar: u?.avatar ? `https://sleepercdn.com/avatars/thumbs/${u.avatar}` : null,
    };
  }
  const shown = m.week ?? state.week; // the week of the game on screen
  const points: Record<number, Record<number, number>> = {};
  const weeks: number[] = [];
  for (let w = startWeek; w < startWeek + last && w <= state.week; w++) weeks.push(w);
  await Promise.all(weeks.map(async w => {
    const mu = await soft(cached(`bm:${id}:${w}`, w === state.week ? 12_000 : 600_000, () => getJson<SMatchup[]>(`${API}/league/${id}/matchups/${w}`, 10000, 1, true)));
    if (!mu) return;
    // Finished weeks are already final in Sleeper's numbers; a best ball week in progress is not.
    const db = isBestBall(league) && w === state.week ? await loadPlayers() : null;
    const total = (x: SMatchup) => {
      if (!db) return x.points ?? 0;
      const roster = rosters.find(r => r.roster_id === x.roster_id);
      const out = new Set([...(roster?.reserve ?? []), ...(roster?.taxi ?? [])]);
      const pts = (id: string) => x.players_points?.[id] ?? 0;
      return bestLineup(league.roster_positions.filter(s => s !== 'BN'), (x.players ?? []).filter(id => !out.has(id)), pts,
        id => positionsOf(id, db[id]?.[1] ?? 'DEF', db)).reduce((n, id) => n + (id ? pts(id) : 0), 0);
    };
    points[w] = Object.fromEntries(mu.map(x => [x.roster_id, Math.round(total(x) * 100) / 100]));
  }));
  // My own game shows the same live numbers as the matchup screen.
  if (points[shown] && m.lifecycle !== 'SCHEDULED') {
    points[shown][m.me.rosterId] = m.me.pts;
    points[shown][m.opp.rosterId] = m.opp.pts;
  }
  const seeds = provenSeeds(rosters.map(r => ({
    id: r.roster_id, wins: r.settings.wins ?? 0, ties: r.settings.ties ?? 0,
    points: (r.settings.fpts ?? 0) + (r.settings.fpts_decimal ?? 0) / 100,
  })), matches);
  const { rounds, status } = buildBracket({ matches, teams, points, seeds, startWeek, currentWeek: shown, myId: m.me.rosterId });
  return { key: m.key, leagueName: m.leagueName, platform: 'sleeper', rounds, status, currentWeek: shown, live: m.lifecycle === 'LIVE', updatedAt: Date.now() };
}
