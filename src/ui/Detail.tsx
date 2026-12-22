import { useState } from 'react';
import { breakdown, statLine } from '../domain/statBreakdown';
import type { MatchupView, PlayerLine, Side } from '../domain/types';
import { POS_COLOR, TeamHalf, f2, outcomeText, sideAccent, slotLabel, toPlayLabel, PLATFORM } from './bits';

function Info({ p }: { p: PlayerLine | null }) {
  if (!p) return <div className="pinfo" />;
  const live = p.game.state === 'in';
  const text = p.game.state === 'post' ? 'Final' : p.game.state === 'none' ? (p.team ? 'No game' : '') : p.game.detail;
  return <div className="pinfo" style={{ color: live ? '#38BDF8' : '#9AA7CC' }}>{live && <span className="dot pulse sm" />}{text}</div>;
}
function Block({ p, right, tap }: { p: PlayerLine | null; right: boolean; tap?: () => void }) {
  return (
    <div className={'pblock' + (right ? ' right' : '') + (tap ? ' tap' : '')} onClick={tap}>
      {p && tap ? <button type="button" className="pname">{p.name}</button> : <div className="pname">{p ? p.name : '—'}</div>}
      {p && <div className="ppos"><span style={{ color: POS_COLOR[p.pos] ?? '#9AA7CC' }}>{p.pos}</span> {p.team && `• ${p.team}`}</div>}
      <Info p={p} />
    </div>
  );
}
function Pts({ p, align, tap }: { p: PlayerLine | null; align: 'left' | 'right'; tap?: () => void }) {
  const waiting = !p || p.game.state === 'pre';
  const showProj = p && (p.game.state === 'pre' || p.game.state === 'in') && p.proj != null;
  return (
    <div className={'ppts' + (tap ? ' tap' : '')} style={{ textAlign: align }} onClick={tap}>
      <div className="pv" style={{ color: waiting ? '#7C89B0' : '#fff' }}>{waiting ? '—' : f2(p?.pts ?? 0)}</div>
      <div className="pp">{showProj ? f2(p!.proj) : ''}</div>
    </div>
  );
}
function Stats({ p, scoring }: { p: PlayerLine; scoring: Record<string, number> }) {
  const rows = p.stats ? breakdown(p.stats, scoring, p.pts ?? 0) : [];
  const line = p.stats ? statLine(p.stats) : '';
  return (
    <div className="pstats">
      <div className="pstats-head"><b>{p.name}</b><b>{f2(p.pts ?? 0)} pts</b></div>
      {line && <div className="pstats-line">{line}</div>}
      {rows.map(r => (
        <div className="pstats-row" key={r.key}>
          <span>{r.label}</span><i>{r.count || ''}</i>
          <b style={{ color: r.points < 0 ? 'var(--lose)' : 'var(--win)' }}>{r.points > 0 ? '+' : '−'}{f2(Math.abs(r.points))}</b>
        </div>
      ))}
      {rows.length === 0 && <div className="pstats-line">{p.game.state === 'pre' ? 'No stats yet. His game has not started.' : 'Nothing that scores points so far.'}</div>}
    </div>
  );
}
/** Which player's breakdown is showing, shared by every row so only one is open. */
interface Opener { open: string; toggle: (id: string) => void; scoring?: Record<string, number> }
function Row({ slot, a, b, o }: { slot: string; a: PlayerLine | null; b: PlayerLine | null; o: Opener }) {
  const live = a?.game.state === 'in' || b?.game.state === 'in';
  const bg = live ? `linear-gradient(90deg, rgba(56,189,248,${a?.game.state === 'in' ? 0.1 : 0}) 0%, transparent 40%, transparent 60%, rgba(56,189,248,${b?.game.state === 'in' ? 0.1 : 0}) 100%)` : undefined;
  const tap = (p: PlayerLine | null) => (p && o.scoring ? () => o.toggle(p.id) : undefined);
  const shown = [a, b].find(p => p && p.id === o.open);
  return (
    <>
      <div className="prow" style={{ background: bg }}>
        <Block p={a} right={false} tap={tap(a)} /><Pts p={a} align="right" tap={tap(a)} />
        <div className="slot" style={{ color: POS_COLOR[slot] ?? '#9AA7CC' }}>{slotLabel(slot)}</div>
        <Pts p={b} align="left" tap={tap(b)} /><Block p={b} right tap={tap(b)} />
      </div>
      {shown && o.scoring && <Stats p={shown} scoring={o.scoring} />}
    </>
  );
}
function Section({ title, a, b, slot, o }: { title: string; a: (PlayerLine | null)[]; b: (PlayerLine | null)[]; slot: string; o: Opener }) {
  const n = Math.max(a.length, b.length);
  if (n === 0) return null;
  return (<><h2 className="sec">{title}</h2>{Array.from({ length: n }, (_, i) => <Row key={i} slot={slot} a={a[i] ?? null} b={b[i] ?? null} o={o} />)}</>);
}
const names = (s: Side, state: 'in' | 'pre') => s.starters.filter(x => x.player?.game.state === state).map(x => x.player!.pos).join(', ');

