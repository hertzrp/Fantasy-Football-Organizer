// Best ball: nobody sets a lineup. The highest-scoring legal lineup from the whole roster counts.
// Sleeper's matchup feed does not apply this while a week is still being played, so it is worked out here.
const SLOT: Record<string, string[]> = {
  FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'],
  SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'], IDP_FLEX: ['DL', 'LB', 'DB'],
};
const takes = (slot: string, positions: string[]) => positions.some(p => (SLOT[slot] ?? [slot]).includes(p));

/**
 * Fill `slots` with the players worth the most. Players are offered best first; each is kept if the lineup can be
 * reshuffled to make room (augmenting path). That is optimal even with overlapping flex slots and two-position players.
 */
export function bestLineup<T>(slots: string[], pool: T[], value: (t: T) => number, positions: (t: T) => string[]): (T | null)[] {
  const filled: (T | null)[] = slots.map(() => null);
  const place = (t: T, seen: Set<number>): boolean => {
    for (const reshuffle of [false, true]) {
      for (let i = 0; i < slots.length; i++) {
        if (seen.has(i) || !takes(slots[i], positions(t)) || (filled[i] != null) !== reshuffle) continue;
        seen.add(i);
        if (filled[i] == null || place(filled[i] as T, seen)) { filled[i] = t; return true; }
      }
    }
    return false;
  };
  for (const t of [...pool].sort((a, b) => value(b) - value(a))) place(t, new Set());
  return filled;
}
