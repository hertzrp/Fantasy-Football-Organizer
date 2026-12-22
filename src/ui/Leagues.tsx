import type { Hub } from '../state';
import { leagueStatus } from '../domain/leagueStatus';

export function Leagues({ hub }: { hub: Hub }) {
  const rows = hub.decisions.map(d => ({ d, s: leagueStatus(d) }))
    .sort((a, b) => a.s.order - b.s.order || a.d.leagueName.localeCompare(b.d.leagueName));
  return (
    <>
      <div className="head"><div><h1>Leagues</h1><div className="kicker">Where your team stands in each league</div></div></div>
      <div className="panel nopad">
        {rows.length === 0 && <div className="pad muted">Nothing loaded yet.</div>}
        {rows.map(({ d, s }) => (
          <div className="diag" key={d.leagueId}>
            <div className="diag-top"><b>{d.leagueName}</b><span className={'chip ' + s.tone}>{s.label}</span></div>
            <div className="muted small">{d.platform === 'sleeper' ? 'Sleeper' : 'ESPN'} · {s.detail}</div>
          </div>
        ))}
      </div>
      <div className="note">If we can't tell whether your team is still playing, the league stays visible.</div>
    </>
  );
}
