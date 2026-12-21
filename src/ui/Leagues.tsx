import type { Hub } from '../state';
const LABEL: Record<string, string> = { SHOW: 'Shown', SHOW_DIM: 'Shown, dimmed', OUT: 'Out strip', HIDE: 'Hidden', CHECK: 'Shown + Check' };
const TONE: Record<string, string> = { SHOW: 'live', SHOW_DIM: 'plain', OUT: 'plain', HIDE: 'dim', CHECK: 'warn' };

export function Leagues({ hub }: { hub: Hub }) {
  const order = ['CHECK', 'SHOW', 'SHOW_DIM', 'OUT', 'HIDE'];
  const rows = [...hub.decisions].sort((a, b) => order.indexOf(a.visibility) - order.indexOf(b.visibility) || a.leagueName.localeCompare(b.leagueName));
  return (
    <>
      <div className="head"><div><h1>Leagues</h1><div className="kicker">Why each league is shown or hidden</div></div></div>
      <div className="panel nopad">
        {rows.length === 0 && <div className="pad muted">Nothing loaded yet.</div>}
        {rows.map(d => (
          <div className="diag" key={d.leagueId}>
            <div className="diag-top"><b>{d.leagueName}</b><span className={'chip ' + TONE[d.visibility]}>{LABEL[d.visibility]}</span></div>
            <div className="muted small">{d.platform === 'sleeper' ? 'Sleeper' : 'ESPN'} · <code>{d.reason}</code> · {d.note}</div>
          </div>
        ))}
      </div>
      <div className="note">When the page cannot tell, it shows the league with a Check badge instead of hiding it, so a live team can never quietly disappear.</div>
    </>
  );
}