export function Detail({ m }: { m: MatchupView }) {
  const [open, setOpen] = useState('');
  const o: Opener = { open, toggle: id => setOpen(x => (x === id ? '' : id)), scoring: m.scoring };
  const { a, b, lead, trail } = sideAccent(m);
  const tint = lead ? 'tint-win' : trail ? 'tint-lose' : 'tint-neu';
  const n = Math.max(m.me.starters.length, m.opp.starters.length);
  return (
    <>
      <div className="topbar"><a className="close" href="#/" aria-label="Back to matchups">✕</a><span>Week matchup</span><span /></div>
      <div className="meta">
        <span className="chip outline">{PLATFORM[m.platform]}</span><span className="league">{m.leagueName}</span>
        <span className="chip gold">{m.phase === 'REGULAR' ? 'REG. SEASON' : 'PLAYOFF'}</span>
        {m.lifecycle === 'LIVE' && <span className="chip live"><span className="dot pulse" />LIVE</span>}
        {m.lifecycle === 'FINAL' && <span className="chip final">FINAL</span>}
      </div>
      <div className={'card ' + tint}>
        <TeamHalf m={m} side={m.me} mirror={false} accent={a} label={toPlayLabel(m, m.me)} />
        <div className="vs">VS</div>
        <TeamHalf m={m} side={m.opp} mirror accent={b} label={toPlayLabel(m, m.opp)} />
      </div>
      <div className="outline-line" style={{ color: lead ? 'var(--win)' : trail ? 'var(--lose)' : '#C5CFEF' }}>{lead ? '▲ ' : trail ? '▼ ' : ''}{outcomeText(m)}</div>
      {m.phase === 'PLAYOFF' && <a className="btn bracketbtn" href={`#/b/${encodeURIComponent(m.key)}`}>View playoff bracket ›</a>}
      <div className="yet">
        <div><div>active ({m.me.active})</div><div className="c">{names(m.me, 'in')}</div><div>to play ({m.me.toPlay})</div><div className="c">{names(m.me, 'pre')}</div></div>
          <div style={{ textAlign: 'right' }}><div>active ({m.opp.active})</div><div className="c">{names(m.opp, 'in')}</div><div>to play ({m.opp.toPlay})</div><div className="c">{names(m.opp, 'pre')}</div></div>
      </div>
      <h2 className="sec">Starters</h2>
      {Array.from({ length: n }, (_, i) => (
        <Row key={i} slot={m.me.starters[i]?.slot ?? m.opp.starters[i]?.slot ?? ''} a={m.me.starters[i]?.player ?? null} b={m.opp.starters[i]?.player ?? null} o={o} />
      ))}
      <Section title="Bench" slot="BN" a={m.me.bench} b={m.opp.bench} o={o} />
      <Section title="Injured Reserve" slot="IR" a={m.me.ir} b={m.opp.ir} o={o} />
      <Section title="Taxi Squad" slot="TX" a={m.me.taxi} b={m.opp.taxi} o={o} />
      <div className="note">{m.me.bestBall ? 'Best ball league: the highest-scoring lineup from each roster counts automatically. ' : ''}Tap a player to see his stats. Blue rows are playing now. Scores update on their own.</div>
    </>
  );
}
