import { bestLineup } from '../../domain/bestball';
import type { Game, Lifecycle, MatchupView, Outcome, Phase, PlayerLine, Side, SlotLine } from '../../domain/types';
import type { SLeague, SMatchup, SRoster, SUser } from './types';

export type PlayerDb = Record<string, [string, string, string, string?, string?]>; // id -> [display name, position, team, first two letters of first name, all fantasy positions]
export type Stats = Record<string, number>;
export interface Ctx {
  players: PlayerDb; games: Record<string, Game>; proj: Record<string, number>; now: number;
  stats: Record<string, Stats>;                 // live per-player stat lines (fresh to ~4 s)
  scoring: Record<string, unknown>;             // this league's scoring_settings
}

/** Points for one stat line under one league's scoring rules. Sleeper stat keys match scoring_settings keys. */
export function calcPoints(stats: Stats, scoring: Record<string, unknown>): number {
  let t = 0;
  for (const k of Object.keys(stats)) {
    const w = scoring[k];
    if (typeof w === 'number' && typeof stats[k] === 'number') t += stats[k] * w;
  }
  return Math.round(t * 100) / 100;
}
const NO_GAME: Game = { state: 'none', detail: '' };

export function scoringKey(l: SLeague): 'pts_ppr' | 'pts_half_ppr' | 'pts_std' {
  const rec = Number(l.scoring_settings?.rec ?? 0);
  return rec >= 1 ? 'pts_ppr' : rec >= 0.5 ? 'pts_half_ppr' : 'pts_std';
}

export function line(id: string, entry: SMatchup, ctx: Ctx): PlayerLine {
  const p = ctx.players[id];
  const team = p?.[2] ?? (/^[A-Z]{2,3}$/.test(id) ? id : '');
  const pos = p?.[1] ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '?');
  const name = p?.[0] ?? (pos === 'DEF' ? `${id} D/ST` : id);
  const game = ctx.games[team] ?? NO_GAME;
  // The matchup endpoint is cached up to ~60 s by Sleeper; the stats feed is ~4 s. While a player's game is on,
  // total his points from the live stat line. Finished players keep Sleeper's official number.
  let pts = entry.players_points?.[id] ?? null;
  const st = ctx.stats[id];
  if (game.state === 'in' && st) pts = calcPoints(st, ctx.scoring);
  return { id, name, pos, team, game, pts, proj: ctx.proj[id] ?? null, ...(st ? { stats: st } : {}) };
}

/** Team total = sum of starters. Falls back to Sleeper's own total when no player line is available. */
export function sumStarters(starters: SlotLine[], fallback: number): number {
  const any = starters.some(s => s.player && s.player.pts != null);
  if (!any) return fallback;
  return starters.reduce((t, s) => t + (s.player?.pts ?? 0), 0);
}

function inPlay(g: Game) { return g.state === 'pre' || g.state === 'in'; }

export function projFinal(starters: SlotLine[], haveProj: boolean): number | null {
  if (!haveProj) return null;
  let t = 0;
  for (const s of starters) {
    const p = s.player; if (!p) continue;
    const pts = p.pts ?? 0;
    if (p.game.state === 'pre') t += p.proj ?? 0;
    else if (p.game.state === 'in') t += Math.max(pts, p.proj ?? pts);
    else t += pts;
  }
  return Math.round(t * 100) / 100;
}

export const isBestBall = (l: SLeague) => !!l.settings?.best_ball;
export const positionsOf = (id: string, pos: string, players: PlayerDb): string[] => players[id]?.[4]?.split(',') ?? [pos];

/** What a player is expected to finish with. */
const expected = (p: PlayerLine) => (p.game.state === 'pre' ? p.proj ?? 0 : p.game.state === 'in' ? Math.max(p.pts ?? 0, p.proj ?? 0) : p.pts ?? 0);

