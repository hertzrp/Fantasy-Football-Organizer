import type { LeagueDecision, MatchupView } from '../../domain/types';
import { cached } from '../cache';
import { loadGames } from '../games';
import { nflState } from '../sleeper/sleeper';
import { classifyEspn } from './eligibility';
import { WORKER_URL } from './index';
import { buildEspnMatchup } from './normalize';
import type { EMine, ELeague, EspnStatus } from './types';

export interface EspnResult { status: EspnStatus; decisions: LeagueDecision[]; matchups: MatchupView[] }
export const VIEWS = 'mTeam,mRoster,mMatchup,mMatchupScore,mSettings';

export class WorkerError extends Error { constructor(public code: string) { super(code); } }

export async function worker<T>(path: string): Promise<T> {
  let r: Response;
  try { r = await fetch(WORKER_URL + path, { cache: 'no-store' }); } catch { throw new WorkerError('network'); }
  if (!r.ok) {
    let code = 'network';
    try { code = ((await r.json()) as { error?: string }).error ?? code; } catch { /* keep default */ }
    throw new WorkerError(code);
  }
  return (await r.json()) as T;
}

export function statusFor(code: string): EspnStatus {
  switch (code) {
    case 'not_connected': return { state: 'not_connected', message: 'ESPN is not connected yet. Finish the one-time setup on a computer.', leagues: 0 };
    case 'auth': return { state: 'needs_signin', message: 'ESPN signed you out. Sign in to ESPN once on your computer and scores resume.', leagues: 0 };
    case 'missing_secrets': return { state: 'error', message: 'The ESPN server is not set up yet.', leagues: 0 };
    default: return { state: 'error', message: 'Could not reach ESPN right now. Showing the last scores.', leagues: 0 };
  }
}

export async function loadEspn(): Promise<EspnResult> {
  const now = Date.now();
  try {
    const [state, mine] = await Promise.all([
      nflState(),
      cached('espn:leagues', 600_000, () => worker<{ leagues: EMine[] }>('/espn/leagues')),
    ]);
    const games = await loadGames(state.week).catch(() => ({}));
    const decisions: LeagueDecision[] = [], matchups: MatchupView[] = [];
    let failed = 0, authFail = false;
    await Promise.all(mine.leagues.filter(l => String(l.season) === state.season).map(async l => {
      try {
        const lg = await worker<ELeague>(`/espn/league/${l.leagueId}?season=${l.season}&views=${VIEWS}`);
        const { decision, entry } = classifyEspn(lg, l.teamId, state.season);
        const name = (lg.settings?.name ?? `League ${l.leagueId}`).trim();
        decisions.push({ leagueId: l.leagueId, leagueName: name, platform: 'espn', visibility: decision.visibility, reason: decision.reason, phase: decision.phase, note: decision.note });
        if (entry && (decision.visibility === 'SHOW' || decision.visibility === 'CHECK')) {
          const m = buildEspnMatchup(lg, entry, l.teamId, decision.phase ?? 'PLAYOFF', games, now);
          if (m) matchups.push(m);
        }
      } catch (e) { failed++; if (e instanceof WorkerError && e.code === 'auth') authFail = true; }
    }));
    if (authFail) return { ...{ decisions, matchups }, status: statusFor('auth') };
    if (failed && matchups.length === 0 && decisions.length === 0) return { decisions, matchups, status: statusFor('network') };
    return { decisions, matchups, status: { state: 'ok', message: failed ? `${failed} league(s) could not be read just now.` : 'Connected', leagues: mine.leagues.length } };
  } catch (e) {
    return { decisions: [], matchups: [], status: statusFor(e instanceof WorkerError ? e.code : 'network') };
  }
}
