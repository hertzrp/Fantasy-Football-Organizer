import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { saveUser } from './state';

// First-run convenience: opening the site once with ?u=<sleeper username> saves it; the URL is then cleaned.
const p = new URLSearchParams(location.search);
const boot = async () => {
  const u = p.get('u');
  if (u) {
    try { await saveUser(u); } catch { /* shown on the connect screen */ }
    history.replaceState(null, '', location.pathname + location.hash);
  }
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => undefined);
};
void boot();
