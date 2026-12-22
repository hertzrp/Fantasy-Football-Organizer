import { describe, expect, it } from 'vitest';
import { bestLineup } from './bestball';

const P = (id: string, pos: string, pts: number) => ({ id, pos: pos.split(','), pts });
const run = (slots: string[], pool: ReturnType<typeof P>[]) => bestLineup(slots, pool, p => p.pts, p => p.pos).map(p => p?.id ?? null);

describe('best ball lineup', () => {
  it('starts the highest scorers, using flex and superflex for the overflow', () => {
    const pool = [P('qb1', 'QB', 20), P('qb2', 'QB', 18), P('rb1', 'RB', 0), P('rb2', 'RB', 12), P('wr1', 'WR', 25), P('wr2', 'WR', 9)];
    expect(run(['QB', 'RB', 'WR', 'FLEX', 'SUPER_FLEX'], pool)).toEqual(['qb1', 'rb2', 'wr1', 'wr2', 'qb2']);
  });
  it('reshuffles so a two-position player does not block someone else', () => {
    const pool = [P('both', 'DL,LB', 10), P('dl', 'DL', 8)];
    expect(run(['DL', 'LB'], pool)).toEqual(['dl', 'both']);
  });
  it('handles flex slots that overlap', () => {
    const pool = [P('wr', 'WR', 10), P('te', 'TE', 9), P('rb', 'RB', 8)];
    expect(run(['WRRB_FLEX', 'REC_FLEX', 'RB'], pool).filter(Boolean)).toHaveLength(3);
  });
  it('leaves a slot empty when nobody can fill it', () => expect(run(['K'], [P('wr', 'WR', 5)])).toEqual([null]));
});
