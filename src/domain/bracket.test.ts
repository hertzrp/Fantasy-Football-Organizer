import { describe, expect, it } from 'vitest';
import { buildBracket, ordinal, roundName } from './bracket';
import type { BracketMatch } from './types';

// Real shape from Sleeper (Caleb Williams QB1 league, week 15): 6 teams, byes for seeds 1-2.
const W: BracketMatch[] = [
  { m: 1, r: 1, t1: 4, t2: 1, w: null, l: null },
  { m: 2, r: 1, t1: 10, t2: 6, w: null, l: null },
  { m: 3, r: 2, t1: 7, t2: null, t2_from: { w: 1 }, w: null, l: null },
  { m: 4, r: 2, t1: 3, t2: null, t2_from: { w: 2 }, w: null, l: null },
  { m: 5, r: 2, p: 5, t1: null, t1_from: { l: 1 }, t2: null, t2_from: { l: 2 }, w: null, l: null },
  { m: 6, r: 3, p: 1, t1: null, t1_from: { w: 3 }, t2: null, t2_from: { w: 4 }, w: null, l: null },
  { m: 7, r: 3, p: 3, t1: null, t1_from: { l: 3 }, t2: null, t2_from: { l: 4 }, w: null, l: null },
];
const teams = Object.fromEntries([1, 3, 4, 6, 7, 10].map(i => [i, { name: `T${i}`, avatar: null }]));
const base = { teams, points: { 15: { 4: 110.5, 1: 98 } }, startWeek: 15, currentWeek: 15 };

describe('bracket', () => {
  it('names rounds, with a wild card round when top seeds have byes', () => {
    expect(roundName(1, 3, true)).toBe('Wild card');
    expect(roundName(1, 3, false)).toBe('Quarterfinals');
    expect(roundName(2, 3, true)).toBe('Semifinals');
    expect(roundName(3, 3, true)).toBe('Finals');
    expect(ordinal(3)).toBe('3rd'); expect(ordinal(5)).toBe('5th'); expect(ordinal(11)).toBe('11th');
  });
  it('builds rounds, labels, placement games and waiting slots', () => {
    const { rounds } = buildBracket({ ...base, matches: W, myId: 4 });
    expect(rounds.map(r => r.name)).toEqual(['Wild card', 'Semifinals', 'Finals']);
    expect(rounds.map(r => r.week)).toEqual([15, 16, 17]);
    expect(rounds[1].games.map(g => g.label)).toEqual(['Semifinal', 'Semifinal', '5th place']);
    expect(rounds[2].games.map(g => g.label)).toEqual(['Championship', '3rd place']);
    expect(rounds[1].games[0].b.from).toBe('Winner of game 1');
    expect(rounds[1].games[2].a.from).toBe('Loser of game 1');
    expect(rounds[1].games[0].state).toBe('WAITING');
  });
  it('shows points only for weeks that have started, and puts my team on top', () => {
    const { rounds } = buildBracket({ ...base, matches: W, myId: 1 });
    const g = rounds[0].games[0];
    expect(g.state).toBe('ACTIVE');
    expect(g.a.id).toBe(1); expect(g.a.pts).toBe(98); expect(g.b.pts).toBe(110.5);
    const future = buildBracket({ ...base, currentWeek: 14, matches: W, myId: 1 }).rounds[0].games[0];
    expect(future.state).toBe('UPCOMING'); expect(future.a.pts).toBeNull();
  });
  it('reports where my team stands', () => {
    expect(buildBracket({ ...base, matches: W, myId: 4 }).status).toBe('Playing now: Wild card');
    expect(buildBracket({ ...base, matches: W, myId: 7 }).status).toBe('Up next: Semifinal');
    const won = W.map(m => (m.m === 1 ? { ...m, w: 4, l: 1 } : m.m === 3 ? { ...m, t2: 4 } : m));
    expect(buildBracket({ ...base, matches: won, myId: 1 }).status).toBe('Out of the title race');
    expect(buildBracket({ ...base, matches: won, myId: 4 }).status).toBe('Up next: Semifinal');
    expect(buildBracket({ ...base, matches: W, myId: 99 }).status).toBe('Not in this bracket');
  });
  it('crowns a champion', () => {
    const done = W.map(m => (m.m === 6 ? { ...m, t1: 7, t2: 3, w: 7, l: 3 } : m));
    expect(buildBracket({ ...base, matches: done, myId: 7 }).status).toBe('Champion');
    expect(buildBracket({ ...base, matches: done, myId: 3 }).status).toBe('Runner-up');
  });
});
