import { describe, expect, it } from 'vitest';
import type { PlayerDb } from '../providers/sleeper/normalize';
import { buildPlayIndex } from './playIndex';
import type { MatchupView, PlayerLine } from './types';

const db: PlayerDb = {
  bijan: ['B. Robinson', 'RB', 'ATL', 'bi'], brian: ['B. Robinson', 'RB', 'ATL', 'br'],
  love: ['J. Love', 'QB', 'GB', 'ja'], jacobs: ['J. Jacobs', 'RB', 'GB', 'jo'],
  twinA: ['T. Smith', 'WR', 'DAL', 'ty'], twinB: ['T. Smith', 'WR', 'DAL', 'ty'],
};
const pl = (id: string, name: string, pos: string, team: string): PlayerLine => ({ id, name, pos, team, game: { state: 'in', detail: '' }, pts: 0, proj: null });
const side = (ps: PlayerLine[]) => ({ rosterId: 1, teamName: 't', owner: '', avatar: null, record: '', pts: 0, projFinal: null, active: 0, toPlay: 0, starters: ps.map(p => ({ slot: p.pos, player: p })), bench: [], ir: [], taxi: [] });
const m = (key: string, me: PlayerLine[], opp: PlayerLine[]): MatchupView => ({ key, platform: 'sleeper', leagueId: key, leagueName: key, phase: 'PLAYOFF', lifecycle: 'LIVE', outcome: 'TIED', margin: 0, me: side(me), opp: side(opp), updatedAt: 0, scoring: { rec: 1 } } as unknown as MatchupView);

describe('buildPlayIndex', () => {
  it('matches unique names on one initial, and also on two letters', () => {
    const r = buildPlayIndex([m('L1', [pl('love', 'J. Love', 'QB', 'GB')], [])], db);
    expect(r.index.get('GB|j|love')).toHaveLength(1);
    expect(r.index.get('GB|ja|love')).toHaveLength(1);
    expect(r.ambiguous.size).toBe(0);
  });
  it('separates the two ATL Robinsons by ESPN two-letter prefixes', () => {
    const r = buildPlayIndex([m('L1', [pl('bijan', 'B. Robinson', 'RB', 'ATL')], [pl('brian', 'B. Robinson', 'RB', 'ATL')])], db);
    expect(r.index.get('ATL|bi|robinson')?.[0].playerId).toBe('bijan');
    expect(r.index.get('ATL|br|robinson')?.[0].playerId).toBe('brian');
    expect(r.index.has('ATL|b|robinson')).toBe(false);          // a bare "B.Robinson" is never guessed
    expect(r.ambiguous.size).toBe(0);
  });
  it('leaves out players that cannot be told apart at all', () => {
    const r = buildPlayIndex([m('L1', [pl('twinA', 'T. Smith', 'WR', 'DAL')], [])], db);
    expect([...r.ambiguous]).toEqual(['twinA']);
    expect(r.index.size).toBe(0);
  });
  it('keeps one player in many leagues and both sides', () => {
    const r = buildPlayIndex([m('L1', [pl('love', 'J. Love', 'QB', 'GB')], []), m('L2', [], [pl('love', 'J. Love', 'QB', 'GB')])], db);
    expect(r.index.get('GB|j|love')!.map(t => `${t.leagueKey}:${t.side}`)).toEqual(['L1:me', 'L2:op']);
    expect([...r.teams]).toEqual(['GB']);
  });
  it('ignores defences and non-Sleeper leagues', () => {
    const espn = { ...m('E1', [pl('love', 'J. Love', 'QB', 'GB')], []), platform: 'espn' } as MatchupView;
    expect(buildPlayIndex([espn, m('L1', [pl('GB', 'GB D/ST', 'DEF', 'GB')], [])], db).index.size).toBe(0);
  });
});
