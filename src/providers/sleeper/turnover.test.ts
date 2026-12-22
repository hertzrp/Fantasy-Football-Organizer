import { beforeEach, describe, expect, it, vi } from 'vitest';

// Monday night is over: Sleeper's `week` says 16, its app (`display_week`) still shows 15 until Wednesday.
const world = { display: 15, results: false };
const league = { league_id: 'L', name: 'League', season: '2026', status: 'post_season', settings: { playoff_week_start: 15 }, scoring_settings: {}, roster_positions: ['WR'] };
vi.mock('../games', () => ({ loadGames: async (week: number) => ({ PHI: { state: week === 15 ? 'post' : 'pre', detail: '' } }) }));
vi.mock('../cache', () => ({ cached: (_k: string, _t: number, fn: () => unknown) => fn() }));
vi.mock('../http', () => ({
  getJson: async (url: string) => {
    if (url.includes('/state/nfl')) return { week: 16, season: '2026', season_type: 'regular', display_week: world.display };
    if (url.includes('/players/nfl')) return { p1: { first_name: 'A', last_name: 'One', position: 'WR', team: 'PHI' }, p2: { first_name: 'B', last_name: 'Two', position: 'WR', team: 'PHI' } };
    if (url.includes('/leagues/nfl/')) return [league];
    if (url.includes('/rosters')) return [1, 2].map(n => ({ roster_id: n, owner_id: `u${n}`, players: [`p${n}`], reserve: null, taxi: null, settings: {} }));
    if (url.includes('/users')) return [{ user_id: 'u1', display_name: 'me', avatar: null }, { user_id: 'u2', display_name: 'them', avatar: null }];
    if (url.endsWith('/matchups/15')) return [1, 2].map(n => ({ roster_id: n, matchup_id: 1, points: 10 * n, starters: [`p${n}`], players: [`p${n}`], players_points: { [`p${n}`]: 10 * n } }));
    if (url.includes('/matchups/16')) return [];
    if (url.includes('winners_bracket')) return [
      { m: 1, r: 1, t1: 1, t2: 2, w: world.results ? 2 : null, l: world.results ? 1 : null },
      { m: 2, r: 2, t1: world.results ? 2 : null, t2: null, w: null, l: null, t1_from: { w: 1 } }];
    return [];
  },
}));
const { loadSleeper } = await import('./sleeper');

describe('week turnover', () => {
  beforeEach(() => { world.display = 15; world.results = false; });
  it('stays on the week Sleeper shows, before and after the results post', async () => {
    for (const results of [false, true]) {
      world.results = results;
      const r = await loadSleeper('u1', true);
      expect(r.week).toBe(15);
      expect(r.matchups[0]).toMatchObject({ lifecycle: 'FINAL', outcome: 'LOST' });
    }
  });
  it('moves on when Sleeper does: a lost league goes to Out', async () => {
    world.display = 16; world.results = true;
    const r = await loadSleeper('u1', true);
    expect(r.week).toBe(16);
    expect(r.matchups).toEqual([]);
    expect(r.decisions[0].visibility).toBe('OUT');
  });
  it('if Sleeper moves on before posting results, keeps last week rather than "Check"', async () => {
    world.display = 16;
    expect((await loadSleeper('u1', true)).matchups[0]).toMatchObject({ week: 15, lifecycle: 'FINAL' });
  });
});
