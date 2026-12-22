import type { Game, MatchupView, Phase, PlayerLine, Side, SlotLine } from '../../domain/types';
import { lifecycleOf, outcomeOf, projFinal, sumStarters } from '../sleeper/normalize';
import { BENCH_SLOT, IR_SLOT, POSITION, PRO_TEAM, SLOT, SLOT_ORDER } from './maps';
import type { EEntry, ELeague, ESchedule, ESide, ETeam } from './types';

const NO_GAME: Game = { state: 'none', detail: '' };
const r2 = (n: number) => Math.round(n * 100) / 100;

export function teamName(t: ETeam): string {
  return (t.name ?? `${t.location ?? ''} ${t.nickname ?? ''}`).trim() || `Team ${t.id}`;
}

export function lineOf(e: EEntry, period: number, games: Record<string, Game>): PlayerLine {
  const pl = e.playerPoolEntry?.player;
  const pos = POSITION[pl?.defaultPositionId ?? -1] ?? '?';
  const team = PRO_TEAM[pl?.proTeamId ?? -1] ?? '';
  const game = games[team] ?? NO_GAME;
  const projStat = pl?.stats?.find(s => s.statSourceId === 1 && s.statSplitTypeId === 1 && s.scoringPeriodId === period);
  const raw = e.playerPoolEntry?.appliedStatTotal;
  return {
    id: String(pl?.id ?? e.playerId ?? '?'), name: pl?.fullName ?? 'Unknown', pos, team, game,
    pts: game.state === 'pre' || raw == null ? null : r2(raw),
    proj: projStat?.appliedTotal != null ? r2(projStat.appliedTotal) : null,
  };
}

export function buildEspnSide(team: ETeam, side: ESide, period: number, games: Record<string, Game>): Side {
  const entries = side.rosterForCurrentScoringPeriod?.entries ?? team.roster?.entries ?? [];
  const starters: SlotLine[] = entries
    .filter(e => e.lineupSlotId !== BENCH_SLOT && e.lineupSlotId !== IR_SLOT)
    .sort((a, b) => SLOT_ORDER.indexOf(a.lineupSlotId) - SLOT_ORDER.indexOf(b.lineupSlotId))
    .map(e => ({ slot: SLOT[e.lineupSlotId] ?? 'FLEX', player: lineOf(e, period, games) }));
  const mk = (slot: number) => entries.filter(e => e.lineupSlotId === slot).map(e => lineOf(e, period, games));
  const o = team.record?.overall ?? {};
  const rec = o.ties ? `${o.wins ?? 0}-${o.losses ?? 0}-${o.ties}` : `${o.wins ?? 0}-${o.losses ?? 0}`;
  return {
    rosterId: team.id, teamName: teamName(team), owner: '', avatar: team.logo ?? null, record: rec,
    pts: r2(sumStarters(starters, side.totalPoints ?? 0)),
    projFinal: projFinal(starters, starters.some(s => s.player?.proj != null)),
    active: starters.filter(s => s.player?.game.state === 'in').length,
    toPlay: starters.filter(s => s.player?.game.state === 'pre').length,
    starters, bench: mk(BENCH_SLOT), ir: mk(IR_SLOT), taxi: [],
  };
}

export function buildEspnMatchup(league: ELeague, entry: ESchedule, teamId: number, phase: Phase, games: Record<string, Game>, now: number): MatchupView | null {
  const mine = entry.home?.teamId === teamId ? entry.home : entry.away;
  const theirs = entry.home?.teamId === teamId ? entry.away : entry.home;
  const myTeam = league.teams?.find(t => t.id === teamId);
  const oppTeam = league.teams?.find(t => t.id === theirs?.teamId);
  if (!mine || !theirs || !myTeam || !oppTeam) return null;
  const a = buildEspnSide(myTeam, mine, league.scoringPeriodId, games);
  const b = buildEspnSide(oppTeam, theirs, league.scoringPeriodId, games);
  const life = lifecycleOf(a, b);
  const id = String(league.id);
  return {
    key: `espn:${id}`, platform: 'espn', leagueId: id, leagueName: (league.settings?.name ?? `League ${id}`).trim(),
    phase, lifecycle: life, outcome: outcomeOf(life, a.pts, b.pts), margin: r2(Math.abs(a.pts - b.pts)), me: a, opp: b, updatedAt: now,
  };
}
