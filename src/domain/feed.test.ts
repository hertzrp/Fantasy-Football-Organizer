import { describe, expect, it } from 'vitest';
import { addEvents, baselineEvents, describePlay, diffSnapshots, filterEvents, leagueCodes, netOf, type Snap } from './feed';

const P = (pts: number, clock = 'Q3 4:12', stats?: Record<string, number>, name = 'M. Okafor') => ({ pts, stats, name, pos: 'RB', team: 'SEA', clock });
const L = (name: string, meTotal: number, opTotal: number, me: Record<string, ReturnType<typeof P>>, op: Record<string, ReturnType<typeof P>> = {}) => ({ name, meTotal, opTotal, me, op });
const S = (at: number, leagues: Snap['leagues'], week = 15): Snap => ({ week, at, leagues });

describe('describePlay', () => {
  it('words a rushing play and a receiving touchdown', () => {
    expect(describePlay({ rush_yd: 10, rush_att: 3 }, { rush_yd: 14, rush_att: 4 })).toBe('4 yd rush');
    expect(describePlay({ rec: 2, rec_yd: 20 }, { rec: 3, rec_yd: 34, rec_td: 1 })).toBe('14 yd TD catch');
  });
  it('words turnovers and kicking', () => {
    expect(describePlay({}, { fum_lost: 1 })).toBe('Fumble lost');
    expect(describePlay({ fgm: 1 }, { fgm: 1, fgmiss: 1 })).toBe('FG missed');
  });
  it('falls back when it cannot tell', () => {
    expect(describePlay(undefined, undefined)).toBe('Points update');
    expect(describePlay({ x: 1 }, { x: 2 })).toBe('Score update');
  });
});

describe('diffSnapshots', () => {
  it('turns one player in three leagues into one event with a chip per league', () => {
    const a = S(1, { A: L('Alpha', 10, 10, { p1: P(5) }), B: L('Beta', 10, 10, { p1: P(5) }), C: L('Gamma', 10, 10, { p1: P(5) }) });
    const b = S(2, { A: L('Alpha', 10.4, 10, { p1: P(5.4) }), B: L('Beta', 10.4, 10, { p1: P(5.4) }), C: L('Gamma', 10.3, 10, { p1: P(5.3) }) });
    const ev = diffSnapshots(a, b, false);
    expect(ev).toHaveLength(1);
    expect(ev[0].chips.map(c => c.key).sort()).toEqual(['A', 'B', 'C']);
    expect(ev[0].top).toBe(0.4);
  });
  it('keeps my players and opponents separate and signs deltas', () => {
    const a = S(1, { A: L('Alpha', 10, 10, { p1: P(5) }, { q1: P(6, 'Q3', undefined, 'T. Brandt') }) });
    const b = S(2, { A: L('Alpha', 8, 12, { p1: P(3) }, { q1: P(8, 'Q3', undefined, 'T. Brandt') }) });
    const ev = diffSnapshots(a, b, false);
    expect(ev.find(e => e.side === 'me')!.top).toBe(-2);
    expect(ev.find(e => e.side === 'op')!.top).toBe(2);
  });
  it('ignores lineup changes and tiny rounding', () => {
    const a = S(1, { A: L('Alpha', 10, 10, { p1: P(5) }) });
    const b = S(2, { A: L('Alpha', 10.02, 10, { p1: P(5.02), p2: P(9) }) });
    expect(diffSnapshots(a, b, false)).toEqual([]);
  });
  it('tags a lead change on the biggest play', () => {
    const a = S(1, { A: L('Alpha', 9, 10, { p1: P(1) }) });
    const b = S(2, { A: L('Alpha', 13.7, 10, { p1: P(5.7) }) });
    expect(diffSnapshots(a, b, false)[0].tag).toBe('Takes the lead in Alpha');
    const c = S(3, { A: L('Alpha', 9, 10.5, { p1: P(1) }) });
    expect(diffSnapshots(b, c, false)[0].tag).toBe('Falls behind in Alpha');
  });
  it('drops post-game rounding noise but keeps real corrections', () => {
    const a = S(1, { A: L('Alpha', 10, 10, { p1: P(5, 'Final') }) });
    expect(diffSnapshots(a, S(2, { A: L('Alpha', 10.1, 10, { p1: P(5.1, 'Final') }) }), false)).toEqual([]);
    expect(diffSnapshots(a, S(2, { A: L('Alpha', 11, 10, { p1: P(6, 'Final') }) }), false)).toHaveLength(1);
  });
  it('marks a catch-up diff as away and never diffs across weeks', () => {
    const a = S(1, { A: L('Alpha', 10, 10, { p1: P(5) }) });
    const b = S(2, { A: L('Alpha', 12, 10, { p1: P(7) }) });
    expect(diffSnapshots(a, b, true)[0]).toMatchObject({ away: true, clock: '' });
    expect(diffSnapshots(S(1, a.leagues, 14), b, false)).toEqual([]);
  });
});

describe('helpers', () => {
  it('makes short unique league codes', () => {
    const c = leagueCodes({ 1: 'Michigan Dynasty League', 2: 'Dynasty Tuddies', 3: 'Dynasty Tuddies II', 4: 'The Keeper League', 5: 'Chicago Dynasty' });
    expect(c['1']).toBe('MD'); expect(c['4']).toBe('KEE');
    expect(new Set(Object.values(c)).size).toBe(5);
  });
  it('caps the list and filters by side and league with a net', () => {
    const mk = (id: string, side: 'me' | 'op', chips: { key: string; delta: number }[]) => ({ id, ts: 1, clock: '', side, playerId: id, name: id, pos: 'RB', team: 'X', text: '', chips, top: chips[0].delta, tag: '', away: false });
    const list = [mk('a', 'me', [{ key: 'A', delta: 2 }, { key: 'B', delta: 1 }]), mk('b', 'op', [{ key: 'B', delta: -1 }]), mk('c', 'me', [{ key: 'B', delta: 3 }])];
    expect(filterEvents(list, 'me', null)).toHaveLength(2);
    const f = filterEvents(list, 'both', 'B');
    expect(f).toHaveLength(3);
    expect(f[0].top).toBe(1);
    expect(netOf(f)).toBe(3);
    expect(addEvents(list, list, 4)).toHaveLength(4);
  });
});

describe('baselineEvents', () => {
  it('lists scoring starters once, merges leagues, skips zeros', () => {
    const snap = S(5, { A: L('Alpha', 0, 0, { p1: P(7.5), p2: P(0) }, { q1: P(3, 'Final') }), B: L('Beta', 0, 0, { p1: P(7.5) }) });
    const ev = baselineEvents(snap);
    expect(ev).toHaveLength(2);
    expect(ev[0]).toMatchObject({ side: 'me', top: 7.5, base: true, text: 'Points so far' });
    expect(ev[0].chips).toHaveLength(2);
  });
});
