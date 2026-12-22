import { describe, expect, it } from 'vitest';
import { buildSide, calcPoints, line, lifecycleOf, outcomeOf, projFinal, sumStarters, type Ctx } from './normalize';
import type { Side, SlotLine } from '../../domain/types';
import type { SLeague, SMatchup, SRoster } from './types';

const scoring = { pass_yd: 0.04, pass_td: 4, pass_int: -2, rec: 1, rec_yd: 0.1, rush_yd: 0.1, rush_td: 6 };
const ctxBase: Ctx = {
  players: { '1': ['J. Goff', 'QB', 'DET'], '2': ['A. Brown', 'WR', 'PHI'], DET: ['DET D/ST', 'DEF', 'DET'] },
  games: { DET: { state: 'in', detail: 'Q1 3:27' }, PHI: { state: 'post', detail: 'Final' } },
  proj: { '1': 20 }, now: 0, stats: {}, scoring,
};
const entry = (pp: Record<string, number>): SMatchup => ({ roster_id: 1, matchup_id: 1, points: 0, starters: [], players: [], players_points: pp });

describe('live scoring from stat lines', () => {
  it('totals points using the league scoring settings', () =>
    expect(calcPoints({ pass_yd: 35, pass_td: 1, pass_int: 1 }, scoring)).toBe(3.4));
  it('ignores stats the league does not score', () => expect(calcPoints({ gp: 1, adp_dd_ppr: 20, rec: 5 }, scoring)).toBe(5));
  it('uses the live stat line while the game is on (beats the cached matchup number)', () => {
    const c = { ...ctxBase, stats: { '1': { pass_yd: 100, pass_td: 1 } } };
    expect(line('1', entry({ '1': 0.5 }), c).pts).toBe(8);
  });
  it('keeps the official number for a finished game', () => {
    const c = { ...ctxBase, stats: { '2': { rec: 99 } } };
    expect(line('2', entry({ '2': 14.2 }), c).pts).toBe(14.2);
  });
  it('knows a defense by its team code', () => expect(line('DET', entry({}), ctxBase)).toMatchObject({ pos: 'DEF', team: 'DET', name: 'DET D/ST' }));
});

const sl = (st: 'pre' | 'in' | 'post' | 'none', pts: number | null, proj: number | null): SlotLine => ({ slot: 'WR', player: { id: 'x', name: 'x', pos: 'WR', team: 'X', game: { state: st, detail: '' }, pts, proj } });
describe('projected final', () => {
  it('finished = actual, upcoming = projection, live = the higher of actual and projection', () =>
    expect(projFinal([sl('post', 10, 8), sl('pre', null, 12), sl('in', 3, 9), sl('in', 15, 9)], true)).toBe(10 + 12 + 9 + 15));
  it('is null when projections are unavailable', () => expect(projFinal([sl('pre', null, 12)], false)).toBeNull());
});
describe('team total', () => {
  it('sums starters, falling back to Sleeper total when no player lines exist', () => {
    expect(sumStarters([sl('post', 10, 0), sl('in', 2.5, 0)], 99)).toBe(12.5);
    expect(sumStarters([{ slot: 'WR', player: null }], 99)).toBe(99);
  });
});
const side = (...st: ('pre' | 'in' | 'post' | 'none')[]): Side => ({ starters: st.map(s => sl(s, 0, 0)) } as unknown as Side);
describe('lifecycle and outcome', () => {
  it('LIVE when any starter is in a live game', () => expect(lifecycleOf(side('post', 'in'), side('pre'))).toBe('LIVE'));
  it('IN_PROGRESS between games, SCHEDULED before any, FINAL after all', () => {
    expect(lifecycleOf(side('post', 'pre'), side('post'))).toBe('IN_PROGRESS');
    expect(lifecycleOf(side('pre'), side('pre'))).toBe('SCHEDULED');
    expect(lifecycleOf(side('post', 'none'), side('post'))).toBe('FINAL');
  });
  it('outcome wording', () => {
    expect(outcomeOf('LIVE', 5, 3)).toBe('WINNING'); expect(outcomeOf('LIVE', 3, 5)).toBe('LOSING');
    expect(outcomeOf('FINAL', 5, 3)).toBe('WON'); expect(outcomeOf('FINAL', 3, 5)).toBe('LOST');
    expect(outcomeOf('SCHEDULED', 0, 0)).toBe('EVEN'); expect(outcomeOf('LIVE', 4, 4)).toBe('TIED');
  });
});

