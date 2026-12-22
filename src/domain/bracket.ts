// Playoff bracket: one normalized shape for every platform. Providers feed it; the UI only draws it.
import type { BracketMatch, Platform } from './types';

export interface BracketSlot {
  id: number | null; name: string; avatar: string | null; pts: number | null;
  from?: string; // who can fill an undecided slot: "userA / userB", or "TBD"
  fromGame?: number; // the game whose winner feeds this slot (kept after the winner is known)
  seed?: number | null;
  mine: boolean; won: boolean; lost: boolean;
}
export type GameState = 'DONE' | 'ACTIVE' | 'UPCOMING' | 'WAITING';
export interface BracketGame { id: number; round: number; label: string; place: number | null; state: GameState;
  consolation: boolean; // losers' side: not on the road to the title
  a: BracketSlot; b: BracketSlot; // display order: my team on top
  order: [BracketSlot, BracketSlot]; // bracket order, used to draw the tree
}
export interface BracketRound { r: number; name: string; week: number; games: BracketGame[] }
export interface BracketView {
  key: string; leagueName: string; platform: Platform; rounds: BracketRound[]; status: string; currentWeek: number; live: boolean; updatedAt: number;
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
  seeds?: Record<number, number>; // roster id -> playoff seed, only when proven
}

export function buildBracket(inp: BuildInput): { rounds: BracketRound[]; status: string } {
  const { matches, teams, points, startWeek, currentWeek, myId } = inp;
  if (matches.length === 0) return { rounds: [], status: '' };
  const last = Math.max(...matches.map(m => m.r));
  const hasByes = matches.some(m => m.r > 1 && ((m.t1 != null && !m.t1_from) || (m.t2 != null && !m.t2_from)));
  const byId = new Map(matches.map(m => [m.m, m]));
  const rounds: BracketRound[] = [];
  // Sleeper gives no place number to early consolation games, so follow the losers instead.
  const losers = new Set<number>();
  for (const m of [...matches].sort((a, b) => a.r - b.r)) {
    if ([m.t1_from, m.t2_from].some(f => f?.l != null || (f?.w != null && losers.has(f.w)))) losers.add(m.m);
  }
  const feeds = new Map<BracketSlot, number>(); // undecided slot -> the game that fills it
  for (let r = 1; r <= last; r++) {
    const week = startWeek + r - 1;
    const name = roundName(r, last, hasByes);
    const games = matches.filter(m => m.r === r).sort((x, y) => (x.p ? 1 : 0) - (y.p ? 1 : 0) || (x.p ?? 0) - (y.p ?? 0) || x.m - y.m).map((m): BracketGame => {
      const slot = (id: number | null, from?: { w?: number; l?: number }): BracketSlot => {
        if (id == null) {
          const sl = { ...blank('TBD'), fromGame: from?.w };
          const feeder = from?.w ?? from?.l;
          if (feeder != null) feeds.set(sl, feeder);
          return sl;
        }
        const t = teams[id];
        const pts = week <= currentWeek ? points[week]?.[id] ?? null : null;
        return { id, name: t?.name ?? `Team ${id}`, avatar: t?.avatar ?? null, pts, fromGame: from?.w, seed: inp.seeds?.[id] ?? null, mine: id === myId, won: m.w === id, lost: m.l === id };
      };
      const order: [BracketSlot, BracketSlot] = [slot(m.t1, m.t1_from), slot(m.t2, m.t2_from)];
      const [a, b] = order[1].mine ? [order[1], order[0]] : order; // my team always on top
      const known = a.id != null && b.id != null;
      const state: GameState = m.w != null ? 'DONE' : !known ? 'WAITING' : week <= currentWeek ? 'ACTIVE' : 'UPCOMING';
      const consolation = losers.has(m.m);
      const label = consolation && m.p == null ? 'Consolation' : gameLabel(m.p ?? null, name);
      return { id: m.m, round: r, label, place: m.p ?? null, consolation, state, a, b, order };
    });
    rounds.push({ r, name, week, games });
  }
  // While a slot waits on a game whose two teams are known, say who it will be.
  const game = new Map(rounds.flatMap(r => r.games).map(g => [g.id, g]));
  for (const g of game.values()) for (const sl of g.order) {
    const src = game.get(feeds.get(sl) ?? NaN);
    if (src && src.a.id != null && src.b.id != null) sl.from = `${src.order[0].name} / ${src.order[1].name}`;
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

/** The round being played now: before the playoffs the first round, after them the last. */
export function currentRound(rounds: BracketRound[], week: number): BracketRound | null {
  return rounds.find(r => r.week >= week) ?? rounds[rounds.length - 1] ?? null;
}

// ---- Tree layout: rounds as columns, each game centred between the two games that feed it ----
export interface BracketBlock { game: BracketGame | null; bye: BracketSlot | null }
export interface BracketLayout {
  columns: BracketBlock[][];
  linked: boolean; // every block after the first column has exactly two feeders, so connector lines can be drawn
  placement: BracketGame[]; // 3rd, 5th... place games, listed under the tree
}

export function layoutBracket(rounds: BracketRound[]): BracketLayout {
  const all = rounds.flatMap(r => r.games);
  const onTitlePath = (g: BracketGame) => g.place === 1 || (g.place == null && !g.consolation);
  const main = all.filter(onTitlePath);
  const placement = all.filter(g => !onTitlePath(g));
  const byId = new Map(main.map(g => [g.id, g]));
  const columns: BracketBlock[][] = rounds.map(() => []);
  const seen = new Set<number>();
  const walk = (g: BracketGame) => {
    if (seen.has(g.id)) return;
    seen.add(g.id);
    columns[g.round - 1].push({ game: g, bye: null });
    for (const sl of g.order) {
      const feeder = sl.fromGame != null ? byId.get(sl.fromGame) : undefined;
      if (feeder) walk(feeder);
      else if (sl.id != null && g.round > 1) columns[g.round - 2].push({ game: null, bye: sl });
    }
  };
  const final = main.filter(g => g.round === rounds.length);
  if (final.length === 1) walk(final[0]);
  const linked = main.length > 0 && main.every(g => seen.has(g.id))
    && columns.every((c, i) => i === columns.length - 1 || c.length === 2 * columns[i + 1].length);
  if (linked) return { columns, linked, placement };
  // No feeder links (Sleeper omits them until it knows who plays whom): plain round columns, so no game disappears.
  const plain: BracketBlock[][] = rounds.map(r => r.games.filter(onTitlePath).map(game => ({ game, bye: null })));
  if (plain.length > 1) {
    const playing = new Set(plain[0].flatMap(x => x.game!.order.map(sl => sl.id)));
    const byes = plain[1].flatMap(x => x.game!.order).filter(sl => sl.id != null && sl.fromGame == null && !playing.has(sl.id));
    // Each bye card sits beside a first-round game, level with the semifinal its team is waiting in.
    if (byes.length && plain[0].length + byes.length === 2 * plain[1].length) {
      const games = plain[0];
      plain[0] = byes.flatMap((bye, i) => [{ game: null, bye }, games[i]]).concat(games.slice(byes.length)).filter(Boolean);
    }
  }
  return { columns: plain, linked, placement };
}

export interface Standing { id: number; wins: number; ties: number; points: number }

/**
 * Sleeper does not publish seeds. Work them out from the standings and keep them only if they agree with the
 * bracket: same teams, the top seeds have the byes, and first-round opponents pair up 1-v-last style.
 * Returns {} (show no seeds) when any of that fails, e.g. divisions or a commissioner override.
 */
export function provenSeeds(standings: Standing[], matches: BracketMatch[]): Record<number, number> {
  const title = matches.filter(m => m.p == null || m.p === 1);
  const inBracket = new Set(title.flatMap(m => [m.t1_from ? null : m.t1, m.t2_from ? null : m.t2]).filter((x): x is number => x != null));
  const n = inBracket.size;
  if (n < 2) return {};
  const ranked = [...standings].sort((a, b) => b.wins - a.wins || b.ties - a.ties || b.points - a.points).slice(0, n);
  const seeds: Record<number, number> = Object.fromEntries(ranked.map((s, i) => [s.id, i + 1]));
  if (![...inBracket].every(id => seeds[id])) return {};
  const size = 2 ** Math.ceil(Math.log2(n));
  const first = title.filter(m => m.r === 1);
  const paired = first.every(m => m.t1 != null && m.t2 != null && seeds[m.t1] + seeds[m.t2] === size + 1);
  const playing = new Set(first.flatMap(m => [m.t1, m.t2]));
  const byesOnTop = [...inBracket].filter(id => !playing.has(id)).every(id => seeds[id] <= size - n);
  return paired && byesOnTop ? seeds : {};
}
