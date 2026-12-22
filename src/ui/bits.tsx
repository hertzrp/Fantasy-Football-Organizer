import type { MatchupView, Side } from '../domain/types';

export const POS_COLOR: Record<string, string> = {
  QB: '#FF4F7B', RB: '#3DE0B4', WR: '#5B9BFF', TE: '#FFA94D', K: '#B77BFF', DEF: '#9AA7CC', 'D/ST': '#9AA7CC',
  FLEX: '#C8A6FF', SUPER_FLEX: '#C8A6FF', IR: '#FF6B7C',
};
export const slotLabel = (s: string) => (s === 'SUPER_FLEX' ? 'SFLX' : s === 'REC_FLEX' ? 'RFLX' : s === 'WRRB_FLEX' ? 'W/R' : s === 'IDP_FLEX' ? 'IDP' : s);
export const f2 = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(2));

const PALETTE = ['#2D6CDF', '#E0663A', '#8B5CF6', '#0D9488', '#D97706', '#EC4899', '#22C55E', '#6366F1', '#0EA5E9', '#A855F7', '#EF4444', '#10B981'];
export const colorFor = (id: number) => PALETTE[id % PALETTE.length];
export const initials = (name: string) => {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '?') + (w[1]?.[0] ?? w[0]?.[1] ?? '')).toUpperCase();
};

export function Avatar({ side, size = 44 }: { side: Side; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: colorFor(side.rosterId), fontSize: size * 0.34 }}>
      {side.avatar ? <img src={side.avatar} alt="" width={size} height={size} /> : null}
      <b>{initials(side.teamName)}</b>
    </span>
  );
}

export function sideAccent(m: MatchupView): { a: string; b: string; lead: boolean; trail: boolean } {
  const lead = m.outcome === 'WINNING' || m.outcome === 'WON';
  const trail = m.outcome === 'LOSING' || m.outcome === 'LOST';
  return { a: lead ? 'var(--win)' : trail ? 'var(--lose)' : 'var(--neu)', b: lead ? 'var(--lose)' : trail ? 'var(--win)' : 'var(--neu)', lead, trail };
}
export const shareOf = (a: number, b: number) => (a + b === 0 ? 50 : Math.round((a / (a + b)) * 100));
export const toPlayLabel = (m: MatchupView, s: Side) =>
  m.lifecycle === 'FINAL' ? 'FINAL' : m.lifecycle === 'SCHEDULED' ? 'NOT STARTED' : [s.active && `${s.active} ACTIVE`, s.toPlay && `${s.toPlay} TO PLAY`].filter(Boolean).join(' · ') || '\u00a0';

export function outcomeText(m: MatchupView): string {
  const x = m.margin.toFixed(1);
  switch (m.outcome) {
    case 'WINNING': return `Winning by ${x}`; case 'LOSING': return `Trailing by ${x}`;
    case 'WON': return `Won by ${x}`; case 'LOST': return `Lost by ${x}`;
    case 'TIED': return 'Tied'; default: return 'Not started';
  }
}
export const lifeLabel = (m: MatchupView) =>
  ({ LIVE: 'LIVE', IN_PROGRESS: 'IN PROGRESS', SCHEDULED: 'UPCOMING', FINAL: 'FINAL' }[m.lifecycle]);
export const PLATFORM = { sleeper: 'Sleeper', espn: 'ESPN' } as const;

export function TeamHalf({ m, side, mirror, accent, label, big }: { m: MatchupView; side: Side; mirror: boolean; accent: string; label: string; big?: boolean }) {
  const other = mirror ? m.me : m.opp;
  const lead = side.pts >= other.pts && m.lifecycle !== 'SCHEDULED';
  return (
    <div className={'half' + (mirror ? ' right' : '')}>
      <div className="half-top">
        <Avatar side={side} size={big ? 48 : 44} />
        <div className="half-score">
          <div className="score" style={{ color: lead ? '#fff' : '#B6C0E0' }}>{side.pts.toFixed(2)}</div>
          <div className="proj">{side.projFinal != null ? `proj ${side.projFinal.toFixed(1)}` : ''}</div>
        </div>
      </div>
      <div className="lbl" style={{ color: accent }}>{label}</div>
      <div className="bar" style={{ justifyContent: mirror ? 'flex-end' : 'flex-start' }}>
        <i style={{ width: `${shareOf(side.pts, other.pts)}%`, background: accent }} />
      </div>
      <div className="tname">{side.teamName}</div>
      <div className="tsub">{side.record}</div>
    </div>
  );
}
