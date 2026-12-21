import { useEffect, useMemo, useRef, useState } from 'react';
import { addEvents, baselineEvents, diffSnapshots, snapshot, type FeedEvent, type Snap } from './domain/feed';
import { buildPlayIndex } from './domain/playIndex';
import { playHits } from './domain/plays';
import { mockFeed } from './mock';
import { loadPlays } from './providers/plays';
import { loadPlayers } from './providers/sleeper/sleeper';
import { MOCK, type Hub } from './state';

const KEY = 'fh.feed.v1';
interface Stored { week: number; snap: Snap | null; events: FeedEvent[] }
const load = (): Stored => {
  try { const v = localStorage.getItem(KEY); if (v) return JSON.parse(v) as Stored; } catch { /* ignore */ }
  return { week: 0, snap: null, events: [] };
};
const save = (s: Stored) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

/**
 * The feed has two sources.
 *  1. Play-by-play from ESPN, matched to Mac's starters by name and team. Complete from kickoff whether or not the app was open.
 *  2. Points changes between polls, used only for players whose name is ambiguous on their team (two "B. Robinson"s on one roster),
 *     and for everybody if play-by-play cannot be loaded.
 */
export function useFeed(hub: Hub): FeedEvent[] {
  const [diffEvents, setDiff] = useState<FeedEvent[]>(() => (MOCK ? mockFeed() : load().events));
  const snapRef = useRef<Snap | null>(MOCK ? null : load().snap);
  const evRef = useRef(diffEvents);
  evRef.current = diffEvents;
  const away = useRef(!MOCK && snapRef.current != null);
  const hiddenAt = useRef(0);
  const [plays, setPlays] = useState<{ ok: boolean; events: FeedEvent[]; ambiguous: Set<string> }>({ ok: false, events: [], ambiguous: new Set() });

  useEffect(() => {
    const vis = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 30_000) away.current = true;
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  // Source 2: change tracking between polls.
  useEffect(() => {
    if (MOCK || hub.loading || hub.stale || hub.error || !hub.updatedAt || !hub.week) return;
    const next = snapshot(hub.matchups, hub.week, hub.updatedAt);
    const prev = snapRef.current;
    let list = evRef.current;
    if (!prev || prev.week !== next.week || list.length === 0) list = baselineEvents(next);
    if (prev && prev.week === next.week && next.at > prev.at) {
      const fresh = diffSnapshots(prev, next, away.current);
      if (fresh.length) list = addEvents(list, fresh);
    }
    away.current = false;
    snapRef.current = next;
    if (list !== evRef.current) setDiff(list);
    save({ week: next.week, snap: next, events: list });
  }, [hub.updatedAt, hub.loading, hub.stale, hub.error, hub.week, hub.matchups]);

  // Source 1: play-by-play.
  useEffect(() => {
    if (MOCK || hub.loading || hub.stale || hub.error || !hub.updatedAt || !hub.week) return;
    let dead = false;
    (async () => {
      try {
        const db = await loadPlayers();
        const { index, ambiguous, teams } = buildPlayIndex(hub.matchups, db);
        const raw = await loadPlays(hub.week, teams);
        const events: FeedEvent[] = playHits(raw, index).map(h => ({
          id: h.id, ts: h.at, clock: h.clock, side: h.side, playerId: h.playerId, name: h.name, pos: h.pos, team: h.team,
          text: h.text, chips: h.chips.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)), top: h.chips.reduce((t, c) => (Math.abs(c.delta) > Math.abs(t) ? c.delta : t), 0), tag: '', away: false, play: true,
        }));
        if (!dead) setPlays({ ok: true, events, ambiguous });
      } catch {
        if (!dead) setPlays(p => (p.ok ? p : { ok: false, events: [], ambiguous: new Set() }));   // keep the last good plays on a bad poll
      }
    })();
    return () => { dead = true; };
  }, [hub.updatedAt, hub.loading, hub.stale, hub.error, hub.week, hub.matchups]);

  return useMemo(() => {
    if (MOCK || !plays.ok) return diffEvents;
    return [...plays.events, ...diffEvents.filter(e => plays.ambiguous.has(e.playerId))].sort((a, b) => b.ts - a.ts);
  }, [plays, diffEvents]);
}
