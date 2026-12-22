import { classify, matchesFor } from '../../domain/eligibility';
import type { BracketMatch, LeagueDecision, MatchupView } from '../../domain/types';
import { getJson } from '../http';
import { loadGames } from '../games';
import { cached } from '../cache';
import { buildMatchup, scoringKey, type Ctx, type PlayerDb } from './normalize';
import type { SLeague, SMatchup, SProjection, SRoster, SState, SStat, SUser } from './types';

const API = 'https://api.sleeper.app/v1';
const API2 = 'https://api.sleeper.com';
const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const STAT_POS = [...POS, 'DL', 'LB', 'DB']; // IDP leagues too

const soft = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/* ---------- players database (about 5 MB once, cached for the day) ---------- */
export async function loadPlayers(): Promise<PlayerDb> {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem('fh.players.v3');
    if (raw) { const c = JSON.parse(raw); if (c.day === day) return c.data as PlayerDb; }
  } catch { /* ignore */ }
  return cached('players', 3600_000, async () => {
    const all = await getJson<Record<string, { first_name?: string; last_name?: string; position?: string; team?: string | null; fantasy_positions?: string[] | null }>>(`${API}/players/nfl`, 60000);
    const out: PlayerDb = {};
    for (const [id, p] of Object.entries(all)) {
      const pos = p.position ?? '?';
      const nm = pos === 'DEF' ? `${id} D/ST` : `${(p.first_name ?? '?')[0]}. ${p.last_name ?? id}`;
      out[id] = [nm, pos, p.team ?? '', (p.first_name ?? '').slice(0, 2).toLowerCase()];
      if (p.fantasy_positions && p.fantasy_positions.join() !== pos) out[id][4] = p.fantasy_positions.join();
    }
    try { localStorage.removeItem('fh.players.v2'); localStorage.setItem('fh.players.v3', JSON.stringify({ day, data: out })); } catch { /* storage full: fine */ }
    return out;
  });
}

/** Current NFL season/week (shared with the ESPN provider). */
export const nflState = () => cached('state', 5000, () => getJson<SState>(`${API}/state/nfl`));

export async function resolveUser(username: string): Promise<{ user_id: string; display_name: string }> {
  return getJson(`${API}/user/${encodeURIComponent(username.trim())}`);
}

export interface SleeperResult {
  season: string; week: number; decisions: LeagueDecision[]; matchups: MatchupView[]; gamesLive: boolean; gamesSoon: boolean;
  /** Last week's games, kept for the live feed until the new week's first kickoff. Absent after that. */
  feed?: { week: number; matchups: MatchupView[] };
}

let lastFull = 0;
let activeIds: string[] = [];
let known: { decisions: LeagueDecision[] } = { decisions: [] };
let lastWeek: { key: string; matchups: MatchupView[] } | null = null;

