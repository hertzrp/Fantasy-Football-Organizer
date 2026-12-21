import type { RawPlay } from '../domain/plays';
import { getJson } from './http';
import { cached } from './cache';
import { loadScoreboard } from './games';

/** ESPN play-by-play, one request per game that has started and involves a team we care about. */
interface Summary { drives?: { previous?: Drive[]; current?: Drive } }
interface Drive { team?: { abbreviation?: string }; plays?: EspnPlay[] }
interface EspnPlay { id: string; sequenceNumber?: string; text?: string; type?: { text?: string }; period?: { number?: number }; clock?: { displayValue?: string }; wallclock?: string; start?: { distance?: number } }
const FIX: Record<string, string> = { WSH: 'WAS' };

export function flattenSummary(game: string, j: Summary): RawPlay[] {
  const drives = [...(j.drives?.previous ?? []), ...(j.drives?.current ? [j.drives.current] : [])];
  const out: RawPlay[] = [];
  for (const d of drives) {
    const ab = d.team?.abbreviation ?? '';
    const team = FIX[ab] ?? ab;
    for (const p of d.plays ?? []) {
      if (!p.text) continue;
      out.push({ id: p.id, text: p.text, type: p.type?.text ?? '', team, period: p.period?.number ?? 0, clock: p.clock?.displayValue ?? '', at: Date.parse(p.wallclock ?? '') || 0, dist: p.start?.distance, seq: Number(p.sequenceNumber) || 0, game });
    }
  }
  return out;
}

const loadGame = (id: string, finished: boolean) =>
  cached(`plays:${id}`, finished ? 30 * 60_000 : 12_000, async () => flattenSummary(id, await getJson<Summary>(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${id}`, 15000, 1, true)));

export async function loadPlays(week: number, teams: Set<string>): Promise<RawPlay[]> {
  const events = await loadScoreboard(week);
  const wanted = events.filter(e => e.id && e.status.type.state !== 'pre' && (e.competitions[0]?.competitors ?? []).some(c => teams.has(FIX[c.team.abbreviation] ?? c.team.abbreviation)));
  const lists = await Promise.all(wanted.map(e => loadGame(e.id as string, e.status.type.state === 'post')));
  return lists.flat();
}
