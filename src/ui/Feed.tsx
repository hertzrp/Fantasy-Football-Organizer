import { useMemo, useState } from 'react';
import { filterEvents, type FeedEvent, type Side as FeedSide } from '../domain/feed';
import type { FeedStatus } from '../domain/feedSource';
import type { Hub } from '../state';
import { POS_COLOR } from './bits';

type Who = 'both' | FeedSide;
type View = 'feed' | 'split';
const VIEW_KEY = 'fh.feedview.v1';
const sgn = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2);
const sum = (l: FeedEvent[], side: FeedSide) => Math.round(l.filter(e => e.side === side).reduce((t, e) => t + e.top, 0) * 100) / 100;
const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '');
const ago = (t: number, now: number) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 10 ? 'now' : s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`; };

function Event({ e, names, now, open, onToggle }: { e: FeedEvent; names: Record<string, string>; now: number; open: boolean; onToggle: () => void }) {
  return (
    <button className={`fe ${e.side} ${tone(e.top)}${open ? ' open' : ''}`} onClick={onToggle} aria-expanded={open}>
      <span className="fe-pos" style={{ background: POS_COLOR[e.pos] ?? '#9AA7CC' }}>{e.pos}</span>
      <span className="fe-main">
        <span className="fe-name">{e.name}</span>
        <span className="fe-sub">{e.text} · {e.team}{e.clock ? ` · ${e.clock}` : ''} · {ago(e.ts, now)}</span>
        {e.tag && <span className="fe-tag">{e.tag}</span>}
        <span className="fe-chips">
          {e.chips.map(c => <span key={c.key} className={`lc ${tone(c.delta)}`} title={names[c.key]}><i>{names[c.key] ?? 'League'}</i>{e.chips.length > 1 && <b>{sgn(c.delta)}</b>}</span>)}
        </span>
        {open && (
          <span className="fe-more">
            {e.chips.map(c => <span key={c.key}>{names[c.key] ?? 'League'}<b className={tone(c.delta)}>{sgn(c.delta)}</b></span>)}
          </span>
        )}
      </span>
      <span className={`fe-d ${tone(e.top)}`}>{sgn(e.top)}</span>
    </button>
  );
}

export function Feed({ hub, events, status, now }: { hub: Hub; events: FeedEvent[]; status: FeedStatus; now: number }) {
  const [view, setView] = useState<View>(() => { try { return localStorage.getItem(VIEW_KEY) === 'split' ? 'split' : 'feed'; } catch { return 'feed'; } });
  const [who, setWho] = useState<Who>('both');
  const [league, setLeague] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const setV = (v: View) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ } };

  const names = useMemo(() => Object.fromEntries(hub.matchups.map(m => [m.key, m.leagueName])), [hub.matchups]);
  const live = hub.matchups.some(m => m.lifecycle === 'LIVE');
  const activeLeague = league && names[league] ? league : null;
  const shown = useMemo(() => filterEvents(events, who, activeLeague), [events, who, activeLeague]);
  const sel = activeLeague ? hub.matchups.find(m => m.key === activeLeague) : undefined;
  const filtered = who !== 'both' || activeLeague != null;
  const toggle = (id: string) => setOpenId(o => (o === id ? null : id));
  const row = (e: FeedEvent) => <Event key={e.id} e={e} names={names} now={now} open={openId === e.id} onToggle={() => toggle(e.id)} />;

  const timeline = () => shown.map((e, i) => (
    <div key={e.id} className={`frow ${e.side}`}>
      {e.away && !shown[i - 1]?.away && <div className="awayline">While you were away</div>}
      {e.base && !shown[i - 1]?.base && <div className="awayline base">Points so far this week</div>}
      {row(e)}
    </div>
  ));
  const mine = shown.filter(e => e.side === 'me'), opp = shown.filter(e => e.side === 'op');
  const col = (title: string, list: FeedEvent[], cls: string) => (
    <div className={`fcol ${cls}`}>
      <h3>{title} <span>{list.length} {list.length === 1 ? 'play' : 'plays'}</span></h3>
      {list.length === 0 ? <p className="fempty">Nothing yet</p> : list.map(row)}
    </div>
  );

  return (
    <>
      <div className="head feedhead">
        <div><div className="kicker">Week {hub.week || '—'}</div><h1>Feed</h1></div>
        <div className="feedtools">
          {live && <span className="chip live">LIVE</span>}
          <div className="seg2" role="group" aria-label="View">
            <button className={view === 'feed' ? 'on' : ''} onClick={() => setV('feed')}>Feed</button>
            <button className={view === 'split' ? 'on' : ''} onClick={() => setV('split')}>Split</button>
          </div>
        </div>
      </div>

      {status === 'backup' && (
        <div className="feedbanner" role="status"><b>ESPN play-by-play is down.</b> Showing points changes instead, until it comes back.</div>
      )}

      {hub.matchups.length > 0 && (
        <div className="ticker" aria-label="Scores">
          {hub.matchups.map(m => {
            const lead = m.me.pts - m.opp.pts;
            return (
              <a key={m.key} href={`#/m/${encodeURIComponent(m.key)}`} className={'tk ' + (m.lifecycle === 'SCHEDULED' ? '' : lead > 0 ? 'up' : lead < 0 ? 'down' : '')}>
                <b>{m.leagueName}</b><span>{m.me.pts.toFixed(1)}–{m.opp.pts.toFixed(1)}</span>
              </a>
            );
          })}
        </div>
      )}

      <div className="seg3" role="group" aria-label="Whose plays">
        {(['both', 'me', 'op'] as const).map(w => <button key={w} className={who === w ? 'on' : ''} onClick={() => setWho(w)}>{w === 'both' ? 'Both' : w === 'me' ? 'Mine' : 'Opponents'}</button>)}
      </div>
      <div className="lchips" role="group" aria-label="League">
        <button className={activeLeague == null ? 'on' : ''} onClick={() => setLeague(null)}>All leagues</button>
        {hub.matchups.map(m => <button key={m.key} className={activeLeague === m.key ? 'on' : ''} onClick={() => setLeague(activeLeague === m.key ? null : m.key)}>{m.leagueName}</button>)}
      </div>
      {sel && (() => {
        const lead = Math.round((sel.me.pts - sel.opp.pts) * 100) / 100;
        const t = sel.lifecycle === 'SCHEDULED' ? '' : tone(lead);
        return (
          <a href={`#/m/${encodeURIComponent(sel.key)}`} className={`lscore ${t}`}>
            <span className="ls-top">
              <span className="ls-name">{sel.leagueName}{sel.lifecycle === 'FINAL' ? ' · FINAL' : sel.lifecycle === 'LIVE' ? ' · LIVE' : ''}</span>
              {t !== '' && <b className={`ls-m ${t}`}>{lead > 0 ? '+' : lead < 0 ? '−' : ''}{Math.abs(lead).toFixed(2)}</b>}
            </span>
            <span className="ls-row">
              <span className="ls-team"><em>{sel.me.teamName}</em><b className={t}>{sel.me.pts.toFixed(2)}</b></span>
              <span className="ls-team r"><em>{sel.opp.teamName}</em><b>{sel.opp.pts.toFixed(2)}</b></span>
            </span>
          </a>
        );
      })()}
      {events.some(e => e.play) && <div className="fnote">Points on plays are estimates from your league scoring. Official totals are on Matchups.</div>}
      {filtered && (
        <div className="fnet">
          {shown.length} {shown.length === 1 ? 'play' : 'plays'}
          {activeLeague && who !== 'op' && <> · Mine <b className="up">{sgn(sum(shown, 'me'))}</b></>}
          {activeLeague && who !== 'me' && <> · Opponents <b className="up">{sgn(sum(shown, 'op'))}</b></>}
        </div>
      )}

      {status === 'loading' ? (
        <div className="empty"><h2>Loading plays…</h2></div>
      ) : shown.length === 0 ? (
        <div className="empty">
          <h2>{events.length === 0 ? 'No plays yet' : 'Nothing matches'}</h2>
          <p>{events.length === 0 ? (live ? 'Points changes show up here the moment they happen.' : 'When games are on, every points change across your leagues shows up here.') : 'Try a different filter.'}</p>
        </div>
      ) : view === 'feed' ? (
        <div className="ftl">{timeline()}</div>
      ) : who === 'both' ? (
        <div className="fsplit">{col('Mine', mine, 'me')}{col('Opponents', opp, 'op')}</div>
      ) : (
        <div className="fsingle">{shown.map(row)}</div>
      )}
    </>
  );
}
