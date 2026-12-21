import { calcPoints } from '../providers/sleeper/normalize';

/**
 * Reads ESPN play-by-play text into fantasy stat changes. Pure: text in, stat deltas out.
 * It covers the plays that score for offensive players and kickers. Anything it cannot read confidently is skipped,
 * never guessed, so a play is either right or absent. Defences and return plays are not covered yet.
 */
export interface ParsedStat { nameKey: string; stats: Record<string, number> }
export interface RawPlay { dist?: number; id: string; text: string; type: string; team: string; period: number; clock: string; at: number; seq: number; game: string }

const N = "([A-Z][a-z]?\\.[A-Za-z'’\\-]+\\.?(?: [A-Z][A-Za-z'’\\-]+\\.?)?)";
const CANCELS = /Holding|Interference|Ineligible|Illegal (?:Formation|Shift|Motion|Forward|Touching|Use of Hands|Block)|False Start|Chop Block|Tripping|Intentional Grounding|Delay of Game/i;
const SUFFIX = /(jr|sr|ii|iii|iv)$/;
/** "A. St. Brown" (Sleeper) and "A.St. Brown" (ESPN) both become "a|stbrown". ESPN's "Bi.Robinson" keeps two letters: "bi|robinson". */
export function nameKey(raw: string): string {
  const m = raw.trim().match(/^([A-Za-z][a-z]?)\.\s*(.*)$/) ?? raw.trim().match(/^([A-Za-z])\s*(.*)$/);
  if (!m) return '';
  const last = m[2].toLowerCase().replace(/[^a-z]/g, '').replace(SUFFIX, '');
  return `${m[1].toLowerCase()}|${last}`;
}
const yards = (t: string): number | null => {
  if (/for no gain/i.test(t)) return 0;
  const m = t.match(/for (-?\d+) yards?/i);
  return m ? Number(m[1]) : null;
};
const fgBucket = (y: number) => (y < 20 ? '0_19' : y < 30 ? '20_29' : y < 40 ? '30_39' : y < 50 ? '40_49' : '50p');
/** First down and long-play bonuses that depend on one play's yardage. Keys follow Sleeper's stat names. */
const fd = (y: number, td: number, dist?: number) => (!td && dist != null && y >= dist ? 1 : 0);
function longPlay(kind: 'pass' | 'rec' | 'rush', y: number, td: number): Record<string, number> {
  const o: Record<string, number> = {};
  if (kind === 'rec' && y >= 30 && y <= 39) o.rec_30_39 = 1;
  if (kind === 'rec' && y >= 20 && y <= 29) o.rec_20_29 = 1;
  if (y >= 40) o[`${kind}${kind === 'pass' ? '_cmp' : ''}_40p`] = 1;
  if (td && y >= 40) o[`${kind}_td_40p`] = 1;
  if (td && y >= 50) o[`${kind}_td_50p`] = 1;
  return o;
}
const add = (out: ParsedStat[], name: string, stats: Record<string, number>) => { const k = nameKey(name); if (k) out.push({ nameKey: k, stats }); };

