import { describe, expect, it } from 'vitest';
import { buildBracket, currentRound, layoutBracket, ordinal, provenSeeds, roundName } from './bracket';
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
    expect(rounds[1].games[0].b.from).toBe('T4 / T1');
    expect(rounds[1].games[2].a.from).toBe('T4 / T1');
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

describe('bracket tree', () => {
  const view = (matches: BracketMatch[], currentWeek = 15) => buildBracket({ ...base, currentWeek, matches, myId: 4 }).rounds;
  const shape = (matches: BracketMatch[]) => layoutBracket(view(matches)).columns.map(c => c.map(b => (b.game ? `g${b.game.id}` : `bye${b.bye!.id}`)));
  // Week 16: round one decided. Sleeper keeps t*_from after filling in the winner.
  const week16 = W.map(m => (m.m === 1 ? { ...m, w: 4, l: 1 } : m.m === 2 ? { ...m, w: 10, l: 6 }
    : m.m === 3 ? { ...m, t2: 4 } : m.m === 4 ? { ...m, t2: 10 } : m));

  it('puts each game between its two feeders, with bye cards for the top seeds', () => {
    expect(shape(W)).toEqual([['bye7', 'g1', 'bye3', 'g2'], ['g3', 'g4'], ['g6']]);
    const l = layoutBracket(view(W));
    expect(l.linked).toBe(true);
    expect(l.placement.map(g => g.id)).toEqual([5, 7]);
  });
  it('keeps the same tree next week, after winners are filled in', () => {
    expect(shape(week16)).toEqual([['bye7', 'g1', 'bye3', 'g2'], ['g3', 'g4'], ['g6']]);
    expect(currentRound(view(week16, 16), 16)!.name).toBe('Semifinals');
  });
  it('names who can fill an open slot', () => {
    expect(view(W)[1].games[0].order[1].from).toBe('T4 / T1');
    expect(view(W)[2].games[0].order[0].from).toBe('TBD');
  });
  it('picks the round for the week, before and after the playoffs too', () => {
    expect(currentRound(view(W), 14)!.r).toBe(1);
    expect(currentRound(view(W), 17)!.r).toBe(3);
    expect(currentRound(view(W), 18)!.r).toBe(3);
  });
  it('falls back to plain columns, losing no game, when feeder links are missing', () => {
    const bare = W.map(({ t1_from, t2_from, ...m }) => m);
    const l = layoutBracket(view(bare));
    expect(l.linked).toBe(false);
    expect(l.columns.flat().filter(b => b.game).length + l.placement.length).toBe(W.length);
  });
  it('shows seeds only when the standings agree with the bracket', () => {
    const st = [7, 3, 10, 4, 1, 6, 9].map((id, i) => ({ id, wins: 12 - i, ties: 0, points: 0 }));
    expect(provenSeeds(st, W)).toEqual({ 7: 1, 3: 2, 10: 3, 4: 4, 1: 5, 6: 6 });
    expect(provenSeeds(st, week16)).toEqual({ 7: 1, 3: 2, 10: 3, 4: 4, 1: 5, 6: 6 });
    expect(provenSeeds([...st].map(s => (s.id === 1 ? { ...s, wins: 20 } : s)), W)).toEqual({});
  });
});

describe('8-team bracket with unmarked consolation games', () => {
  const g = (m: number, r: number, extra: object) => ({ m, r, t1: null, t2: null, w: null, l: null, ...extra });
  const w = (a: number, b: number) => ({ t1_from: { w: a }, t2_from: { w: b } });
  const l = (a: number, b: number) => ({ t1_from: { l: a }, t2_from: { l: b } });
  const matches = [
    g(1, 1, { t1: 3, t2: 2 }), g(2, 1, { t1: 4, t2: 9 }), g(3, 1, { t1: 8, t2: 5 }), g(4, 1, { t1: 1, t2: 10 }),
    g(5, 2, w(1, 2)), g(6, 2, w(3, 4)), g(7, 2, l(1, 2)), g(8, 2, l(3, 4)),
    g(9, 3, { p: 1, ...w(5, 6) }), g(10, 3, { p: 3, ...l(5, 6) }), g(11, 3, { p: 5, ...w(7, 8) }), g(12, 3, { p: 7, ...l(7, 8) }),
  ];
  const { rounds } = buildBracket({ matches, teams: {}, points: {}, startWeek: 15, currentWeek: 15, myId: 3 });

  it('keeps only the title path in the tree', () => {
    const t = layoutBracket(rounds);
    expect(t.linked).toBe(true);
    expect(t.columns.map(c => c.length)).toEqual([4, 2, 1]);
    expect(t.placement.map(x => x.id).sort((a, b) => a - b)).toEqual([7, 8, 10, 11, 12]);
  });
  it('does not call a losers game a semifinal', () => {
    expect(rounds[1].games.map(x => x.label)).toEqual(['Semifinal', 'Semifinal', 'Consolation', 'Consolation']);
  });
});

describe('6-team bracket before Sleeper links the semifinals', () => {
  const g = (m: number, r: number, extra: object) => ({ m, r, t1: null, t2: null, w: null, l: null, ...extra });
  const matches = [
    g(1, 1, { t1: 10, t2: 4 }), g(2, 1, { t1: 5, t2: 1 }), g(3, 2, { t1: 9 }), g(4, 2, { t1: 6 }), g(5, 2, { p: 5 }),
    g(6, 3, { p: 1, t1_from: { w: 3 }, t2_from: { w: 4 } }), g(7, 3, { p: 3, t1_from: { l: 3 }, t2_from: { l: 4 } }),
  ];
  const t = layoutBracket(buildBracket({ matches, teams: {}, points: {}, startWeek: 15, currentWeek: 15, myId: 9 }).rounds);
  it('shows the bye teams in the first column and draws no made-up lines', () => {
    expect(t.linked).toBe(false);
    expect(t.columns.map(c => c.length)).toEqual([4, 2, 1]);
    expect(t.columns[0].map(x => x.bye?.id ?? null)).toEqual([9, null, 6, null]);
  });
});
