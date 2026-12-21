import { useEffect, useRef, useState } from 'react';
import { addEvents, baselineEvents, diffSnapshots, snapshot, type FeedEvent, type Snap } from './domain/feed';
import { mockFeed } from './mock';
import { MOCK, type Hub } from './state';

const KEY = 'fh.feed.v1';
interface Stored { week: number; snap: Snap | null; events: FeedEvent[] }
const load = (): Stored => {
  try { const v = localStorage.getItem(KEY); if (v) return JSON.parse(v) as Stored; } catch { /* ignore */ }
  return { week: 0, snap: null, events: [] };
};
const save = (s: Stored) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

/**
 * Builds the live feed by comparing each fresh poll with the one before it.
 * Nothing here talks to the network: it only reads what the hub already loaded.
 * If the page was closed or backgrounded, the next poll is compared with the last saved one and
 * shown as "while you were away".
 */
export function useFeed(hub: Hub): FeedEvent[] {
  const [events, setEvents] = useState<FeedEvent[]>(() => (MOCK ? mockFeed() : load().events));
  const snapRef = useRef<Snap | null>(MOCK ? null : load().snap);
  const evRef = useRef(events);
  evRef.current = events;
  const away = useRef(!MOCK && snapRef.current != null);  // cold start with a saved snapshot = we were away
  const hiddenAt = useRef(0);

  useEffect(() => {
    const vis = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 30_000) away.current = true;
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  useEffect(() => {
    if (MOCK || hub.loading || hub.stale || hub.error || !hub.updatedAt || !hub.week) return;
    const next = snapshot(hub.matchups, hub.week, hub.updatedAt);
    const prev = snapRef.current;
    let list = evRef.current;
    if (!prev || prev.week !== next.week || list.length === 0) list = baselineEvents(next); // first look at a week: start from points so far
    if (prev && prev.week === next.week && next.at > prev.at) {
      const fresh = diffSnapshots(prev, next, away.current);
      if (fresh.length) { list = addEvents(list, fresh); }
    }
    away.current = false;
    snapRef.current = next;
    if (list !== evRef.current) setEvents(list);
    save({ week: next.week, snap: next, events: list });
  }, [hub.updatedAt, hub.loading, hub.stale, hub.error, hub.week, hub.matchups]);

  return events;
}
