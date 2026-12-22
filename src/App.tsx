import { useEffect, useMemo, useState } from 'react';
import { Connect } from './ui/Connect';
import { Detail } from './ui/Detail';
import { Bracket } from './ui/Bracket';
import { Home } from './ui/Home';
import { Leagues } from './ui/Leagues';
import { Feed } from './ui/Feed';
import { useFeed } from './feedState';
import { MOCK, feedHub, getSavedUser, useHub } from './state';

const useHash = () => {
  const [h, setH] = useState(location.hash || '#/');
  useEffect(() => { const f = () => { setH(location.hash || '#/'); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return h;
};
const ago = (t: number, now: number) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : 'a while ago'; };

export default function App() {
  const [user, setUser] = useState(MOCK ? { username: 'preview', userId: 'preview' } : getSavedUser());
  const { hub } = useHub(user?.userId ?? null);
  const forFeed = useMemo(() => feedHub(hub), [hub]);
  const feed = useFeed(forFeed);
  const hash = useHash();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  if (!user) return <div className="app"><div className="pad-top"><Connect first onSaved={() => setUser(getSavedUser())} /></div></div>;

  const route = hash.startsWith('#/b/') ? 'bracket' : hash.startsWith('#/m/') ? 'detail' : hash === '#/feed' ? 'feed' : hash === '#/leagues' ? 'leagues' : hash === '#/connect' ? 'connect' : 'home';
  const m = route === 'detail' || route === 'bracket' ? hub.matchups.find(x => x.key === decodeURIComponent(hash.slice(4))) : undefined;
  const status = hub.error ? `Offline · showing data from ${ago(hub.updatedAt, now)}` : hub.updatedAt ? `Live · ${ago(hub.updatedAt, now)}` : 'Loading…';

  return (
    <div className={'app route-' + route}>
      <div className="pad-top">
        <div className={'pill status' + (hub.error ? ' warn' : '')} role="status"><span className={'dot' + (hub.error ? ' off' : ' pulse')} />{status}</div>
        {route === 'bracket' ? (m ? <Bracket m={m} onBack={`#/m/${encodeURIComponent(m.key)}`} /> : <div className="empty"><h2>{hub.loading ? 'Loading…' : 'Matchup not found'}</h2><a className="btn" href="#/">Back to matchups</a></div>)
          : route === 'detail' ? (m ? <Detail m={m} /> : <div className="empty"><h2>{hub.loading ? 'Loading…' : 'Matchup not found'}</h2><a className="btn" href="#/">Back to matchups</a></div>)
          : route === 'feed' ? <Feed hub={forFeed} events={feed} now={now} />
          : route === 'leagues' ? <Leagues hub={hub} />
          : route === 'connect' ? <Connect first={false} espn={hub.espn} onSaved={() => { setUser(getSavedUser()); location.hash = '#/'; }} />
          : <Home hub={hub} />}
      </div>
      <nav className="nav" aria-label="Main">
        <a href="#/" className={route === 'home' || route === 'detail' || route === 'bracket' ? 'on' : ''}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="7" rx="2" /><rect x="3" y="13" width="18" height="7" rx="2" /></svg>MATCHUPS</a>
        <a href="#/feed" className={route === 'feed' ? 'on' : ''}><span className="ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>{hub.matchups.some(x => x.lifecycle === 'LIVE') && <i className="ld" />}</span>FEED</a>
        <a href="#/leagues" className={route === 'leagues' ? 'on' : ''}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 4v5c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V7z" /></svg>LEAGUES</a>
        <a href="#/connect" className={route === 'connect' ? 'on' : ''}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>CONNECT</a>
      </nav>
    </div>
  );
}
