import { buildBracket } from './domain/bracket';
import { diffSnapshots, snapshot, type FeedEvent } from './domain/feed';
import type { Game, LeagueDecision, MatchupView, PlayerLine, Side, SlotLine } from './domain/types';
import { lifecycleOf, outcomeOf, projFinal } from './providers/sleeper/normalize';

/** Sample data for previews (?mock=1). Never used for real leagues. */
type Row = [slot: string, name: string, pos: string, team: string, st: 'F' | 'L' | 'U', pts: number, proj: number, detail?: string];
const G = (st: Row[4], d?: string): Game => (st === 'F' ? { state: 'post', detail: 'Final' } : st === 'L' ? { state: 'in', detail: d ?? 'Q3 4:12' } : { state: 'pre', detail: d ?? 'Sun 8:20 PM' });
const pl = (r: Row): PlayerLine => ({ id: r[1], name: r[1], pos: r[2], team: r[3], game: G(r[4], r[7]), pts: r[4] === 'U' ? null : r[5], proj: r[4] === 'F' ? null : r[6] });
function side(id: number, team: string, rec: string, rows: Row[], bench: Row[] = [], ir: Row[] = [], taxi: Row[] = []): Side {
  const starters: SlotLine[] = rows.map(r => ({ slot: r[0], player: pl(r) }));
  const pts = Math.round(starters.reduce((t, s) => t + (s.player?.pts ?? 0), 0) * 100) / 100;
  return {
    rosterId: id, teamName: team, owner: '', avatar: null, record: rec, pts, projFinal: projFinal(starters, true),
    active: starters.filter(s => s.player?.game.state === 'in').length, toPlay: starters.filter(s => s.player?.game.state === 'pre').length, starters,
    bench: bench.map(pl), ir: ir.map(pl), taxi: taxi.map(pl),
  };
}
const mine: Row[] = [
  ['QB', 'R. Calloway', 'QB', 'DAL', 'F', 24.6, 0], ['RB', 'M. Okafor', 'RB', 'SEA', 'L', 14.6, 17.2], ['RB', 'J. Whitlock', 'RB', 'KC', 'F', 11.2, 0],
  ['WR', 'A. Lindqvist', 'WR', 'SF', 'F', 16.9, 0], ['WR', 'C. Ramsey', 'WR', 'MIN', 'L', 8.3, 13.0, 'Q3 9:30'], ['TE', 'P. Holloway', 'TE', 'BAL', 'F', 6.1, 0],
  ['FLEX', 'D. Castillo', 'WR', 'ATL', 'U', 0, 11.2], ['K', 'E. Moreau', 'K', 'PIT', 'F', 7.0, 0], ['DEF', 'DET D/ST', 'DEF', 'DET', 'F', 9.7, 0]];
const theirs: Row[] = [
  ['QB', 'T. Brandt', 'QB', 'MIA', 'L', 24.7, 26.0], ['RB', 'D. Pruitt', 'RB', 'DET', 'F', 14.4, 0], ['RB', 'L. Navarro', 'RB', 'NYJ', 'U', 0, 9.8],
  ['WR', 'K. Mbeki', 'WR', 'LAR', 'F', 12.3, 0], ['WR', 'S. Tavares', 'WR', 'CIN', 'L', 9.8, 14.2, 'Q3 6:48'], ['TE', 'A. Abernathy', 'TE', 'JAX', 'L', 4.7, 8.0, 'Q3 2:05'],
  ['FLEX', 'B. Sorensen', 'RB', 'HOU', 'F', 13.6, 0], ['K', 'V. Daniels', 'K', 'LV', 'F', 6.5, 0], ['DEF', 'PHI D/ST', 'DEF', 'PHI', 'U', 0, 7.0]];
const bench: Row[] = [['BN', 'T. Aldana', 'WR', 'BUF', 'F', 12.1, 0], ['BN', 'R. Kessler', 'RB', 'NE', 'F', 2.4, 0], ['BN', 'H. Ibarra', 'TE', 'DEN', 'U', 0, 6.4], ['BN', 'F. Grayson', 'WR', 'TB', 'L', 5.0, 9.1, 'Q3 2:05']];
const finals = (rows: Row[], k: number): Row[] => rows.map(r => [r[0], r[1], r[2], r[3], 'F', Math.round(r[5] * k * 10) / 10 || 2, 0]);

