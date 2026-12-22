import { describe, expect, it } from 'vitest';
import { breakdown, statLabel, statLine } from './statBreakdown';

const scoring = { rush_yd: 0.1, rush_td: 6, rec: 1, rec_yd: 0.1, fum_lost: -2 };
const stats = { rush_att: 9, rush_yd: 42, rush_td: 1, rec: 1, rec_tgt: 2, rec_yd: 17, gp: 1 };

describe('player stat breakdown', () => {
  it('lists only what the league scores, adding up to the score', () => {
    const rows = breakdown(stats, scoring, 12.9);
    expect(rows.map(r => [r.label, r.count, r.points])).toEqual([
      ['Rushing TDs', 1, 6], ['Rushing yards', 42, 4.2], ['Receiving yards', 17, 1.7], ['Catches', 1, 1]]);
    expect(rows.reduce((n, r) => n + r.points, 0)).toBeCloseTo(12.9);
  });
  it('shows a difference from the official score instead of hiding it', () =>
    expect(breakdown(stats, scoring, 13.9).slice(-1)[0]).toMatchObject({ label: 'Sleeper adjustment', points: 1 }));
  it('writes the box score in one line', () => expect(statLine(stats)).toBe('9 carries, 42 yd, 1 TD · 1/2 catches, 17 yd, 0 TD'));
  it('names bonus and defense keys in plain words', () => {
    expect(statLabel('bonus_rec_yd_100')).toBe('100+ receiving yard bonus');
    expect(statLabel('pts_allow_7_13')).toBe('Points allowed: 7-13');
    expect(statLabel('rush_40p')).toBe('40+ yard run bonus');
  });
});
