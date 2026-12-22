import { useState } from 'react';
import type { Hub } from '../state';
import type { LeagueDecision, MatchupView } from '../domain/types';
import { ESPN_ENABLED } from '../providers/espn';
import { PLATFORM, TeamHalf, lifeLabel, outcomeText, sideAccent, toPlayLabel } from './bits';

// Live first, then in progress, then not started, and finished games last.
const RANK: Record<MatchupView['lifecycle'], number> = { LIVE: 0, IN_PROGRESS: 1, SCHEDULED: 2, FINAL: 3 };

function Card({ m }: { m: MatchupView }) {
  const { a, b, lead, trail } = sideAccent(m);
  const tint = lead ? 'tint-win' : trail ? 'tint-lose' : 'tint-neu';
  const live = m.lifecycle === 'LIVE';
  return (
    <a className="cardlink" href={`#/m/${encodeURIComponent(m.key)}`}>
      <div className="cardhead">
        <span className="chip outline">{PLATFORM[m.platform]}</span>
        <span className="league">{m.leagueName}</span>
        <span className="chip gold">{m.phase === 'REGULAR' ? 'REG. SEASON' : 'PLAYOFF'}</span>
        <span className={'chip ' + (live ? 'live' : m.lifecycle === 'FINAL' ? 'final' : 'plain')}>{live && <span className="dot pulse" />}{lifeLabel(m)}</span>
      </div>
      <div className={'card ' + tint + (live ? ' islive' : '') + (m.lifecycle === 'FINAL' ? ' isfinal' : '')}>
        <TeamHalf m={m} side={m.me} mirror={false} accent={a} label={toPlayLabel(m, m.me)} />
        <div className="vs">VS</div>
        <TeamHalf m={m} side={m.opp} mirror accent={b} label={toPlayLabel(m, m.opp)} />
      </div>
      <div className="cardfoot">
        <span style={{ color: lead ? 'var(--win)' : trail ? 'var(--lose)' : '#C5CFEF' }}>
          {lead ? '▲ ' : trail ? '▼ ' : ''}{outcomeText(m)}
        </span>
        {m.week && <span className="muted">Week {m.week} · next game when results post</span>}
      </div>
    </a>
  );
}

function ByeCard({ d }: { d: LeagueDecision }) {
  return (
    <div className="bye">
      <span className="chip outline">{d.platform === 'sleeper' ? 'Sleeper' : 'ESPN'}</span>
      <span className="league">{d.leagueName}</span>
      <span className="muted">{d.reason === 'PLAYOFF_BYE' ? 'Bye · still alive' : d.reason === 'GUILLOTINE_ALIVE' ? 'Still alive · guillotine' : d.reason === 'AWAITING_OPPONENT' ? 'Alive · opponent not set' : 'Bye week'}</span>
    </div>
  );
}

export function Home({ hub }: { hub: Hub }) {
  const [filter, setFilter] = useState<'all' | 'live' | 'sleeper' | 'espn'>('all');
  const [outOpen, setOutOpen] = useState(false);
  const [byeOpen, setByeOpen] = useState(false);
  const ms = hub.matchups
    .filter(m => filter === 'all' || (filter === 'live' && m.lifecycle === 'LIVE') || filter === m.platform)
    .sort((x, y) => RANK[x.lifecycle] - RANK[y.lifecycle] || x.leagueName.localeCompare(y.leagueName));
  const winning = hub.matchups.filter(m => m.outcome === 'WINNING' || m.outcome === 'WON').length;
  const losing = hub.matchups.filter(m => m.outcome === 'LOSING' || m.outcome === 'LOST').length;
  const upcoming = hub.matchups.filter(m => m.lifecycle === 'SCHEDULED').length;
  const byes = hub.decisions.filter(d => d.visibility === 'SHOW_DIM');
  const out = hub.decisions.filter(d => d.visibility === 'OUT');
  const check = hub.decisions.filter(d => d.visibility === 'CHECK' && !hub.matchups.some(m => m.leagueId === d.leagueId));
  const shownWeek = hub.matchups.length && hub.matchups.every(m => m.week) ? hub.matchups[0].week! : hub.week;
  const phaseLabel = hub.matchups.some(m => m.phase === 'PLAYOFF') || hub.decisions.some(d => d.phase === 'PLAYOFF' || d.phase === 'BYE') ? 'Fantasy playoffs' : 'Regular season';
  const empty = !hub.loading && hub.matchups.length === 0 && byes.length === 0;

  return (
    <>
      <div className="homebar">
      <div className="head">
        <div><div className="kicker">{hub.week ? phaseLabel : ''}</div><h1>Matchups</h1></div>
      </div>
      <div className="weeknav"><span>{shownWeek ? `Week ${shownWeek}` : ''}</span></div>
      <div className="tiles">
        <div className="tile win"><b>{winning}</b><span>WINNING</span></div>
        <div className="tile lose"><b>{losing}</b><span>LOSING</span></div>
        <div className="tile"><b>{upcoming}</b><span>UPCOMING</span></div>
      </div>
      {hub.espn && hub.espn.state !== 'ok' && hub.espn.state !== 'off' && (
        <div className="espnnote"><span className="chip warn">ESPN</span><span>{hub.espn.message}</span></div>
      )}
      <div className="chips">
        {(['all', 'live', 'sleeper', ...(ESPN_ENABLED ? ['espn'] : [])] as const).map(f => (
          <button key={f} className={'fchip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f as typeof filter)}>
            {f === 'all' ? 'All' : f === 'live' ? 'Live' : f === 'sleeper' ? 'Sleeper' : 'ESPN'}
          </button>
        ))}
      </div>
      </div>

      <div className="cards">
      {hub.loading && hub.matchups.length === 0 && <div className="skeleton">{[0, 1, 2].map(i => <div key={i} className="sk" />)}</div>}
      {ms.map(m => <Card key={m.key} m={m} />)}
      {filter === 'all' && check.map(d => (
        <div className="bye" key={d.leagueId}><span className="chip warn">CHECK</span><span className="league">{d.leagueName}</span><span className="muted">{d.note}</span></div>
      ))}
      </div>
      {empty && <div className="empty"><h2>Season complete</h2><p>No active matchups. Next season's leagues appear here by themselves when they open. Nothing to set up again.</p></div>}

      {filter === 'all' && byes.length > 0 && (
        <div className="outwrap">
          <button className="outstrip" onClick={() => setByeOpen(o => !o)} aria-expanded={byeOpen}>
            <span>Bye week ({byes.length})</span><span className={'caret' + (byeOpen ? ' open' : '')}>▸</span>
          </button>
          {byeOpen && byes.map(d => <ByeCard key={d.leagueId} d={d} />)}
        </div>
      )}
      {out.length > 0 && (
        <div className="outwrap">
          <button className="outstrip" onClick={() => setOutOpen(o => !o)} aria-expanded={outOpen}>
            <span>Out of the playoffs ({out.length})</span><span className={'caret' + (outOpen ? ' open' : '')}>▸</span>
          </button>
          {outOpen && out.map(d => (
            <div className="outrow" key={d.leagueId}><span>{d.leagueName}</span><span className="muted">{d.reason === 'CONSOLATION_ONLY' ? 'Consolation only' : 'Eliminated'}</span></div>
          ))}
        </div>
      )}
      <div className="note">Green and red always mean the current score. The bar is each side's share of the points so far. "proj" is the projected final: finished players count as scored, players still to play count at their projection.</div>
    </>
  );
}
