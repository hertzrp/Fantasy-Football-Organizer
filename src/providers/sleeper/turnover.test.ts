import { beforeEach, describe, expect, it, vi } from 'vitest';

// The night the NFL week turns over: Sleeper says week 16 before it has posted the week 15 results.
const world = { gameState16: 'pre' as 'pre' | 'in', results: false };
const league = { league_id: 'L', name: 'League', season: '2026', status: 'post_season', settings: { playoff_week_start: 15 }, scoring_settings: {}, roster_positions: ['WR'] };
vi.mock('../games', () => ({ loadGames: async (week: number) => ({ PHI: { state: week === 15 ? 'post' : world.gameState16, detail: '' } }) }));
vi.mock('../cache', () => ({ cached: (_k: string, _t: number, fn: () => unknown) => fn() }));
vi.mock('../http', () => ({
  getJson: async (url: string) => {
    if (url.includes('/state/nfl')) return { week: 16, season: '2026', season_type: 'regular', display_week: 16 };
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
  beforeEach(() => { world.gameState16 = 'pre'; world.results = false; });
  it('keeps last week on the home screen and in the feed until results post', async () => {
    const r = await loadSleeper('u1', true);
    expect(r.matchups[0]).toMatchObject({ week: 15, lifecycle: 'FINAL', outcome: 'LOST' });
    expect(r.feed).toMatchObject({ week: 15, matchups: [{ week: 15 }] });
  });
  it('after results post, a lost league leaves the home screen but stays in the feed', async () => {
    world.results = true;
    const r = await loadSleeper('u1', true);
    expect(r.matchups).toEqual([]);
    expect(r.decisions[0].visibility).toBe('OUT');
    expect(r.feed?.matchups).toHaveLength(1);
  });
  it('drops last week from the feed once the new week kicks off', async () => {
    world.results = true; world.gameState16 = 'in';
    expect((await loadSleeper('u1', true)).feed).toBeUndefined();
  });
});
