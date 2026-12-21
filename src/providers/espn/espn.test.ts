import { describe, expect, it } from 'vitest';
import type { Game } from '../../domain/types';
import { classifyEspn } from './eligibility';
import { buildEspnMatchup, lineOf } from './normalize';
import { statusFor } from './espn';
import type { EEntry, ELeague, ESchedule } from './types';

const ent = (slot: number, id: number, pos: number, team: number, pts: number, proj?: number): EEntry => ({
  lineupSlotId: slot, playerId: id,
  playerPoolEntry: { appliedStatTotal: pts, player: { id, fullName: `P${id}`, defaultPositionId: pos, proTeamId: team,
    stats: proj == null ? [] : [{ statSourceId: 1, statSplitTypeId: 1, scoringPeriodId: 15, appliedTotal: proj }] } },
});
const live: Record<string, Game> = { DAL: { state: 'in', detail: 'Q3 4:12' }, KC: { state: 'post', detail: 'Final' }, SEA: { state: 'pre', detail: 'Sun 1:00 PM' } };
const sched = (e: Partial<ESchedule>): ESchedule => ({ matchupPeriodId: 15, home: { teamId: 1 }, away: { teamId: 2 }, ...e });
const league = (o: Partial<ELeague> = {}): ELeague => ({
  id: 99, seasonId: 2026, scoringPeriodId: 15,
  status: { currentMatchupPeriod: 15, isActive: true, finalScoringPeriod: 17 },
  settings: { name: 'ESPN Test League', scheduleSettings: { matchupPeriodCount: 14, playoffTeamCount: 6 } },
  teams: [{ id: 1, name: 'Me', playoffSeed: 1 }, { id: 2, name: 'Them', playoffSeed: 4 }, { id: 3, name: 'Third', playoffSeed: 9 }],
  schedule: [sched({ playoffTierType: 'WINNERS_BRACKET' })], ...o,
});

describe('espn eligibility', () => {
  it('shows a winners-bracket game as an active playoff matchup', () => {
    const r = classifyEspn(league(), 1, '2026');
    expect(r.decision).toMatchObject({ visibility: 'SHOW', reason: 'ACTIVE_MATCHUP', phase: 'PLAYOFF' });
    expect(r.entry).not.toBeNull();
  });
  it('puts a consolation game in Out', () => {
    expect(classifyEspn(league({ schedule: [sched({ playoffTierType: 'LOSERS_CONSOLATION_LADDER' })] }), 1, '2026').decision.reason).toBe('CONSOLATION_ONLY');
  });
  it('hides a league from last season and one the user is not in', () => {
    expect(classifyEspn(league({ seasonId: 2025 }), 1, '2026').decision.reason).toBe('PRIOR_SEASON');
    expect(classifyEspn(league(), 42, '2026').decision.reason).toBe('NOT_IN_LEAGUE');
  });
  it('hides a finished season', () => {
    expect(classifyEspn(league({ scoringPeriodId: 18 }), 1, '2026').decision.reason).toBe('SEASON_COMPLETE');
  });
  it('treats a seeded team with no game as a playoff bye', () => {
    expect(classifyEspn(league({ schedule: [] }), 1, '2026').decision.reason).toBe('PLAYOFF_BYE');
  });
  it('marks an unseeded team with no game as eliminated', () => {
    expect(classifyEspn(league({ schedule: [] }), 3, '2026').decision.reason).toBe('ELIMINATED');
  });
  it('marks a team that lost earlier in the title bracket as eliminated', () => {
    const l = league({ schedule: [sched({ matchupPeriodId: 14, playoffTierType: 'WINNERS_BRACKET', winner: 'AWAY' })], status: { currentMatchupPeriod: 15, finalScoringPeriod: 17 } });
    expect(classifyEspn(l, 1, '2026').decision.reason).toBe('ELIMINATED');
  });
  it('a regular-season week with no game is a bye week, not out', () => {
    const l = league({ schedule: [], status: { currentMatchupPeriod: 5, finalScoringPeriod: 17 } });
    expect(classifyEspn(l, 1, '2026').decision.reason).toBe('BYE_WEEK');
  });
  it('fails visible when the period is unreadable', () => {
    expect(classifyEspn(league({ status: {} }), 1, '2026').decision.visibility).toBe('CHECK');
  });
});

describe('espn normalize', () => {
  it('scores finished, live and not-started players correctly and ignores pre-game zeros', () => {
    expect(lineOf(ent(0, 1, 1, 6, 12.4, 20), 15, live)).toMatchObject({ pos: 'QB', team: 'DAL', pts: 12.4, proj: 20 });
    expect(lineOf(ent(2, 2, 2, 26, 0, 11), 15, live)).toMatchObject({ team: 'SEA', pts: null, proj: 11 });
    expect(lineOf(ent(4, 3, 3, 12, 18.2), 15, live)).toMatchObject({ team: 'KC', pts: 18.2, proj: null });
  });
  it('builds a matchup with Mac on the left even when he is the away team', () => {
    const lg = league({ schedule: [sched({
      playoffTierType: 'WINNERS_BRACKET',
      home: { teamId: 2, totalPoints: 10, rosterForCurrentScoringPeriod: { entries: [ent(0, 9, 1, 12, 10)] } },
      away: { teamId: 1, totalPoints: 30, rosterForCurrentScoringPeriod: { entries: [ent(0, 8, 1, 12, 30), ent(20, 7, 3, 12, 5), ent(21, 6, 2, 12, 0)] } },
    })] });
    const m = buildEspnMatchup(lg, lg.schedule![0], 1, 'PLAYOFF', live, 1)!;
    expect(m.me.teamName).toBe('Me');
    expect(m.opp.teamName).toBe('Them');
    expect(m.me.pts).toBe(30);
    expect(m.outcome).toBe('WON');
    expect(m.me.bench).toHaveLength(1);
    expect(m.me.ir).toHaveLength(1);
    expect(m.key).toBe('espn:99');
  });
  it('returns nothing rather than guessing when a side is missing', () => {
    const lg = league();
    expect(buildEspnMatchup(lg, { matchupPeriodId: 15, home: { teamId: 1 } }, 1, 'PLAYOFF', live, 1)).toBeNull();
  });
  it('turns worker error codes into plain messages', () => {
    expect(statusFor('auth').state).toBe('needs_signin');
    expect(statusFor('not_connected').state).toBe('not_connected');
    expect(statusFor('whatever').state).toBe('error');
  });
});
