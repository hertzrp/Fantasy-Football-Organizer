import { calcPoints } from '../providers/sleeper/normalize';

/**
 * Reads ESPN play-by-play text into fantasy stat changes. Pure: text in, stat deltas out.
 * It covers the plays that score for offensive players and kickers. Anything it cannot read confidently is skipped,
 * never guessed, so a play is either right or absent. Defences and return plays are not covered yet.
 */
export interface ParsedStat { nameKey: string; stats: Record<string, number> }
export interface RawPlay { id: string; text: string; type: string; team: string; period: number; clock: string; at: number; seq: number; game: string }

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

export function parsePlay(text: string, type: string, offense: string): ParsedStat[] {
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
        add(out, passer[1], { pass_att: 1, pass_cmp: 1, pass_yd: y, ...(td ? { pass_td: 1 } : {}) });
        carrier = rc[1];
        add(out, rc[1], { rec: 1, rec_tgt: 1, rec_yd: y, ...(td ? { rec_td: 1 } : {}) });
      }
    }
  } else if (isRush) {
    const r = t.match(new RegExp(`^${N} `)); const y = yards(t);
    if (r && y != null) carrier = r[1];
    if (r && y != null) add(out, r[1], { rush_att: 1, rush_yd: y, ...(td ? { rush_td: 1 } : {}) });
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
export function playHits(plays: RawPlay[], index: Map<string, Target[]>): PlayHit[] {
  const hits = new Map<string, PlayHit>();
  for (const p of plays) {
    for (const ps of parsePlay(p.text, p.type, p.team)) {
      for (const tg of index.get(targetKey(p.team, ps.nameKey)) ?? []) {
        const delta = calcPoints(ps.stats, tg.scoring);
        if (Math.abs(delta) < 0.005) continue;
        const id = `${p.game}:${p.id}:${tg.side}:${tg.playerId}`;
        let h = hits.get(id);
        if (!h) { h = { id, at: p.at, seq: p.seq, clock: `Q${p.period} ${p.clock}`, text: cleanText(p.text), side: tg.side, playerId: tg.playerId, name: tg.name, pos: tg.pos, team: tg.team, chips: [] }; hits.set(id, h); }
        const c = h.chips.find(x => x.key === tg.leagueKey);
        if (c) c.delta = Math.round((c.delta + delta) * 100) / 100; else h.chips.push({ key: tg.leagueKey, delta });
      }
    }
  }
  return [...hits.values()].sort((a, b) => b.at - a.at || b.seq - a.seq);
}
export const cleanText = (t: string) => tidy(t).replace(/\s+/g, ' ').replace(/ Penalty on .*$/i, '').slice(0, 140);
