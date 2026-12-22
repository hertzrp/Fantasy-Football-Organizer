import { useCallback, useEffect, useRef, useState } from 'react';
import type { LeagueDecision, MatchupView } from './domain/types';
import { loadSleeper, resolveUser } from './providers/sleeper/sleeper';
import { mockHub } from './mock';
import { ESPN_ENABLED } from './providers/espn';
import { loadEspn } from './providers/espn/espn';
import type { EspnStatus } from './providers/espn/types';

export const MOCK = new URLSearchParams(location.search).has('mock');

export interface Hub {
  matchups: MatchupView[]; decisions: LeagueDecision[]; week: number; season: string;
  updatedAt: number; loading: boolean; error: string | null; stale: boolean;
  espn?: EspnStatus;
  feed?: { week: number; matchups: MatchupView[] };
}

/** What the feed looks at: last week's games until the new week kicks off, otherwise the current ones. */
export const feedHub = (h: Hub): Hub => (h.feed ? { ...h, week: h.feed.week, matchups: h.feed.matchups } : h);
const EMPTY: Hub = { matchups: [], decisions: [], week: 0, season: '', updatedAt: 0, loading: true, error: null, stale: false };
const CACHE = 'fh.cache.v1';
const USER = 'fh.user.v1';

export const getSavedUser = (): { username: string; userId: string } | null => {
  try { const v = localStorage.getItem(USER); return v ? JSON.parse(v) : null; } catch { return null; }
};
export async function saveUser(username: string) {
  const u = await resolveUser(username);
  localStorage.setItem(USER, JSON.stringify({ username: u.display_name || username, userId: u.user_id }));
  localStorage.removeItem(CACHE);
}
export function clearUser() { localStorage.removeItem(USER); localStorage.removeItem(CACHE); }

/** Adaptive polling: 12 s while a game is on, 60 s on game days, 5 min otherwise; paused when the tab is hidden. */
export function useHub(userId: string | null) {
  const [hub, setHub] = useState<Hub>(() => {
    if (MOCK) return mockHub();
    try { const c = localStorage.getItem(CACHE); if (c) return { ...JSON.parse(c), loading: true, stale: true }; } catch { /* ignore */ }
    return EMPTY;
  });
  const hubRef = useRef(hub);
  hubRef.current = hub;
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);

  const refresh = useCallback(async (force = false) => {
    if (!userId || busy.current) return 60_000;
    busy.current = true;
    let next = 60_000;
    try {
      // Sleeper and ESPN load side by side; ESPN trouble never blocks or breaks Sleeper.
      const [r, e] = await Promise.all([loadSleeper(userId, force), ESPN_ENABLED ? loadEspn() : Promise.resolve(null)]);
      const prev = hubRef.current;
      // If ESPN is unhappy, keep its last good cards on screen instead of dropping them.
      const keepEspn = e != null && e.status.state !== 'ok';
      const espnMatchups = e == null ? [] : keepEspn ? prev.matchups.filter(m => m.platform === 'espn') : e.matchups;
      const espnDecisions = e == null ? [] : keepEspn ? prev.decisions.filter(d => d.platform === 'espn') : e.decisions;
      const h: Hub = {
        matchups: [...r.matchups, ...espnMatchups], decisions: [...r.decisions, ...espnDecisions], week: r.week, season: r.season,
        updatedAt: Date.now(), loading: false, error: null, stale: false, espn: e?.status, feed: r.feed,
      };
      setHub(h);
      try { localStorage.setItem(CACHE, JSON.stringify({ ...h, loading: false })); } catch { /* ignore */ }
      next = r.gamesLive ? 12_000 : r.gamesSoon ? 60_000 : 300_000;
    } catch (e) {
      // Keep the last good data on screen; just say it is stale.
      setHub(p => ({ ...p, loading: false, stale: true, error: e instanceof Error ? e.message : 'Network problem' }));
      next = 20_000;
    } finally { busy.current = false; }
    return next;
  }, [userId]);

  useEffect(() => {
    if (!userId || MOCK) return;
    let dead = false;
    const loop = async (force: boolean) => {
      const wait = await refresh(force);
      if (!dead) timer.current = window.setTimeout(() => { if (!document.hidden) void loop(false); else timer.current = window.setTimeout(() => void loop(false), 5000); }, wait);
    };
    void loop(true);
    const vis = () => { if (!document.hidden) { window.clearTimeout(timer.current); void loop(false); } };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; window.clearTimeout(timer.current); document.removeEventListener('visibilitychange', vis); };
  }, [userId, refresh]);

  return { hub, refresh };
}
