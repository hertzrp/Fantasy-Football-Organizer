// Reads the two ESPN login cookies (espn.com only) and sends them to the user's own Worker. Nothing else is read or sent.
try { importScripts('config.local.js'); } catch { /* not pre-filled: the popup asks instead */ }
const NAMES = ['espn_s2', 'SWID'];
async function readCookies() {
  const out = {};
  for (const n of NAMES) { const c = await chrome.cookies.get({ url: 'https://www.espn.com', name: n }); if (c) out[n] = decodeURIComponent(c.value).replace(/^%7B/i, '{'); }
  return out;
}
async function sync(reason) {
  const saved = await chrome.storage.local.get(['workerUrl', 'token']);
  const workerUrl = (self.FH_CONFIG && self.FH_CONFIG.workerUrl) || saved.workerUrl;
  const token = (self.FH_CONFIG && self.FH_CONFIG.token) || saved.token;
  if (!workerUrl || !token) return setStatus('Not set up yet', false);
  const c = await readCookies();
  if (!c.espn_s2 || !c.SWID) return setStatus('Sign in to ESPN in this browser, then it connects by itself', false);
  try {
    const r = await fetch(workerUrl.replace(/\/$/, '') + '/espn/connect', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ espn_s2: c.espn_s2, swid: c.SWID }) });
    setStatus(r.ok ? 'Connected' : 'Could not connect (' + r.status + ')', r.ok);
  } catch { setStatus('Could not reach your Fantasy Hub', false); }
}
const setStatus = (text, ok) => chrome.storage.local.set({ status: { text, ok, at: Date.now() } });
chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create('resync', { periodInMinutes: 60 }); sync('install'); });
chrome.runtime.onStartup.addListener(() => sync('startup'));
chrome.alarms.onAlarm.addListener(a => a.name === 'resync' && sync('alarm'));
chrome.cookies.onChanged.addListener(i => { if (NAMES.includes(i.cookie.name) && /espn\.com$/.test(i.cookie.domain) && !i.removed) sync('cookie-changed'); });
chrome.runtime.onMessage.addListener((m, _s, send) => { if (m === 'sync') sync('manual').then(() => send(true)); return true; });
