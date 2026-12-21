// Playoff bracket: one normalized shape for every platform. Providers feed it; the UI only draws it.
import type { BracketMatch, Platform } from './types';

export interface BracketSlot {
  id: number | null; name: string; avatar: string | null; pts: number | null;
  from?: string; // "Winner of game 3" while the team is not decided yet
  mine: boolean; won: boolean; lost: boolean;
}
export type GameState = 'DONE' | 'ACTIVE' | 'UPCOMING' | 'WAITING';
export interface BracketGame { id: number; round: number; label: string; place: number | null; state: GameState; a: BracketSlot; b: BracketSlot }
export interface BracketRound { r: number; name: string; week: number; games: BracketGame[] }
export interface BracketView {
  key: string; leagueName: string; platform: Platform; rounds: BracketRound[]; status: string; live: boolean; updatedAt: number;
}
export interface RawTeam { name: string; avatar: string | null }

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** Name a round by its distance from the final; a first round where some teams skip it is the wild card round. */
export function roundName(r: number, last: number, hasByes: boolean): string {
  const d = last - r;
  if (r === 1 && hasByes && d >= 2) return 'Wild card';
  return d === 0 ? 'Finals' : d === 1 ? 'Semifinals' : d === 2 ? 'Quarterfinals' : `Round ${r}`;
}
const singular = (n: string) => (n === 'Finals' ? 'Final' : n.replace(/finals$/, 'final'));

export function gameLabel(place: number | null, round: string): string {
  if (place === 1) return 'Championship';
  if (place && place > 1) return `${ordinal(place)} place`;
  return singular(round);
}

const blank = (from?: string): BracketSlot => ({ id: null, name: 'To be decided', avatar: null, pts: null, from, mine: false, won: false, lost: false });

export interface BuildInput {
  matches: BracketMatch[]; teams: Record<number, RawTeam>;
  points: Record<number, Record<number, number>>; // week -> roster id -> points
  startWeek: number; currentWeek: number; myId: number | null;
}

export function buildBracket(inp: BuildInput): { rounds: BracketRound[]; status: string } {
  const { matches, teams, points, startWeek, currentWeek, myId } = inp;
  if (matches.length === 0) return { rounds: [], status: '' };
  const last = Math.max(...matches.map(m => m.r));
  const hasByes = matches.some(m => m.r > 1 && ((m.t1 != null && !m.t1_from) || (m.t2 != null && !m.t2_from)));
  const byId = new Map(matches.map(m => [m.m, m]));
  const rounds: BracketRound[] = [];
  for (let r = 1; r <= last; r++) {
    const week = startWeek + r - 1;
    const name = roundName(r, last, hasByes);
    const games = matches.filter(m => m.r === r).sort((x, y) => (x.p ? 1 : 0) - (y.p ? 1 : 0) || (x.p ?? 0) - (y.p ?? 0) || x.m - y.m).map((m): BracketGame => {
      const slot = (id: number | null, from?: { w?: number; l?: number }): BracketSlot => {
        if (id == null) {
          const src = from?.w != null ? `Winner of game ${from.w}` : from?.l != null ? `Loser of game ${from.l}` : undefined;
          return blank(src);
        }
        const t = teams[id];
        const pts = week <= currentWeek ? points[week]?.[id] ?? null : null;
        return { id, name: t?.name ?? `Team ${id}`, avatar: t?.avatar ?? null, pts, mine: id === myId, won: m.w === id, lost: m.l === id };
      };
      let a = slot(m.t1, m.t1_from), b = slot(m.t2, m.t2_from);
      if (b.mine) [a, b] = [b, a]; // my team always on top
      const known = a.id != null && b.id != null;
      const state: GameState = m.w != null ? 'DONE' : !known ? 'WAITING' : week <= currentWeek ? 'ACTIVE' : 'UPCOMING';
      return { id: m.m, round: r, label: gameLabel(m.p ?? null, name), place: m.p ?? null, state, a, b };
    });
    rounds.push({ r, name, week, games });
  }
  return { rounds, status: myStatus(rounds, myId, matches, byId) };
}

export function myStatus(rounds: BracketRound[], myId: number | null, matches: BracketMatch[], _byId?: Map<number, BracketMatch>): string {
  if (myId == null) return '';
  const mine = rounds.flatMap(r => r.games).filter(g => g.a.id === myId || g.b.id === myId).sort((x, y) => x.round - y.round);
  const last = mine[mine.length - 1];
  if (!last) return 'Not in this bracket';
  const me = last.a.id === myId ? last.a : last.b;
  if (last.state !== 'DONE') return last.state === 'ACTIVE' ? `Playing now: ${last.label}` : `Up next: ${last.label}`;
  const p = last.place;
  if (p === 1) return me.won ? 'Champion' : 'Runner-up';
  if (p && p > 1) return `Finished ${ordinal(me.won ? p : p + 1)}`;
  const maxRound = Math.max(...matches.map(m => m.r));
  if (me.won) return last.round >= maxRound ? 'Champion' : 'Advanced';
  return 'Out of the title race';
}