/** One refresh. Full pass (all leagues, brackets) at most once a minute; live passes only touch leagues that are showing. */
export async function loadSleeper(userId: string, force = false): Promise<SleeperResult> {
  const state = await nflState();
  const players = await loadPlayers();
  /** Game status, projections and live stats for one NFL week. */
  const loadWeek = async (week: number) => {
    const [games, projRaw, statsRaw] = await Promise.all([
      soft(loadGames(week)),
      soft(cached(`proj:${state.season}:${week}`, 600_000, () =>
        getJson<SProjection[]>(`${API2}/projections/nfl/${state.season}/${week}?season_type=regular&${POS.map(p => `position[]=${p}`).join('&')}`, 20000))),
      soft(cached(`stats:${state.season}:${week}`, 4000, () =>
        getJson<SStat[]>(`${API2}/stats/nfl/${state.season}/${week}?season_type=regular&${STAT_POS.map(p => `position[]=${p}`).join('&')}`, 15000, 1, true))),
    ]);
    const stats: Record<string, Record<string, number>> = {};
    for (const x of statsRaw ?? []) if (x.stats) stats[x.player_id] = x.stats;
    return { games, projRaw, stats };
  };
  const current = await loadWeek(state.week);
  let previous: ReturnType<typeof loadWeek> | null = null; // only needed while a week is turning over
  const newWeekStarted = Object.values(current.games ?? {}).some(g => g.state !== 'pre');
  const keepFeed = state.week > 1 && !newWeekStarted;
  const past: MatchupView[] = [];
  const now = Date.now();
  const full = force || known.decisions.length === 0 || now - lastFull > 60_000;

  const leagues = await cached(`leagues:${userId}:${state.season}`, full ? 0 : 3600_000, () =>
    getJson<SLeague[]>(`${API}/user/${userId}/leagues/nfl/${state.season}`));
  const targets = full ? leagues : leagues.filter(l => activeIds.includes(l.league_id));

  const decisions: LeagueDecision[] = full ? [] : known.decisions.filter(d => !activeIds.includes(d.leagueId));
  const matchups: MatchupView[] = [];
  await Promise.all(targets.map(async league => {
    const [rosters, users, mu, winners, losers] = await Promise.all([
      cached(`r:${league.league_id}`, 300_000, () => getJson<SRoster[]>(`${API}/league/${league.league_id}/rosters`)),
      cached(`u:${league.league_id}`, 300_000, () => getJson<SUser[]>(`${API}/league/${league.league_id}/users`)),
      soft(getJson<SMatchup[]>(`${API}/league/${league.league_id}/matchups/${state.week}`, 10000, 1, true)),
      soft(cached(`w:${league.league_id}`, 60_000, () => getJson<BracketMatch[]>(`${API}/league/${league.league_id}/winners_bracket`))),
      soft(cached(`l:${league.league_id}`, 60_000, () => getJson<BracketMatch[]>(`${API}/league/${league.league_id}/losers_bracket`))),
    ]);
    const me = rosters.find(r => r.owner_id === userId) ?? null;
    const mine = me && mu ? mu.find(m => m.roster_id === me.roster_id && m.matchup_id != null) : undefined;
    const dec = classify({
      leagueSeason: league.season, nflSeason: state.season, nflWeek: state.week, status: league.status,
      playoffWeekStart: Number(league.settings?.playoff_week_start ?? 0), myRosterId: me?.roster_id ?? null,
      hasMatchupThisWeek: !!mine, winners, losers,
      // Sleeper league type 3 is guillotine.
      guillotine: Number(league.settings?.type) === 3
        ? { choppedWeek: me?.settings?.eliminated ?? null, hasPlayers: !!me?.players?.length, choppingStarted: Number(league.settings?.last_chopped_leg ?? 0) > 0 }
        : undefined,
    });
    decisions.push({ leagueId: league.league_id, leagueName: league.name.trim(), platform: 'sleeper', visibility: dec.visibility, reason: dec.reason, phase: dec.phase, note: dec.note });
    if (!me) return;
    const shown = dec.visibility === 'SHOW' || dec.visibility === 'SHOW_DIM' || dec.visibility === 'CHECK';
    const held = dec.reason === 'AWAITING_RESULTS';
    const view = async (week: number): Promise<MatchupView | null> => {
      const old = week !== state.week;
      const { games, projRaw, stats } = old ? await (previous ??= loadWeek(week)) : current;
      const entries = old ? await soft(cached(`prev:${league.league_id}:${week}`, 600_000, () => getJson<SMatchup[]>(`${API}/league/${league.league_id}/matchups/${week}`, 10000, 1, true))) : mu;
      if (!entries) return null;
      const key = scoringKey(league);
      const proj: Record<string, number> = {};
      for (const p of projRaw ?? []) { const v = p.stats?.[key]; if (v != null) proj[p.player_id] = v; }
      const ctx: Ctx = { players, games: games ?? {}, proj, now, stats, scoring: league.scoring_settings as Record<string, unknown> };
      const m = buildMatchup(league, me, rosters, users, entries, dec.phase ?? 'PLAYOFF', ctx, !!projRaw);
      return m && old ? { ...m, week } : m;
    };
    if (shown) {
      const m = await view(held ? state.week - 1 : state.week);
      if (m) matchups.push(m);
    }
    // The feed keeps last week's games, including ones just lost, but not consolation games.
    if (keepFeed && full && dec.visibility !== 'HIDE') {
      const start = Number(league.settings?.playoff_week_start ?? 0);
      const round = state.week - start; // last week's playoff round, below 1 in the regular season
      const counted = start <= 0 || round < 1 || matchesFor(me.roster_id, winners ?? []).some(x => x.r === round);
      const m = counted ? await view(state.week - 1) : null;
      if (m) past.push({ ...m, week: state.week - 1 });
    }
  }));
  if (full) { lastFull = now; known = { decisions }; activeIds = decisions.filter(d => d.visibility !== 'OUT' && d.visibility !== 'HIDE').map(d => d.leagueId); }
  const feedKey = `${userId}:${state.week}`;
  if (!keepFeed) lastWeek = null;
  else if (full) lastWeek = { key: feedKey, matchups: past };
  const feed = lastWeek?.key === feedKey && lastWeek.matchups.length ? { week: state.week - 1, matchups: lastWeek.matchups } : undefined;
  const states = Object.values(current.games ?? {}).map(g => g.state);
  return {
    season: state.season, week: state.week, decisions: full ? decisions : [...known.decisions],
    matchups, gamesLive: states.includes('in'), gamesSoon: states.includes('pre'), ...(feed ? { feed } : {}),
  };
}