/** Strips lead-ins, replay-review notes and the two-point try that ESPN appends to touchdown plays. */
function tidy(text: string): string {
  let t = text.trim();
  if (/REVERSED/.test(t)) {                                   // the call was overturned: the part after it is the real play
    const after = t.slice(t.lastIndexOf('REVERSED') + 8).replace(/^\.?\s*/, '');
    if (after.length > 15) t = after;
  }
  t = t.replace(/\s*The Replay Official[^.]*\.(?:\s*The ruling on the field [^.]*\.)?/g, '')
    .replace(/\s*[A-Z][A-Za-z ]+ challenged the [^.]*\./g, '')
    .replace(/\s*The ruling on the field [^.]*\./g, '')
    .replace(/\s*TWO-POINT.*$/i, '');
  for (let i = 0; i < 3; i++) t = t.replace(/^(?:\([^)]*\)\s*)*(?:.*? reported in as eligible\.|Direct snap to [A-Za-z.'\- ]+?\.)\s+/, '');
  return t.replace(/^(?:\([^)]*\)\s*)+/, '');
}

export function parsePlay(text: string, type: string, offense: string, dist?: number): ParsedStat[] {
  const out: ParsedStat[] = [];
  if (/No Play|NULLIFIED/i.test(text)) return out;
  const pen = text.match(/PENALTY on ([A-Z]{2,3})-[^,]*, ([^,]*), \d+ yards?, enforced at /);
  if (pen && pen[1] === offense && CANCELS.test(pen[2])) return out;   // a foul that wipes out the play (dead-ball fouls like taunting leave it standing)
  const tp = text.search(/TWO-POINT/i);
  if (tp >= 0 && !/TOUCHDOWN/.test(text.slice(0, tp))) return out;   // a conversion try on its own (not scored here)
  const t = tidy(text);
  const td = /TOUCHDOWN/.test(t) ? 1 : 0;
  let carrier = '';
  const isRush = /^Rush/i.test(type) || (/Fumble/i.test(type) && !/ pass /.test(t) && !/sacked/.test(t) && !/punts|kicks/.test(t));

  const passer = t.match(new RegExp(`^${N} pass `));
  if (passer) {
    const rest = t.slice(passer[0].length);
    if (/INTERCEPTED/i.test(rest)) add(out, passer[1], { pass_att: 1, pass_int: 1 });
    else if (/incomplete/i.test(rest)) {
      add(out, passer[1], { pass_att: 1, pass_inc: 1 });
      const tg = rest.match(new RegExp(` to ${N}`)); if (tg) add(out, tg[1], { rec_tgt: 1 });
    } else {
      const rc = rest.match(new RegExp(`to ${N}`)); const y = yards(rest);
      if (rc && y != null) {
        add(out, passer[1], { pass_att: 1, pass_cmp: 1, pass_yd: y, ...(td ? { pass_td: 1 } : {}), ...(fd(y, td, dist) ? { pass_fd: 1 } : {}), ...longPlay('pass', y, td) });
        carrier = rc[1];
        add(out, rc[1], { rec: 1, rec_tgt: 1, rec_yd: y, ...(td ? { rec_td: 1 } : {}), ...(fd(y, td, dist) ? { rec_fd: 1 } : {}), ...longPlay('rec', y, td) });
      }
    }
  } else if (isRush) {
    const r = t.match(new RegExp(`^${N} `)); const y = yards(t);
    if (r && y != null) carrier = r[1];
    if (r && y != null) add(out, r[1], { rush_att: 1, rush_yd: y, ...(td ? { rush_td: 1 } : {}), ...(fd(y, td, dist) ? { rush_fd: 1 } : {}), ...longPlay('rush', y, td) });
  } else if (/sacked/.test(t)) {
    const r = t.match(new RegExp(`^${N} sacked`)); if (r) { carrier = r[1]; add(out, r[1], { pass_sack: 1 }); }
  } else if (/^Field Goal/i.test(type)) {
    const k = t.match(new RegExp(`^${N} (\\d+) yard field goal is (GOOD|NO GOOD|MISSED|BLOCKED)`, 'i'));
    if (k) {
      const b = fgBucket(Number(k[2]));
      if (/^good$/i.test(k[3])) add(out, k[1], { fgm: 1, [`fgm_${b}`]: 1 });
      else add(out, k[1], { fgmiss: 1, [`fgmiss_${b}`]: 1 });
    }
  }
  const xp = t.match(new RegExp(`${N} extra point is (GOOD|NO GOOD|BLOCKED|MISSED)`, 'i'));
  if (xp) add(out, xp[1], /^good$/i.test(xp[2]) ? { xpm: 1 } : { xpmiss: 1 });
  if (/FUMBLES/.test(t) && !/FUMBLES \(Aborted\)/.test(t)) {
    const named = t.match(new RegExp(`${N} FUMBLES`));
    const owner = named ? named[1] : carrier;
    const recs = [...t.matchAll(/RECOVERED by ([A-Z]{2,3})-/g)];
    const lost = recs.length > 0 && recs[recs.length - 1][1] !== offense;
    if (owner) add(out, owner, { fum: 1, ...(lost ? { fum_lost: 1 } : {}) });
  }
  return out;
}

export interface Target { leagueKey: string; side: 'me' | 'op'; playerId: string; name: string; pos: string; team: string; scoring: Record<string, number> }
export const targetKey = (team: string, nameK: string) => `${team}|${nameK}`;

export interface PlayHit { id: string; at: number; seq: number; clock: string; text: string; side: 'me' | 'op'; playerId: string; name: string; pos: string; team: string; chips: { key: string; delta: number }[] }

/** Turns raw plays into feed rows for the players that are actually in Mac's matchups. Zero-point plays are left out. */
const THRESHOLDS: [string, string, number][] = [
  ['bonus_rec_yd_100', 'rec_yd', 100], ['bonus_rec_yd_200', 'rec_yd', 200],
  ['bonus_rush_yd_100', 'rush_yd', 100], ['bonus_rush_yd_200', 'rush_yd', 200],
  ['bonus_pass_yd_300', 'pass_yd', 300], ['bonus_pass_yd_400', 'pass_yd', 400],
  ['bonus_pass_cmp_25', 'pass_cmp', 25],
];
const R2 = (n: number) => Math.round(n * 100) / 100;

/** Turns raw plays into feed rows for the players that are actually in Mac's matchups. Zero-point plays are left out. */
export function playHits(plays: RawPlay[], index: Map<string, Target[]>): PlayHit[] {
  const hits = new Map<string, PlayHit>();
  const cum = new Map<string, Record<string, number>>();       // running game totals, to award 100/200/300-yard bonuses once
  const ordered = [...plays].sort((a, b) => (a.game < b.game ? -1 : a.game > b.game ? 1 : a.seq - b.seq));
  for (const p of ordered) {
    for (const ps of parsePlay(p.text, p.type, p.team, p.dist)) {
      const ck = `${p.game}|${p.team}|${ps.nameKey}`;
      const tot = cum.get(ck) ?? {};
      const stats = { ...ps.stats };
      for (const [k, v] of Object.entries(ps.stats)) tot[k] = (tot[k] ?? 0) + v;
      for (const [bonus, stat, at] of THRESHOLDS) if ((tot[stat] ?? 0) >= at && (tot[stat] ?? 0) - (ps.stats[stat] ?? 0) < at) stats[bonus] = 1;
      cum.set(ck, tot);
      for (const tg of index.get(targetKey(p.team, ps.nameKey)) ?? []) {
        const own = { ...stats };
        if (own.rec) own[`bonus_rec_${tg.pos.toLowerCase()}`] = own.rec;       // per-catch premium for TE / RB / WR
        const delta = calcPoints(own, tg.scoring);
        if (Math.abs(delta) < 0.005) continue;
        const id = `${p.game}:${p.id}:${tg.side}:${tg.playerId}`;
        let h = hits.get(id);
        if (!h) { h = { id, at: p.at, seq: p.seq, clock: `Q${p.period} ${p.clock}`, text: cleanText(p.text), side: tg.side, playerId: tg.playerId, name: tg.name, pos: tg.pos, team: tg.team, chips: [] }; hits.set(id, h); }
        const c = h.chips.find(x => x.key === tg.leagueKey);
        if (c) c.delta = R2(c.delta + delta); else h.chips.push({ key: tg.leagueKey, delta });
      }
    }
  }
  return [...hits.values()].sort((a, b) => b.at - a.at || b.seq - a.seq);
}
export const cleanText = (t: string) => tidy(t).replace(/\s+/g, ' ').replace(/ Penalty on .*$/i, '').replace(/\s*\*\*\s*Injury Update:.*$/i, '').slice(0, 140);
