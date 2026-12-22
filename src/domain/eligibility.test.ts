import { describe, expect, it } from 'vitest';
import { classify, matchesFor, type EligibilityInput } from './eligibility';
import type { BracketMatch } from './types';

// 6-team Sleeper-style bracket: seeds 1 and 2 have a round-1 bye (they enter in round 2).
const W: BracketMatch[] = [
  { m: 1, r: 1, w: null, l: null, t1: 4, t2: 5 },
  { m: 2, r: 1, w: null, l: null, t1: 3, t2: 6 },
  { m: 3, r: 2, w: null, l: null, t1: 1, t2: null, t2_from: { w: 1 } },
  { m: 4, r: 2, w: null, l: null, t1: 2, t2: null, t2_from: { w: 2 } },
  { m: 5, r: 3, w: null, l: null, t1: null, t2: null, t1_from: { w: 3 }, t2_from: { w: 4 } },
];
const base: EligibilityInput = {
  leagueSeason: '2026', nflSeason: '2026', nflWeek: 15, status: 'post_season', playoffWeekStart: 15,
  myRosterId: 4, hasMatchupThisWeek: true, winners: W, losers: [], 
};
const run = (o: Partial<EligibilityInput>) => classify({ ...base, ...o });
const settle = (over: Record<number, Partial<BracketMatch>>) => W.map(m => ({ ...m, ...(over[m.m] ?? {}) }));

describe('eligibility: season-proofing', () => {
  it('hides a league from a prior season', () => expect(run({ leagueSeason: '2025' })).toMatchObject({ visibility: 'HIDE', reason: 'PRIOR_SEASON' }));
  it('keeps working next year with no code change (season comes from data)', () =>
    expect(run({ leagueSeason: '2027', nflSeason: '2027' }).reason).toBe('ACTIVE_MATCHUP'));
  it('hides a league the user has no team in', () => expect(run({ myRosterId: null }).reason).toBe('NOT_IN_LEAGUE'));
  it('hides a league that never started once the season is underway', () =>
    expect(run({ status: 'pre_draft', nflWeek: 9 })).toMatchObject({ visibility: 'HIDE', reason: 'ABANDONED_NEVER_STARTED' }));
  it('hides a league that has not started before week 2', () =>
    expect(run({ status: 'drafting', nflWeek: 1 }).reason).toBe('NOT_STARTED_YET'));
  it('hides a league marked complete', () => expect(run({ status: 'complete' }).reason).toBe('SEASON_COMPLETE'));
});

describe('eligibility: playoffs read the bracket, not league status', () => {
  it('shows an alive team with a match this round', () =>
    expect(run({})).toMatchObject({ visibility: 'SHOW', reason: 'ACTIVE_MATCHUP', phase: 'PLAYOFF' }));
  it('shows a first-round bye as dimmed and alive', () =>
    expect(run({ myRosterId: 1 })).toMatchObject({ visibility: 'SHOW_DIM', reason: 'PLAYOFF_BYE', phase: 'BYE' }));
  it('puts an eliminated team in Out', () =>
    expect(run({ nflWeek: 16, winners: settle({ 1: { w: 5, l: 4 } }), myRosterId: 4 })).toMatchObject({ visibility: 'OUT', reason: 'ELIMINATED' }));
  it('puts a team that never made the bracket in Out', () =>
    expect(run({ myRosterId: 9 })).toMatchObject({ visibility: 'OUT', reason: 'ELIMINATED' }));
  it('recognises a consolation-only team', () =>
    expect(run({ myRosterId: 9, losers: [{ m: 1, r: 1, w: null, l: null, t1: 9, t2: 10 }] })).toMatchObject({ visibility: 'OUT', reason: 'CONSOLATION_ONLY' }));
  it('follows a winner into the next round via t*_from', () => {
    const b = settle({ 1: { w: 5, l: 4 } });
    expect(matchesFor(5, b).map(m => m.m)).toEqual([1, 3]);
    expect(run({ nflWeek: 16, myRosterId: 5, winners: b })).toMatchObject({ visibility: 'SHOW', reason: 'ACTIVE_MATCHUP' });
  });
  it('keeps the champion visible through the championship week, then hides the league', () => {
    const b = settle({ 1: { w: 4, l: 5 }, 3: { w: 4, l: 1 }, 4: { w: 2, l: 3 }, 5: { w: 4, l: 2 } });
    expect(run({ nflWeek: 17, winners: b }).visibility).toBe('SHOW');
    expect(run({ nflWeek: 18, winners: b })).toMatchObject({ visibility: 'HIDE', reason: 'SEASON_COMPLETE' });
  });
  it('fails visible when there is no bracket', () =>
    expect(run({ winners: null })).toMatchObject({ visibility: 'CHECK', reason: 'UNCLASSIFIED' }));
  it('fails visible when the playoff start week is unknown', () =>
    expect(run({ playoffWeekStart: 0 }).visibility).toBe('CHECK'));
});

describe('eligibility: regular season', () => {
  it('shows a regular-season matchup', () =>
    expect(run({ nflWeek: 8 })).toMatchObject({ visibility: 'SHOW', reason: 'ACTIVE_MATCHUP', phase: 'REGULAR' }));
  it('dims a regular-season bye', () =>
    expect(run({ nflWeek: 8, hasMatchupThisWeek: false })).toMatchObject({ visibility: 'SHOW_DIM', reason: 'BYE_WEEK' }));
});

describe('eligibility: guillotine leagues', () => {
  const g = (choppedWeek: number | null, hasPlayers: boolean, choppingStarted = true) =>
    run({ winners: null, losers: null, playoffWeekStart: 0, hasMatchupThisWeek: true, guillotine: { choppedWeek, hasPlayers, choppingStarted } });
  it('marks a cut team out, by the week mark or the emptied roster', () => {
    expect(g(11, false)).toMatchObject({ visibility: 'OUT', reason: 'CHOPPED' });
    expect(g(null, false)).toMatchObject({ visibility: 'OUT', reason: 'CHOPPED' });
  });
  it('keeps a surviving team, never as "Check"', () =>
    expect(g(null, true)).toMatchObject({ visibility: 'SHOW_DIM', reason: 'GUILLOTINE_ALIVE' }));
  it('does not cut anyone before the first chop', () =>
    expect(g(null, false, false).visibility).toBe('SHOW_DIM'));
});

describe('eligibility: the week turns over before the results are posted', () => {
  it('holds last week for an alive team instead of saying "Check"', () =>
    expect(run({ nflWeek: 16, hasMatchupThisWeek: false })).toMatchObject({ visibility: 'SHOW', reason: 'AWAITING_RESULTS', phase: 'PLAYOFF' }));
  it('holds the championship game too, rather than hiding the league at once', () => {
    const b = settle({ 1: { w: 4, l: 5 }, 3: { w: 4, l: 1 }, 4: { w: 2, l: 3 } });
    expect(run({ nflWeek: 18, hasMatchupThisWeek: false, winners: b }).reason).toBe('AWAITING_RESULTS');
  });
  it('shows a bye team as waiting for its opponent, not as nothing', () =>
    expect(run({ nflWeek: 16, hasMatchupThisWeek: false, myRosterId: 1 })).toMatchObject({ visibility: 'SHOW_DIM', reason: 'AWAITING_OPPONENT' }));
  it('moves on once the result is in', () =>
    expect(run({ nflWeek: 16, winners: settle({ 1: { w: 4, l: 5 } }) }).reason).toBe('ACTIVE_MATCHUP'));
});
