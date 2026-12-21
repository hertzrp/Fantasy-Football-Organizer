import { describe, expect, it } from 'vitest';
import { buildEspnBracket } from './bracket';
import type { ELeague } from './types';

// A typical ESPN playoff payload: 4-team winners bracket over two matchup periods, plus an unrelated consolation game.
const lg: ELeague = {
  id: 1, seasonId: 2026, scoringPeriodId: 15, status: { currentMatchupPeriod: 15 },
  teams: [1, 2, 3, 4].map(id => ({ id, name: `Team ${id}` })),
  schedule: [
    { id: 10, matchupPeriodId: 15, playoffTierType: 'WINNERS_BRACKET', winner: 'UNDECIDED', home: { teamId: 1, totalPoints: 88.2 }, away: { teamId: 4, totalPoints: 91 } },
    { id: 11, matchupPeriodId: 15, playoffTierType: 'WINNERS_BRACKET', winner: 'UNDECIDED', home: { teamId: 2, totalPoints: 70 }, away: { teamId: 3, totalPoints: 60 } },
    { id: 12, matchupPeriodId: 15, playoffTierType: 'WINNERS_CONSOLATION_LADDER', home: { teamId: 7 }, away: { teamId: 8 } },
    { id: 13, matchupPeriodId: 16, playoffTierType: 'WINNERS_BRACKET', winner: 'UNDECIDED' },
  ],
};

describe('espn bracket', () => {
  it('uses only the winners bracket, one round per matchup period', () => {
    const { rounds } = buildEspnBracket(lg, 1);
    expect(rounds.map(r => [r.name, r.week, r.games.length])).toEqual([['Semifinals', 15, 2], ['Finals', 16, 1]]);
    expect(rounds[1].games[0].label).toBe('Championship');
    expect(rounds[1].games[0].state).toBe('WAITING');
  });
  it('puts my team on top and shows live points for the current period only', () => {
    const g = buildEspnBracket(lg, 4).rounds[0].games[0];
    expect(g.a.id).toBe(4); expect(g.a.pts).toBe(91); expect(g.b.pts).toBe(88.2); expect(g.state).toBe('ACTIVE');
  });
  it('marks winners once decided and reports status', () => {
    const done: ELeague = { ...lg, schedule: lg.schedule!.map(s => (s.id === 10 ? { ...s, winner: 'AWAY' } : s)) };
    const r = buildEspnBracket(done, 1);
    expect(r.rounds[0].games[0].b.won).toBe(true);
    expect(r.status).toBe('Out of the title race');
  });
  it('returns nothing when ESPN has no bracket yet', () => {
    expect(buildEspnBracket({ ...lg, schedule: [] }, 1).rounds).toEqual([]);
  });
});
