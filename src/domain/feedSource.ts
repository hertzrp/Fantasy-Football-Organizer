import type { FeedEvent } from './feed';

/** Where the play-by-play stands: `events` is null until something has loaded or been restored from the last visit. */
export interface Plays { week: number; events: FeedEvent[] | null; ambiguous: string[]; fails: number }
export type FeedStatus = 'loading' | 'plays' | 'backup';

export const noPlays = (week: number): Plays => ({ week, events: null, ambiguous: [], fails: 0 });
export const loaded = (week: number, events: FeedEvent[], ambiguous: string[]): Plays => ({ week, events, ambiguous, fails: 0 });
export const failed = (p: Plays, week: number): Plays => (p.week === week ? { ...p, fails: p.fails + 1 } : { ...noPlays(week), fails: 1 });

/**
 * What the feed shows. The points-changes backup appears only when ESPN has actually failed, never while loading.
 * With plays already on screen, one bad poll is ignored; two in a row count as down.
 */
export function feedSource(p: Plays, week: number, changes: FeedEvent[]): { status: FeedStatus; events: FeedEvent[] } {
  const mine = p.week === week ? p : noPlays(week);
  if (mine.fails >= 2 || (mine.fails === 1 && !mine.events)) return { status: 'backup', events: changes };
  if (!mine.events) return { status: 'loading', events: [] };
  const extra = changes.filter(e => mine.ambiguous.includes(e.playerId)); // same-name players can't be told apart in play text
  return { status: 'plays', events: [...mine.events, ...extra].sort((a, b) => b.ts - a.ts) };
}
