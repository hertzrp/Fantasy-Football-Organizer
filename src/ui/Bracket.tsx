import { useEffect, useRef, useState } from 'react';
import { currentRound, layoutBracket, type BracketBlock, type BracketGame, type BracketRound, type BracketSlot, type BracketView } from '../domain/bracket';
import type { MatchupView } from '../domain/types';
import { mockBracket } from '../mock';
import { loadBracket } from '../providers/bracket';
import { MOCK } from '../state';
import { PLATFORM, f2 } from './bits';

function Avatar({ s }: { s: BracketSlot }) {
  return (
    <span className="bavwrap">
      <span className="bav">{s.avatar ? <img src={s.avatar} alt="" loading="lazy" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} /> : null}<b>{s.id == null ? '?' : s.name.slice(0, 2).toUpperCase()}</b></span>
      {s.seed ? <span className="bseed">{s.seed}</span> : null}
    </span>
  );
}

function Row({ s, game }: { s: BracketSlot; game: BracketGame | null }) {
  const shown = game != null && s.pts != null && (game.state === 'ACTIVE' || game.state === 'DONE');
  return (
    <div className={'brow' + (s.mine ? ' mine' : '') + (s.won ? ' won' : '') + (s.lost ? ' lost' : '') + (s.id == null ? ' tbd' : '')}>
      <Avatar s={s} />
      <span className="bwho">
        <span className="bname">{s.id == null ? s.from ?? 'TBD' : s.name}</span>
        <span className="bpts">{shown ? f2(s.pts) : ''}</span>
      </span>
    </div>
  );
}

/** This week's game: the same card as in the tree, with a status line. */
function Game({ g, live }: { g: BracketGame; live: boolean }) {
  return (
    <div className={'tcard bgame' + (g.a.mine || g.b.mine ? ' mine' : '')}>
      <div className="bgh"><span>{g.label}</span>
        {g.state === 'ACTIVE' && (live ? <span className="chip live"><span className="dot pulse" />LIVE</span> : <span className="chip plain">IN PROGRESS</span>)}
        {g.state === 'DONE' && <span className="chip final">FINAL</span>}
        {g.state === 'UPCOMING' && <span className="chip plain">UP NEXT</span>}
      </div>
      <Row s={g.a} game={g} /><Row s={g.b} game={g} />
    </div>
  );
}

function Node({ block }: { block: BracketBlock }) {
  const g = block.game;
  return (
    <div className="tslot">
      <div className="tbox">
        {g?.place === 1 && <div className="ttrophy"><span aria-hidden>🏆</span> Championship</div>}
        <div className={'tcard' + (g && (g.a.mine || g.b.mine) || block.bye?.mine ? ' mine' : '')}>
          {g ? <><Row s={g.order[0]} game={g} /><Row s={g.order[1]} game={g} /></>
            : <><Row s={block.bye!} game={null} /><div className="tbye">BYE</div></>}
        </div>
      </div>
    </div>
  );
}

function Tree({ rounds, current }: { rounds: BracketRound[]; current: number }) {
  const { columns, linked, placement } = layoutBracket(rounds);
  const box = useRef<HTMLDivElement>(null);
  // On a phone the tree is wider than the screen: start it at the round being played.
  useEffect(() => {
    const col = box.current?.querySelector('.thead.now')?.parentElement;
    if (box.current && col) box.current.scrollLeft = col.offsetLeft - box.current.offsetLeft;
  }, [current]);
  return (
    <>
      <h2 className="sec">Full bracket</h2>
      <div className="treescroll" ref={box}>
        <div className={'tree' + (linked ? ' linked' : '')}>
          {columns.map((col, i) => (
            <div className="tcol" key={rounds[i].r}>
              <div className={'thead' + (rounds[i].week === current ? ' now' : '')}>{rounds[i].name}<span>Week {rounds[i].week}</span></div>
              <div className="tbody">{col.map((b, k) => <Node key={b.game?.id ?? `bye${k}`} block={b} />)}</div>
            </div>
          ))}
        </div>
      </div>
      {placement.length > 0 && (
        <div className="tplace">
          {placement.map(g => (
            <div key={g.id}><div className="bgh">{g.label} <i>Week {rounds[g.round - 1].week}</i></div>
              <div className="tcard"><Row s={g.a} game={g} /><Row s={g.b} game={g} /></div></div>
          ))}
        </div>
      )}
    </>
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
  }, [m.key, m.me.pts, m.opp.pts]);
  const now = v ? currentRound(v.rounds, v.currentWeek) : null;
  return (
    <>
      <div className="topbar"><a className="close" href={onBack} aria-label="Back to matchup">✕</a><span>Playoff bracket</span><span /></div>
      <div className="meta"><span className="chip outline">{PLATFORM[m.platform]}</span><span className="league">{m.leagueName}</span></div>
      {v && v.status && <div className="bstatus">{v.status}</div>}
      {!v && !err && <div className="skeleton">{[0, 1, 2].map(i => <div key={i} className="sk" />)}</div>}
      {err && !v && <div className="empty"><h2>Bracket unavailable</h2><p>Couldn't load this league's bracket just now. It will retry on its own.</p></div>}
      {v && v.rounds.length === 0 && <div className="empty"><h2>No bracket yet</h2><p>This league hasn't published a playoff bracket.</p></div>}
      {v && now && (
        <>
          <h2 className="sec">{now.week < v.currentWeek ? 'Final results' : now.week > v.currentWeek ? 'First up' : 'This week'} <span className="muted">· {now.name}, week {now.week}</span></h2>
          <div className="bnow">{[...now.games].sort((x, y) => Number(y.a.mine) - Number(x.a.mine)).map(g => <Game key={g.id} g={g} live={v.live} />)}</div>
          <Tree rounds={v.rounds} current={now.week} />
        </>
      )}
      <div className="note">Title bracket and placement games. Your team is outlined in blue. Points are each team's full lineup score for that week.</div>
    </>
  );
}
