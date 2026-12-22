// Normalized domain model. Providers (Sleeper, ESPN) map their data into this; the UI only knows this.
export type Platform = 'sleeper' | 'espn';
export type Phase = 'REGULAR' | 'PLAYOFF' | 'BYE';
export type Lifecycle = 'SCHEDULED' | 'LIVE' | 'IN_PROGRESS' | 'FINAL';
export type Outcome = 'WINNING' | 'LOSING' | 'TIED' | 'EVEN' | 'WON' | 'LOST';
export type Visibility = 'SHOW' | 'SHOW_DIM' | 'OUT' | 'HIDE' | 'CHECK';
export type ReasonCode =
  | 'ACTIVE_MATCHUP' | 'BYE_WEEK' | 'PLAYOFF_BYE' | 'ELIMINATED' | 'CONSOLATION_ONLY'
  | 'PRIOR_SEASON' | 'NOT_STARTED_YET' | 'ABANDONED_NEVER_STARTED' | 'SEASON_COMPLETE'
  | 'NOT_IN_LEAGUE' | 'UNCLASSIFIED' | 'CHOPPED' | 'GUILLOTINE_ALIVE'
  | 'AWAITING_RESULTS' | 'AWAITING_OPPONENT';

export type GameState = 'pre' | 'in' | 'post' | 'none';
export interface Game { state: GameState; detail: string }

export interface PlayerLine {
  id: string; name: string; pos: string; team: string;
  game: Game; pts: number | null; proj: number | null;
  stats?: Record<string, number>; // live stat line (Sleeper only); used to word feed entries, never cached
}
export interface SlotLine { slot: string; player: PlayerLine | null }

export interface Side {
  rosterId: number; teamName: string; owner: string; avatar: string | null; record: string;
  pts: number; projFinal: number | null; active: number; toPlay: number;   // in a game right now; not kicked off yet
  bestBall?: boolean;
  starters: SlotLine[]; bench: PlayerLine[]; ir: PlayerLine[]; taxi: PlayerLine[];
}

export interface MatchupView {
  key: string; platform: Platform; leagueId: string; leagueName: string;
  phase: Phase; lifecycle: Lifecycle; outcome: Outcome; margin: number;
  me: Side; opp: Side; updatedAt: number;
  week?: number; // set only when this is last week's game, shown while the platform posts its results
  scoring?: Record<string, number>; // this league's numeric scoring rules (Sleeper); used to price plays in the feed
}

export interface BracketMatch {
  m: number; r: number; p?: number; w: number | null; l: number | null;
  t1: number | null; t2: number | null;
  t1_from?: { w?: number; l?: number }; t2_from?: { w?: number; l?: number };
}

export interface LeagueDecision {
  leagueId: string; leagueName: string; platform: Platform;
  visibility: Visibility; reason: ReasonCode; phase: Phase | null; note: string;
}
