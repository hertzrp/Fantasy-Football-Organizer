import type { Game } from '../domain/types';
import { getJson } from './http';
import { cached } from './cache';

/** Live NFL game state per team, from ESPN's public scoreboard (no login, CORS-open). Keyed by Sleeper-style team code. */
export interface ScoreEvent {
  id?: string;
  date: string;
  status: { displayClock: string; period: number; type: { state: 'pre' | 'in' | 'post'; shortDetail: string } };
  competitions: { competitors: { team: { abbreviation: string } }[] }[];
}
const FIX: Record<string, string> = { WSH: 'WAS' };

export function fmtKickoff(iso: string): string {
  const dt = new Date(iso);
  const day = dt.toLocaleDateString(undefined, { weekday: 'short' });
  const time = dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day} ${time}`;
}

export function parseScoreboard(events: ScoreEvent[]): Record<string, Game> {
  const out: Record<string, Game> = {};
  for (const e of events) {
    const s = e.status.type.state;
    const detail = s === 'pre' ? fmtKickoff(e.date)
      : s === 'post' ? 'Final'
      : /half/i.test(e.status.type.shortDetail) ? 'Halftime'
      : `Q${e.status.period} ${e.status.displayClock}`;
    for (const c of e.competitions[0]?.competitors ?? []) {
      const code = FIX[c.team.abbreviation] ?? c.team.abbreviation;
      out[code] = { state: s, detail };
    }
  }
  return out;
}

/** One scoreboard request per 5 s, shared by game state and the play-by-play loader. */
export const loadScoreboard = (week: number): Promise<ScoreEvent[]> => cached(`scoreboard:${week}`, 5000, async () => {
  const j = await getJson<{ events: ScoreEvent[] }>(
    `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?week=${week}&seasontype=2`, 10000, 1, true);
  return j.events ?? [];
});
export const loadGames = async (week: number): Promise<Record<string, Game>> => parseScoreboard(await loadScoreboard(week));
