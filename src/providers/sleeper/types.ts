export interface SState { week: number; season: string; season_type: string; display_week: number }
export interface SLeague {
  league_id: string; name: string; season: string; status: string; avatar?: string | null;
  settings: { playoff_week_start?: number; [k: string]: unknown };
  scoring_settings: { rec?: number; [k: string]: unknown };
  roster_positions: string[];
}
export interface SRoster {
  roster_id: number; owner_id: string | null; players: string[] | null; reserve: string[] | null; taxi: string[] | null;
  settings: { wins?: number; losses?: number; ties?: number; fpts?: number; fpts_decimal?: number; eliminated?: number };
}
export interface SUser { user_id: string; display_name: string; avatar: string | null; metadata?: { team_name?: string } }
export interface SMatchup {
  roster_id: number; matchup_id: number | null; points: number;
  starters: string[]; players: string[]; players_points?: Record<string, number>;
}
export interface SProjection { player_id: string; stats?: { pts_ppr?: number; pts_half_ppr?: number; pts_std?: number } }
export interface SStat { player_id: string; stats?: Record<string, number> }
