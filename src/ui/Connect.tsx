import { useState } from 'react';
import { clearUser, getSavedUser, saveUser } from '../state';
import { ESPN_ENABLED } from '../providers/espn';
import type { EspnStatus } from '../providers/espn/types';

export function Connect({ onSaved, first, espn }: { onSaved: () => void; first: boolean; espn?: EspnStatus }) {
  const saved = getSavedUser();
  const [name, setName] = useState(saved?.username ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  // The link carries his Sleeper id (stable, unlike a display name). Open it on any device and he is signed in.
  const link = saved ? `${location.origin}${location.pathname}?u=${encodeURIComponent(saved.userId)}` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.prompt('Copy this link', link); }
  };
  const go = async () => {
    setBusy(true); setErr('');
    try { await saveUser(name); onSaved(); } catch { setErr("We couldn't find that Sleeper username. Check the spelling and try again."); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="head"><div><h1>{first ? 'Welcome' : 'Connect'}</h1><div className="kicker">{first ? 'Enter your Sleeper username once. Your leagues are found automatically.' : 'Sleeper works from a username and never needs renewing.'}</div></div></div>
      <div className="panel">
        <div className="ptitle">Sleeper {saved && <span className="chip live">Connected</span>}</div>
        <label className="muted small" htmlFor="u">Sleeper username</label>
        <input id="u" className="input" value={name} onChange={e => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="your-sleeper-username" />
        {err && <div className="errline">{err}</div>}
        <button className="btn primary" disabled={busy || !name.trim()} onClick={go}>{busy ? 'Checking…' : saved ? 'Save username' : 'Find my leagues'}</button>
        {saved && <button className="btn" onClick={copy}>{copied ? 'Link copied' : 'Copy my link'}</button>}
        {saved && <div className="muted small">Open this link on any other phone or computer and your leagues load with nothing to type.</div>}
        {saved && <button className="btn" onClick={() => { clearUser(); location.reload(); }}>Disconnect</button>}
        <div className="muted small">Leagues are found every season on their own. Nothing to renew.</div>
      </div>
      {ESPN_ENABLED && (
        <div className="panel">
          <div className="ptitle">ESPN {espn?.state === 'ok' && <span className="chip live">Connected</span>}</div>
          {espn?.state === 'ok'
            ? <div className="muted small">{espn.leagues} ESPN league{espn.leagues === 1 ? '' : 's'} found automatically. Nothing to add.</div>
            : espn && espn.state !== 'off'
              ? <div className="errline">{espn.message}</div>
              : <div className="muted small">Checking ESPN…</div>}
          <div className="muted small">ESPN scores are paused if ESPN signs you out. To resume: on your computer, open espn.com once and sign in. The connector add-on does the rest.</div>
        </div>
      )}
    </>
  );
}