function mk(id: string, name: string, a: Side, b: Side, phase: MatchupView['phase'] = 'PLAYOFF'): MatchupView {
  const life = lifecycleOf(a, b);
  return { key: `sleeper:${id}`, platform: 'sleeper', leagueId: id, leagueName: name, phase, lifecycle: life, outcome: outcomeOf(life, a.pts, b.pts),
    margin: Math.round(Math.abs(a.pts - b.pts) * 100) / 100, me: a, opp: b, updatedAt: Date.now() };
}
export function mockHub() {
  const matchups = [
    mk('1', 'Lakeshore Dynasty', side(1, 'Stacked Box', '11-3', mine, bench, [['IR', 'W. Yarbrough', 'RB', 'CLE', 'F', 0, 0]], [['TX', 'J. Mercer', 'WR', 'CHI', 'F', 0, 0]]), side(2, 'Fourth & Long', '9-5', theirs, [['BN', 'N. Osei', 'RB', 'CAR', 'F', 0, 0]])),
    mk('2', 'Keeper Kings', side(3, 'Hail Mary Inc.', '8-6', mine.map(r => [r[0], r[1], r[2], r[3], r[4], Math.round(r[5] * 0.65 * 10) / 10, r[6]] as Row)), side(4, 'Waiver Wire Wolves', '10-4', theirs.map(r => [r[0], r[1], r[2], r[3], r[4], Math.round(r[5] * 1.05 * 10) / 10, r[6]] as Row))),
    mk('3', 'Backyard Bowl', side(5, 'Two-Minute Drill', '9-5', mine.map(r => [r[0], r[1], r[2], r[3], 'U', 0, 11] as Row)), side(6, 'Sack Exchange', '11-3', theirs.map(r => [r[0], r[1], r[2], r[3], 'U', 0, 12] as Row))),
    mk('4', 'Pigskin Pact', side(7, 'Trench Warfare', '12-2', finals(mine, 1.35)), side(8, 'Audible Army', '7-7', finals(theirs, 1.1))),
  ];
  const decisions: LeagueDecision[] = [
    ...matchups.map(m => ({ leagueId: m.leagueId, leagueName: m.leagueName, platform: 'sleeper' as const, visibility: 'SHOW' as const, reason: 'ACTIVE_MATCHUP' as const, phase: m.phase, note: 'Playoff round 1.' })),
    { leagueId: '5', leagueName: 'Gridlock Gang', platform: 'sleeper', visibility: 'SHOW_DIM', reason: 'PLAYOFF_BYE', phase: 'BYE', note: 'Bye in round 1; still alive.' },
    { leagueId: '6', leagueName: 'Draft Day Dreams', platform: 'sleeper', visibility: 'OUT', reason: 'ELIMINATED', phase: null, note: 'Lost in the title bracket.' },
    { leagueId: '7', leagueName: 'Toilet Bowl Classic', platform: 'sleeper', visibility: 'OUT', reason: 'CONSOLATION_ONLY', phase: null, note: 'Consolation bracket only.' },
    { leagueId: '8', leagueName: 'Old Crew 2025', platform: 'sleeper', visibility: 'HIDE', reason: 'PRIOR_SEASON', phase: null, note: 'League is from 2025.' },
  ];
  return { matchups, decisions, week: 15, season: '2026', updatedAt: Date.now(), loading: false, error: null, stale: false };
}