export function buildSide(league: SLeague, roster: SRoster, users: SUser[], entry: SMatchup, ctx: Ctx, haveProj: boolean): Side {
  const owner = users.find(u => u.user_id === roster.owner_id);
  const slots = league.roster_positions.filter(p => p !== 'BN');
  const ir = (roster.reserve ?? []), taxi = (roster.taxi ?? []);
  const special = new Set([...ir, ...taxi]);
  const bestBall = isBestBall(league);
  const pool = bestBall ? (entry.players ?? []).filter(id => !special.has(id)).map(id => line(id, entry, ctx)) : [];
  const lineup = (value: (p: PlayerLine) => number) => bestLineup(slots, pool, value, p => positionsOf(p.id, p.pos, ctx.players));
  const starters: SlotLine[] = bestBall
    // Among equal scores, prefer someone who can still add points.
    ? lineup(p => (p.pts ?? 0) + (inPlay(p.game) ? 0.0001 : 0)).map((player, i) => ({ slot: slots[i], player }))
    : slots.map((slot, i) => {
      const id = entry.starters?.[i];
      return { slot, player: id && id !== '0' ? line(id, entry, ctx) : null };
    });
  const startIds = new Set(bestBall ? starters.map(s => s.player?.id) : entry.starters ?? []);
  const bench = (entry.players ?? []).filter(id => !startIds.has(id) && !special.has(id));
  const w = roster.settings.wins ?? 0, l = roster.settings.losses ?? 0, t = roster.settings.ties ?? 0;
  return {
    rosterId: roster.roster_id,
    teamName: owner?.metadata?.team_name || owner?.display_name || `Team ${roster.roster_id}`,
    owner: owner?.display_name ?? '',
    avatar: owner?.avatar ? `https://sleepercdn.com/avatars/thumbs/${owner.avatar}` : null,
    record: t ? `${w}-${l}-${t}` : `${w}-${l}`,
    pts: Math.round(sumStarters(starters, entry.points ?? 0) * 100) / 100,
    projFinal: !haveProj ? null : bestBall
      ? Math.round(lineup(expected).reduce((n, p) => n + (p ? expected(p) : 0), 0) * 100) / 100
      : projFinal(starters, haveProj),
    // Best ball: anyone on the roster who has not finished can still change the score.
    toPlay: (bestBall ? pool : starters.map(s => s.player)).filter(p => p && inPlay(p.game)).length,
    ...(bestBall ? { bestBall } : {}),
    starters,
    bench: bench.map(id => line(id, entry, ctx)),
    ir: ir.map(id => line(id, entry, ctx)),
    taxi: taxi.map(id => line(id, entry, ctx)),
  };
}

export function lifecycleOf(a: Side, b: Side): Lifecycle {
  const all = [a, b].flatMap(s => [...s.starters.map(x => x.player), ...(s.bestBall ? s.bench : [])]).map(p => p?.game.state).filter(Boolean);
  if (all.includes('in')) return 'LIVE';
  const pre = all.includes('pre'), post = all.includes('post');
  if (pre && post) return 'IN_PROGRESS';
  if (pre) return 'SCHEDULED';
  return 'FINAL';
}

export function outcomeOf(life: Lifecycle, me: number, opp: number): Outcome {
  if (life === 'SCHEDULED') return 'EVEN';
  const eq = Math.abs(me - opp) < 0.005;
  if (life === 'FINAL') return eq ? 'TIED' : me > opp ? 'WON' : 'LOST';
  return eq ? 'TIED' : me > opp ? 'WINNING' : 'LOSING';
}

export function buildMatchup(league: SLeague, me: SRoster, rosters: SRoster[], users: SUser[], mu: SMatchup[], phase: Phase, ctx: Ctx, haveProj: boolean): MatchupView | null {
  const mine = mu.find(m => m.roster_id === me.roster_id);
  if (!mine) return null;
  const oppEntry = mine.matchup_id == null ? undefined : mu.find(m => m.matchup_id === mine.matchup_id && m.roster_id !== me.roster_id);
  const oppRoster = oppEntry && rosters.find(r => r.roster_id === oppEntry.roster_id);
  if (!oppEntry || !oppRoster) return null;
  const a = buildSide(league, me, users, mine, ctx, haveProj);
  const b = buildSide(league, oppRoster, users, oppEntry, ctx, haveProj);
  const lifecycle = lifecycleOf(a, b);
  return {
    key: `sleeper:${league.league_id}`, platform: 'sleeper', leagueId: league.league_id, leagueName: league.name.trim(),
    phase, lifecycle, outcome: outcomeOf(lifecycle, a.pts, b.pts), margin: Math.round(Math.abs(a.pts - b.pts) * 100) / 100,
    me: a, opp: b, updatedAt: ctx.now,
    scoring: Object.fromEntries(Object.entries(ctx.scoring).filter(([, v]) => typeof v === 'number')) as Record<string, number>,
  };
}
