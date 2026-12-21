import type { MatchupView } from './types';
import type { PlayerDb } from '../providers/sleeper/normalize';
import { nameKey, targetKey, type Target } from './plays';

const ROLES = new Set(['QB', 'RB', 'WR', 'TE', 'K']);

/**
 * Which play lines belong to which of Mac's (and his opponents') starters.
 * One initial plus surname is usually unique on a team. When it is not, ESPN writes two letters ("Bi.Robinson", "Br.Robinson"),
 * so those players are matched on two letters. If even that is not unique, the player is left out and reported as ambiguous:
 * a play is attributed to the right player or to nobody, never guessed.
 */
export function buildPlayIndex(matchups: MatchupView[], db: PlayerDb) {
  const short = new Map<string, number>(), long = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const longKey = (team: string, first2: string, last: string) => targetKey(team, `${first2}|${last}`);
  for (const v of Object.values(db)) {
    if (!ROLES.has(v[1]) || !v[2]) continue;
    bump(short, targetKey(v[2], nameKey(v[0])));
    bump(long, longKey(v[2], v[3] ?? '', nameKey(v[0]).split('|')[1]));
  }
  const index = new Map<string, Target[]>();
  const ambiguous = new Set<string>(), teams = new Set<string>();
  const put = (k: string, t: Target) => index.set(k, [...(index.get(k) ?? []), t]);
  for (const m of matchups) {
    if (m.platform !== 'sleeper' || !m.scoring) continue;
    for (const side of ['me', 'op'] as const) {
      for (const s of (side === 'me' ? m.me : m.opp).starters) {
        const p = s.player;
        if (!p || !ROLES.has(p.pos) || !p.team) continue;
        teams.add(p.team);
        const t: Target = { leagueKey: m.key, side, playerId: p.id, name: p.name, pos: p.pos, team: p.team, scoring: m.scoring };
        const sk = targetKey(p.team, nameKey(p.name));
        const f2 = db[p.id]?.[3] ?? '';
        const lk = longKey(p.team, f2, nameKey(p.name).split('|')[1]);
        if ((short.get(sk) ?? 0) > 1) {
          if (!f2 || (long.get(lk) ?? 0) > 1) { ambiguous.add(p.id); continue; }
          put(lk, t);
        } else {
          put(sk, t);
          if (f2) put(lk, t);                     // ESPN sometimes uses two letters even when one would do
        }
      }
    }
  }
  return { index, ambiguous, teams };
}
