import { useEffect, useState } from 'react';
import type { BracketGame, BracketSlot, BracketView } from '../domain/bracket';
import type { MatchupView } from '../domain/types';
import { mockBracket } from '../mock';
import { loadBracket } from '../providers/bracket';
import { MOCK } from '../state';
import { PLATFORM, f2 } from './bits';

function Row({ s, game }: { s: BracketSlot; game: BracketGame }) {
  const shown = s.pts != null && game.state !== 'WAITING' && game.state !== 'UPCOMING';
  return (
    <div className={'brow' + (s.mine ? ' mine' : '') + (s.won ? ' won' : '') + (s.lost ? ' lost' : '') + (s.id == null ? ' tbd' : '')}>
      <span className="bav">{s.avatar ? <img src={s.avatar} alt="" loading="lazy" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} /> : null}<b>{s.id == null ? '?' : s.name.slice(0, 2).toUpperCase()}</b></span>
      <span className="bname">{s.id == null ? s.from ?? 'To be decided' : s.name}</span>
      {s.won && <span className="bwin">ADVANCES</span>}
      <span className="bpts">{shown ? f2(s.pts) : ''}</span>
    </div>
  );
}

function Game({ g }: { g: BracketGame }) {
  return (
    <div className={'bgame ' + g.state.toLowerCase()}>
      <div className="bgh"><span>{g.label} <i>· game {g.id}</i></span>
        {g.state === 'ACTIVE' && <span className="chip live"><span className="dot pulse" />THIS WEEK</span>}
        {g.state === 'DONE' && <span className="chip final">FINAL</span>}
        {g.state === 'UPCOMING' && <span className="chip plain">UP NEXT</span>}
      </div>
      <Row s={g.a} game={g} /><Row s={g.b} game={g} />
    </div>
  );
}

export function Bracket({ m, onBack }: { m: MatchupView; onBack: string }) {
  const [v, setV] = useState<BracketView | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let dead = false;
    const run = () => (MOCK ? Promise.resolve(mockBracket(m)) : loadBracket(m)).then(x => { if (!dead) { setV(x); setErr(false); } }).catch(() => { if (!dead) setErr(true); });
    run();
    const t = setInterval(run, 20_000);
    return () => { dead = true; clearInterval(t); };
  }, [m.key]);
  return (
    <>
      <div className="topbar"><a className="close" href={onBack} aria-label="Back to matchup">✕</a><span>Playoff bracket</span><span /></div>
      <div className="meta"><span className="chip outline">{PLATFORM[m.platform]}</span><span className="league">{m.leagueName}</span></div>
      {v && v.status && <div className="bstatus">{v.status}</div>}
      {!v && !err && <div className="skeleton">{[0, 1, 2].map(i => <div key={i} className="sk" />)}</div>}
      {err && !v && <div className="empty"><h2>Bracket unavailable</h2><p>Couldn't load this league's bracket just now. It will retry on its own.</p></div>}
      {v && v.rounds.length === 0 && <div className="empty"><h2>No bracket yet</h2><p>This league hasn't published a playoff bracket.</p></div>}
      {v && v.rounds.length > 0 && (
        <div className="brk">
          {v.rounds.map(r => (
            <section className="bround" key={r.r}>
              <h2 className="sec">{r.name} <span className="muted">· Week {r.week}</span></h2>
              {r.games.map(g => <Game key={g.id} g={g} />)}
            </section>
          ))}
        </div>
      )}
      <div className="note">Winners bracket only. Your team is always on top and outlined in blue. Points are each team's full lineup score for that week.</div>
    </>
  );
}