describe('best ball', () => {
  const league = { league_id: 'b', name: 'b', season: '2026', status: 'post_season', settings: { best_ball: 1 }, scoring_settings: {}, roster_positions: ['WR', 'FLEX', 'BN', 'BN'] } as SLeague;
  const roster: SRoster = { roster_id: 1, owner_id: null, players: null, reserve: ['ir'], taxi: null, settings: {} };
  const players: Ctx['players'] = { a: ['A', 'WR', 'PHI'], b: ['B', 'WR', 'PHI'], c: ['C', 'RB', 'DET'], ir: ['IR', 'WR', 'PHI'] };
  const mu: SMatchup = { roster_id: 1, matchup_id: 1, points: 3, starters: ['a', 'c'], players: ['a', 'b', 'c', 'ir'], players_points: { a: 3, b: 20, c: 0, ir: 50 } };
  const side = buildSide(league, roster, [], mu, { ...ctxBase, players, games: { PHI: { state: 'post', detail: 'Final' }, DET: { state: 'pre', detail: '' } } }, true);

  it('counts the best lineup, not the one in the feed, and never injured reserve', () => {
    expect(side.pts).toBe(23);
    expect(side.starters.map(s => s.player?.id)).toEqual(['b', 'a']);
    expect(side.bench.map(p => p.id)).toEqual(['c']);
  });
  it('does not count a bench player as "to play", but stays open while he could still take a spot', () => {
    expect(side.toPlay).toBe(0);
    expect(lifecycleOf(side, side)).toBe('IN_PROGRESS');
  });
});

describe('best ball card matches the players on screen', () => {
  const league = { league_id: 'b', name: 'b', season: '2026', status: 'post_season', settings: { best_ball: 1 }, scoring_settings: {}, roster_positions: ['WR', 'BN', 'BN'] } as SLeague;
  const roster: SRoster = { roster_id: 1, owner_id: null, players: null, reserve: null, taxi: null, settings: {} };
  const players: Ctx['players'] = { a: ['A', 'WR', 'PHI'], b: ['B', 'WR', 'DET'], c: ['C', 'WR', 'DET'] };
  const build = (pp: Record<string, number>, games: Ctx['games'], proj: Record<string, number>) =>
    buildSide(league, roster, [], { roster_id: 1, matchup_id: 1, points: 0, starters: [], players: ['a', 'b', 'c'], players_points: pp }, { ...ctxBase, players, games, proj }, true);

  it('a bench player still playing changes neither "to play" nor the projection', () => {
    const s = build({ a: 20, b: 1 }, { PHI: { state: 'post', detail: 'Final' }, DET: { state: 'in', detail: 'Q2' } }, { b: 14 });
    expect(s).toMatchObject({ pts: 20, active: 0, toPlay: 0, projFinal: 20 });
  });
  it('counts a player in a game as active and one not kicked off as to play', () => {
    const s = build({ a: 20 }, { PHI: { state: 'in', detail: 'Q2' }, DET: { state: 'pre', detail: '' } }, { b: 14 });
    expect(s).toMatchObject({ active: s.starters[0].player?.id === 'a' ? 1 : 0, toPlay: s.starters[0].player?.id === 'a' ? 0 : 1 });
  });
  it('before kickoff shows the highest projected player', () => {
    const pre = { state: 'pre' as const, detail: '' };
    const s = build({}, { PHI: pre, DET: pre }, { a: 5, b: 18, c: 9 });
    expect(s.starters[0].player?.id).toBe('b');
    expect(s.projFinal).toBe(18);
  });
});
