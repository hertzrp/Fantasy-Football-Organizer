import { describe, expect, it } from 'vitest';
import type { FeedEvent } from './feed';
import { failed, feedSource, loaded, noPlays } from './feedSource';

const ev = (id: string, playerId = id, ts = 1) => ({ id, playerId, ts }) as FeedEvent;
const changes = [ev('summary', 'x', 5)];

describe('feed source', () => {
  it('shows nothing but "loading" before ESPN answers, never the backup summary', () =>
    expect(feedSource(noPlays(15), 15, changes)).toEqual({ status: 'loading', events: [] }));
  it('shows plays saved from the last visit straight away', () =>
    expect(feedSource(loaded(15, [ev('p1')], []), 15, changes).events.map(e => e.id)).toEqual(['p1']));
  it('ignores saved plays from another week', () =>
    expect(feedSource(loaded(14, [ev('old')], []), 15, changes).status).toBe('loading'));
  it('uses the backup when ESPN fails with nothing to show', () =>
    expect(feedSource(failed(noPlays(15), 15), 15, changes)).toEqual({ status: 'backup', events: changes }));
  it('rides out one bad poll, then switches to the backup on the second', () => {
    const once = failed(loaded(15, [ev('p1')], []), 15);
    expect(feedSource(once, 15, changes).status).toBe('plays');
    expect(feedSource(failed(once, 15), 15, changes).status).toBe('backup');
  });
  it('goes back to plays when ESPN recovers', () =>
    expect(feedSource(loaded(15, [ev('p2')], []), 15, changes).status).toBe('plays'));
  it('adds points changes only for players whose name is ambiguous', () =>
    expect(feedSource(loaded(15, [ev('p1')], ['x']), 15, changes).events.map(e => e.id)).toEqual(['summary', 'p1']));
});
