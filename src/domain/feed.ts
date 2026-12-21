import type { MatchupView, PlayerLine } from './types';

/**
 * Live feed engine. Pure: two snapshots in, events out. No clock reads, no network.
 * An event is "this starter's points changed". The same player in several leagues is ONE event with a chip per league.
 */
export type Side = 'me' | 'op';
export interface FeedChip { key: string; delta: number }           // key = matchup key (platform:leagueId)
export interface FeedEvent {
  id: string; ts: number; clock: string; side: Side;
  playerId: string; name: string; pos: string; team: string;
  text: string; chips: FeedChip[]; top: number; tag: string; away: boolean; base?: boolean; play?: boolean;
}
interface PSnap { pts: number; stats?: Record<string, number>; name: string; pos: string; team: string; clock: string }
interface LSnap { name: string; meTotal: number; opTotal: number; me: Record<string, PSnap>; op: Record<string, PSnap> }
export interface Snap { week: number; at: number; leagues: Record<string, LSnap> }

const r2 = (n: number) => Math.round(n * 100) / 100;
const clockOf = (p: PlayerLine) => (p.game.state === 'in' ? p.game.detail : p.game.state === 'post' ? 'Final' : '');

function sideSnap(starters: { player: PlayerLine | null }[]): Record<string, PSnap> {
  const out: Record<string, PSnap> = {};
  for (const s of starters) {
    const p = s.player; if (!p) continue;
    out[p.id] = { pts: p.pts ?? 0, stats: p.stats, name: p.name, pos: p.pos, team: p.team, clock: clockOf(p) };
  }
  return out;
}
export function snapshot(ms: MatchupView[], week: number, at: number): Snap {
  const leagues: Snap['leagues'] = {};
  for (const m of ms) leagues[m.key] = { name: m.leagueName, meTotal: m.me.pts, opTotal: m.opp.pts, me: sideSnap(m.me.starters), op: sideSnap(m.opp.starters) };
  return { week, at, leagues };
}

/** Plain-words description of what changed in a stat line. Falls back to a generic label. */
export function describePlay(prev: Record<string, number> | undefined, next: Record<string, number> | undefined): string {
  if (!next) return 'Points update';
  const d = (k: string) => r2((next[k] ?? 0) - (prev?.[k] ?? 0));
  const parts: string[] = [];
  const td = (k: string) => d(k) > 0;
  if (td('pass_td') || d('pass_yd') > 0) parts.push(`${d('pass_yd') > 0 ? Math.round(d('pass_yd')) + ' yd ' : ''}${td('pass_td') ? 'TD pass' : 'pass'}`);
  if (td('rush_td') || d('rush_yd') !== 0 || d('rush_att') > 0) { const y = Math.round(d('rush_yd')); parts.push(`${y !== 0 ? y + ' yd ' : ''}${td('rush_td') ? 'TD rush' : 'rush'}`); }
  if (td('rec_td') || d('rec') > 0 || d('rec_yd') !== 0) { const y = Math.round(d('rec_yd')); parts.push(`${y !== 0 ? y + ' yd ' : ''}${td('rec_td') ? 'TD catch' : 'catch'}`); }
  if (d('pass_int') > 0) parts.push('Interception thrown');
  if (d('fum_lost') > 0) parts.push('Fumble lost');
  if (d('fgm') > 0) parts.push('Field goal');
  if (d('fgmiss') > 0) parts.push('FG missed');
  if (d('xpm') > 0) parts.push('Extra point');
  if (d('xpmiss') > 0) parts.push('XP missed');
  if (d('sack') > 0) parts.push('Sack');
  if (d('int') > 0) parts.push('Interception');
  if (d('fum_rec') > 0) parts.push('Fumble recovery');
  if (d('def_td') > 0 || d('def_st_td') > 0) parts.push('Defensive TD');
  if (d('safe') > 0) parts.push('Safety');
  if (d('2pt') > 0 || d('pass_2pt') > 0 || d('rush_2pt') > 0 || d('rec_2pt') > 0) parts.push('2-pt conversion');
  if (parts.length === 0 && (d('pts_allow') !== 0 || d('yds_allow') !== 0)) parts.push('Points allowed');
  return parts.length ? parts.slice(0, 2).join(' + ') : 'Score update';
}

