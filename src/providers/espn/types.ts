/** The slice of ESPN's fantasy API we read. Everything optional: ESPN changes quietly, so we never assume. */
export interface EPlayer {
  id?: number; fullName?: string; defaultPositionId?: number; proTeamId?: number;
  stats?: { statSourceId: number; statSplitTypeId: number; scoringPeriodId: number; appliedTotal?: number }[];
}
export interface EEntry { lineupSlotId: number; playerId?: number; playerPoolEntry?: { appliedStatTotal?: number; player?: EPlayer } }
export interface ESide { teamId: number; totalPoints?: number; rosterForCurrentScoringPeriod?: { entries?: EEntry[] } }
export interface ESchedule { id?: number; matchupPeriodId: number; playoffTierType?: string; winner?: string; home?: ESide; away?: ESide }
export interface ETeam {
  id: number; name?: string; location?: string; nickname?: string; abbrev?: string; logo?: string; playoffSeed?: number;
  record?: { overall?: { wins?: number; losses?: number; ties?: number } };
  roster?: { entries?: EEntry[] };
}
export interface ELeague {
  id: number; seasonId: number; scoringPeriodId: number;
  status?: { currentMatchupPeriod?: number; isActive?: boolean; finalScoringPeriod?: number };
  settings?: { name?: string; scheduleSettings?: { matchupPeriodCount?: number; playoffTeamCount?: number } };
  teams?: ETeam[]; schedule?: ESchedule[];
}
export interface EMine { leagueId: string; season: number; teamId: number }
export type EspnState = 'off' | 'ok' | 'needs_signin' | 'not_connected' | 'error';
export interface EspnStatus { state: EspnState; message: string; leagues: number }