/** Sample feed for ?mock=1: runs the real diff engine over a few nudged copies of the sample hub. */
export function mockFeed(): FeedEvent[] {
  const base = mockHub();
  const now = Date.now();
  const rounds: [number, 'me' | 'op', number, number][][] = [
    [[0, 'me', 2, 1.4], [1, 'me', 2, 1.4], [2, 'op', 1, -0.5]],
    [[0, 'op', 3, 6.0], [3, 'op', 0, 0.8]],
    [[1, 'me', 4, -2.0], [0, 'me', 0, 0.4], [1, 'op', 2, 2.5]],
    [[2, 'me', 3, 3.2], [0, 'op', 1, 1.0]],
  ];
  const cur = structuredClone(base.matchups);
  let prev = snapshot(cur, base.week, now - rounds.length * 90_000);
  let all: FeedEvent[] = [];
  rounds.forEach((r, i) => {
    for (const [mi, who, si, d] of r) {
      const side = who === 'me' ? cur[mi].me : cur[mi].opp;
      const pl = side.starters[si]?.player;
      if (!pl) continue;
      const st = pl.stats ?? {};
      pl.stats = d < 0 ? { ...st, fum_lost: (st.fum_lost ?? 0) + 1 } : d >= 6 ? { ...st, rec: (st.rec ?? 0) + 1, rec_yd: (st.rec_yd ?? 0) + 34, rec_td: (st.rec_td ?? 0) + 1 } : { ...st, rec: (st.rec ?? 0) + 1, rec_yd: (st.rec_yd ?? 0) + Math.round(d * 10) };
      pl.pts = Math.round(((pl.pts ?? 0) + d) * 100) / 100;
      side.pts = Math.round((side.pts + d) * 100) / 100;
    }
    const next = snapshot(cur, base.week, now - (rounds.length - 1 - i) * 90_000);
    all = [...diffSnapshots(prev, next, false), ...all];
    prev = next;
  });
  const LINES = ['J.Love pass short left to C.Brooks for 11 yards, TOUCHDOWN.', 'M.Willis pass deep middle to K.Coleman to GB 22 for 38 yards (J.Rodriguez).', 'J.Jacobs up the middle to MIA 37 for 2 yards (Z.Anderson; C.Robinson).', 'T.Smack 42 yard field goal is GOOD, Center-M.Orzech.', 'M.Willis pass short right to D.Pruitt to DET 40 for 9 yards (K.Cooper).'];
  return all.map((e, i) => ({ ...e, play: true, text: LINES[i % LINES.length], clock: `Q${1 + (i % 4)} ${10 - i}:${12 + i}` }));
}

export function mockBracket(m: { key: string; leagueName: string; me: { rosterId: number } }): import('./domain/bracket').BracketView {
  const names = ['hailmarymike', 'waiverwolf22', 'stackedbox', 'fourthandlong', 'trenchwarfare', 'audiblearmy15'];
  const teams = Object.fromEntries(names.map((n, i) => [i + 1, { name: n, avatar: null }]));
  const me = m.me.rosterId in teams ? m.me.rosterId : 2;
  // Put my team in the 2nd seed's spot; the other five fill the rest.
  const ids = [1, 2, 3, 4, 5, 6].filter(i => i !== me);
  const [s1, s3, s4, s5, s6] = ids;
  const matches = [
    { m: 1, r: 1, t1: s4, t2: s5, w: null, l: null },
    { m: 2, r: 1, t1: s3, t2: s6, w: null, l: null },
    { m: 3, r: 2, t1: s1, t2: null, t2_from: { w: 1 }, w: null, l: null },
    { m: 4, r: 2, t1: me, t2: null, t2_from: { w: 2 }, w: null, l: null },
    { m: 5, r: 2, p: 5, t1: null, t1_from: { l: 1 }, t2: null, t2_from: { l: 2 }, w: null, l: null },
    { m: 6, r: 3, p: 1, t1: null, t1_from: { w: 3 }, t2: null, t2_from: { w: 4 }, w: null, l: null },
    { m: 7, r: 3, p: 3, t1: null, t1_from: { l: 3 }, t2: null, t2_from: { l: 4 }, w: null, l: null },
  ];
  const seeds = { [s1]: 1, [me]: 2, [s3]: 3, [s4]: 4, [s5]: 5, [s6]: 6 };
  const points = { 15: { [s4]: 95.64, [s5]: 97.68, [s3]: 119.58, [s6]: 132.54 } };
  const { rounds, status } = buildBracket({ matches, teams, points, seeds, startWeek: 15, currentWeek: 15, myId: me });
  return { key: m.key, leagueName: m.leagueName, platform: 'sleeper', rounds, status, currentWeek: 15, live: true, updatedAt: Date.now() };
}