/** What changed between two snapshots. `away` marks a catch-up diff against an older session. */
export function diffSnapshots(prev: Snap, next: Snap, away: boolean): FeedEvent[] {
  if (prev.week !== next.week) return [];
  const byKey = new Map<string, FeedEvent>();
  const leagueBest = new Map<string, { ev: FeedEvent; abs: number }>();
  for (const [lk, nl] of Object.entries(next.leagues)) {
    const pl = prev.leagues[lk]; if (!pl) continue;
    for (const side of ['me', 'op'] as const) {
      for (const [pid, np] of Object.entries(nl[side])) {
        const pp = pl[side][pid]; if (!pp) continue;           // lineup change: not a scoring play
        const delta = r2(np.pts - pp.pts);
        if (Math.abs(delta) < 0.05) continue;
        const text = describePlay(pp.stats, np.stats);
        // Official-vs-live rounding after a game ends is noise unless it is a real correction.
        if ((text === 'Score update' || text === 'Points update') && np.clock === 'Final' && pp.clock === 'Final' && Math.abs(delta) < 0.5) continue;
        const id = `${next.at}:${side}:${pid}`;
        let ev = byKey.get(id);
        if (!ev) {
          ev = { id, ts: next.at, clock: away ? '' : np.clock, side, playerId: pid, name: np.name, pos: np.pos, team: np.team, text, chips: [], top: 0, tag: '', away };
          byKey.set(id, ev);
        }
        ev.chips.push({ key: lk, delta });
        const abs = Math.abs(delta);
        if (abs > Math.abs(ev.top)) ev.top = delta;
        const best = leagueBest.get(lk);
        if (!best || abs > best.abs) leagueBest.set(lk, { ev, abs });
      }
    }
    // Lead changes, attached to the biggest play in that league this round.
    const was = pl.meTotal - pl.opTotal, now = nl.meTotal - nl.opTotal, best = leagueBest.get(lk);
    if (best && !best.ev.tag) {
      if (was <= 0 && now > 0.04) best.ev.tag = `Takes the lead in ${nl.name}`;
      else if (was >= 0 && now < -0.04) best.ev.tag = `Falls behind in ${nl.name}`;
    }
  }
  const out = [...byKey.values()];
  for (const e of out) e.chips.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return out.sort((a, b) => Math.abs(b.top) - Math.abs(a.top));
}

/** First look at a week: one entry per starter who already has points, so the feed is never blank mid-slate. */
export function baselineEvents(snap: Snap): FeedEvent[] {
  const byKey = new Map<string, FeedEvent>();
  for (const [lk, l] of Object.entries(snap.leagues)) {
    for (const side of ['me', 'op'] as const) {
      for (const [pid, p] of Object.entries(l[side])) {
        const pts = r2(p.pts);
        if (Math.abs(pts) < 0.05) continue;
        const id = `${snap.at}:base:${side}:${pid}`;
        let ev = byKey.get(id);
        if (!ev) { ev = { id, ts: snap.at, clock: p.clock, side, playerId: pid, name: p.name, pos: p.pos, team: p.team, text: 'Points so far', chips: [], top: 0, tag: '', away: false, base: true }; byKey.set(id, ev); }
        ev.chips.push({ key: lk, delta: pts });
        if (Math.abs(pts) > Math.abs(ev.top)) ev.top = pts;
      }
    }
  }
  const out = [...byKey.values()];
  for (const e of out) e.chips.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return out.sort((a, b) => Math.abs(b.top) - Math.abs(a.top));
}

/** Short, unique league codes from names: "Michigan Dynasty League" -> "MD". */
export function leagueCodes(names: Record<string, string>): Record<string, string> {
  const STOP = new Set(['the', 'of', 'a', 'an', 'and', 'league', 'fantasy', 'football']);
  const used = new Map<string, number>(), out: Record<string, string> = {};
  for (const [key, name] of Object.entries(names).sort((a, b) => a[0].localeCompare(b[0]))) {
    const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const sig = words.filter(w => !STOP.has(w.toLowerCase()));
    const use = sig.length ? sig : words;
    let code = use.length >= 2 ? use.slice(0, 3).map(w => w[0]).join('') : (use[0] ?? '?').slice(0, 3);
    code = code.toUpperCase();
    const n = (used.get(code) ?? 0) + 1; used.set(code, n);
    out[key] = n === 1 ? code : `${code}${n}`;
  }
  return out;
}

/** Newest first, capped. */
export function addEvents(list: FeedEvent[], fresh: FeedEvent[], cap = 500): FeedEvent[] {
  return [...fresh, ...list].slice(0, cap);
}
export function filterEvents(list: FeedEvent[], side: 'both' | Side, leagueKey: string | null): FeedEvent[] {
  const out: FeedEvent[] = [];
  for (const e of list) {
    if (side !== 'both' && e.side !== side) continue;
    if (leagueKey == null) { out.push(e); continue; }
    const chips = e.chips.filter(c => c.key === leagueKey);
    if (!chips.length) continue;
    out.push({ ...e, chips, top: chips[0].delta, tag: e.tag.endsWith(leagueKey) ? e.tag : e.tag });
  }
  return out;
}
export const netOf = (list: FeedEvent[]) => r2(list.reduce((t, e) => t + e.top, 0));
