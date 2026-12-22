import type { MatchupView, PlayerLine, Side } from '../domain/types';
import { POS_COLOR, TeamHalf, f2, outcomeText, sideAccent, slotLabel, toPlayLabel, PLATFORM } from './bits';

function Info({ p }: { p: PlayerLine | null }) {
  if (!p) return <div className="pinfo" />;
  const live = p.game.state === 'in';
  const text = p.game.state === 'post' ? 'Final' : p.game.state === 'none' ? (p.team ? 'No game' : '') : p.game.detail;
  return <div className="pinfo" style={{ color: live ? '#38BDF8' : '#9AA7CC' }}>{live && <span className="dot pulse sm" />}{text}</div>;
}
function Block({ p, right }: { p: PlayerLine | null; right: boolean }) {
  return (
    <div className={'pblock' + (right ? ' right' : '')}>
      <div className="pname">{p ? p.name : '—'}</div>
      {p && <div className="ppos"><span style={{ color: POS_COLOR[p.pos] ?? '#9AA7CC' }}>{p.pos}</span> {p.team && `• ${p.team}`}</div>}
      <Info p={p} />
    </div>
  );
}
function Pts({ p, align }: { p: PlayerLine | null; align: 'left' | 'right' }) {
  const waiting = !p || p.game.state === 'pre';
  const showProj = p && (p.game.state === 'pre' || p.game.state === 'in') && p.proj != null;
  return (
    <div className="ppts" style={{ textAlign: align }}>
      <div className="pv" style={{ color: waiting ? '#7C89B0' : '#fff' }}>{waiting ? '—' : f2(p?.pts ?? 0)}</div>
      <div className="pp">{showProj ? f2(p!.proj) : ''}</div>
    </div>
  );
}
function Row({ slot, a, b }: { slot: string; a: PlayerLine | null; b: PlayerLine | null }) {
  const live = a?.game.state === 'in' || b?.game.state === 'in';
  const bg = live ? `linear-gradient(90deg, rgba(56,189,248,${a?.game.state === 'in' ? 0.1 : 0}) 0%, transparent 40%, transparent 60%, rgba(56,189,248,${b?.game.state === 'in' ? 0.1 : 0}) 100%)` : undefined;
  return (
    <div className="prow" style={{ background: bg }}>
      <Block p={a} right={false} /><Pts p={a} align="right" />
      <div className="slot" style={{ color: POS_COLOR[slot] ?? '#9AA7CC' }}>{slotLabel(slot)}</div>
      <Pts p={b} align="left" /><Block p={b} right />
    </div>
  );
}
function Section({ title, a, b, slot }: { title: string; a: (PlayerLine | null)[]; b: (PlayerLine | null)[]; slot: string }) {
  const n = Math.max(a.length, b.length);
  if (n === 0) return null;
  return (<><h2 className="sec">{title}</h2>{Array.from({ length: n }, (_, i) => <Row key={i} slot={slot} a={a[i] ?? null} b={b[i] ?? null} />)}</>);
}
const yet = (s: Side) => s.starters.filter(x => x.player && (x.player.game.state === 'pre' || x.player.game.state === 'in')).map(x => x.player!.pos);

export function Detail({ m }: { m: MatchupView }) {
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
        <div><div>yet to play ({m.me.toPlay})</div><div className="c">{yet(m.me).join(', ')}</div></div>
        <div style={{ textAlign: 'right' }}><div>yet to play ({m.opp.toPlay})</div><div className="c">{yet(m.opp).join(', ')}</div></div>
      </div>
      <h2 className="sec">Starters</h2>
      {Array.from({ length: n }, (_, i) => (
        <Row key={i} slot={m.me.starters[i]?.slot ?? m.opp.starters[i]?.slot ?? ''} a={m.me.starters[i]?.player ?? null} b={m.opp.starters[i]?.player ?? null} />
      ))}
      <Section title="Bench" slot="BN" a={m.me.bench} b={m.opp.bench} />
      <Section title="Injured Reserve" slot="IR" a={m.me.ir} b={m.opp.ir} />
      <Section title="Taxi Squad" slot="TX" a={m.me.taxi} b={m.opp.taxi} />
      <div className="note">{m.me.bestBall ? 'Best ball league: the highest-scoring lineup from each roster counts automatically. ' : ''}Blue rows are playing now. Scores update on their own.</div>
    </>
  );
}
