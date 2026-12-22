import { describe, expect, it } from 'vitest';
import { leagueStatus } from './leagueStatus';
import type { ReasonCode } from './types';

const all: ReasonCode[] = ['ACTIVE_MATCHUP', 'PLAYOFF_BYE', 'BYE_WEEK', 'UNCLASSIFIED', 'CONSOLATION_ONLY', 'ELIMINATED', 'SEASON_COMPLETE', 'PRIOR_SEASON', 'NOT_STARTED_YET', 'ABANDONED_NEVER_STARTED', 'NOT_IN_LEAGUE', 'CHOPPED', 'GUILLOTINE_ALIVE', 'AWAITING_RESULTS', 'AWAITING_OPPONENT'];

describe('league wording', () => {
  it('never shows a raw code on screen', () => {
    for (const reason of all) {
      const s = leagueStatus({ reason, phase: 'PLAYOFF' });
      expect(s.label + ' ' + s.detail).not.toMatch(/[A-Z]{3,}_|_[A-Z]|Out strip|dimmed/);
      expect(s.detail.length).toBeGreaterThan(10);
    }
  });
  it('says whether a game is a playoff game', () => {
    expect(leagueStatus({ reason: 'ACTIVE_MATCHUP', phase: 'PLAYOFF' }).detail).toBe('Playoff game this week.');
    expect(leagueStatus({ reason: 'ACTIVE_MATCHUP', phase: 'REGULAR' }).detail).toBe('Regular season game this week.');
  });
});
