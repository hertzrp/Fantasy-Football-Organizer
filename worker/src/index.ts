import { decrypt, encrypt, safeEqual } from './crypto';

/**
 * Thin ESPN proxy. A dumb pipe on purpose: no scoring logic, no business rules (those live in the browser).
 *   GET    /health               diagnostics
 *   POST   /espn/connect         the browser extension stores the ESPN login (Bearer CONNECT_TOKEN)
 *   DELETE /espn/connect         forget the login
 *   GET    /espn/leagues         every fantasy-football team the signed-in ESPN account has (auto-discovery)
 *   GET    /espn/league/:id      proxied ESPN read, 15 s edge cache, CORS locked to ALLOWED_ORIGIN
 * Reads also require a matching Origin header, so a random script cannot use the stored login.
 * Errors are typed so the page can say exactly what is wrong: missing_secrets | not_connected | auth | forbidden | not_found | network | bad_request.
 */
interface KV { get(k: string): Promise<string | null>; put(k: string, v: string): Promise<void>; delete(k: string): Promise<void> }
export interface Env { ESPN_KV: KV; ENC_KEY: string; CONNECT_TOKEN: string; ALLOWED_ORIGIN: string }
const BASE = 'https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons';
const VIEWS = new Set(['mTeam', 'mRoster', 'mMatchup', 'mMatchupScore', 'mSettings', 'mStandings', 'mBoxscore']);

export function cors(env: Env, req: Request): Record<string, string> {
  const o = req.headers.get('Origin');
  const ok = o && (o === env.ALLOWED_ORIGIN || /^http:\/\/localhost(:\d+)?$/.test(o));
  return ok ? { 'Access-Control-Allow-Origin': o!, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', Vary: 'Origin' } : { Vary: 'Origin' };
}
const json = (body: unknown, status: number, h: Record<string, string>, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...h, ...extra } });
const err = (type: string, status: number, h: Record<string, string>) => json({ error: type }, status, h);

export function leagueUrl(id: string, season: string, views: string[]): string | null {
  if (!/^\d{3,12}$/.test(id) || !/^20\d\d$/.test(season)) return null;
  const v = views.filter(x => VIEWS.has(x));
  if (v.length === 0) return null;
  return `${BASE}/${season}/segments/0/leagues/${id}?${v.map(x => `view=${x}`).join('&')}`;
}

const FAN = 'https://fan.api.espn.com/apis/v2/fans';
export function fanUrl(swid: string): string {
  return `${FAN}/${encodeURIComponent(swid)}?displayEvents=false&displayNow=false&displayRecs=false&recLimit=1&context=fantasy&source=espncom-fantasy&lang=en&section=espn&region=us`;
}
/** Pull (leagueId, season, teamId) out of ESPN's fan profile. Defensive: shape is undocumented; anything odd is skipped. */
export function parseFanLeagues(j: unknown): { leagueId: string; season: number; teamId: number }[] {
  const out: { leagueId: string; season: number; teamId: number }[] = [];
  const prefs = (j as { preferences?: unknown[] } | null)?.preferences;
  if (!Array.isArray(prefs)) return out;
  for (const p of prefs) {
    const e = (p as { metaData?: { entry?: Record<string, unknown> } })?.metaData?.entry;
    if (!e) continue;
    const gid = Number(e.groupId), eid = Number(e.entryId), sid = Number(e.seasonId);
    if (Number.isFinite(gid) && gid > 0 && Number.isFinite(eid) && eid > 0 && Number.isFinite(sid) && sid > 2000
        && !out.some(x => x.leagueId === String(gid) && x.season === sid)) out.push({ leagueId: String(gid), season: sid, teamId: eid });
  }
  return out;
}
const originOk = (env: Env, req: Request) => { const o = req.headers.get('Origin'); return !!o && (o === env.ALLOWED_ORIGIN || /^http:\/\/localhost(:\d+)?$/.test(o)); };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(env, req);
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    try {
      if (url.pathname === '/health') {
        const stored = env.ESPN_KV ? await env.ESPN_KV.get('espn:meta') : null;
        return json({ ok: true, secretsConfigured: !!(env.ENC_KEY && env.CONNECT_TOKEN), espn: stored ? JSON.parse(stored) : { connected: false } }, 200, h);
      }
      if (url.pathname === '/espn/connect') {
        if (!env.ENC_KEY || !env.CONNECT_TOKEN) return err('missing_secrets', 500, h);
        const auth = req.headers.get('Authorization') ?? '';
        if (!safeEqual(auth, `Bearer ${env.CONNECT_TOKEN}`)) return err('auth', 401, h);
        if (req.method === 'DELETE') { await env.ESPN_KV.delete('espn:cookies'); await env.ESPN_KV.delete('espn:meta'); return json({ ok: true }, 200, h); }
        if (req.method !== 'POST') return err('bad_request', 405, h);
        const b = (await req.json()) as { espn_s2?: string; swid?: string };
        if (!b.espn_s2 || !b.swid || b.espn_s2.length > 4096 || b.swid.length > 128) return err('bad_request', 400, h);
        await env.ESPN_KV.put('espn:cookies', await encrypt(JSON.stringify({ s2: b.espn_s2, swid: b.swid }), env.ENC_KEY));
        const meta = { connected: true, updatedAt: Date.now() };
        await env.ESPN_KV.put('espn:meta', JSON.stringify(meta));
        return json({ ok: true, ...meta }, 200, h);
      }
      if ((url.pathname === '/espn/leagues' || url.pathname.startsWith('/espn/league/')) && !originOk(env, req)) return err('forbidden', 403, h);
      if (url.pathname === '/espn/leagues' && req.method === 'GET') {
        if (!env.ENC_KEY) return err('missing_secrets', 500, h);
        const enc = await env.ESPN_KV.get('espn:cookies');
        if (!enc) return err('not_connected', 409, h);
        const c = JSON.parse(await decrypt(enc, env.ENC_KEY));
        let r: Response;
        try { r = await fetch(fanUrl(c.swid), { headers: { Accept: 'application/json', Cookie: `espn_s2=${c.s2}; SWID=${c.swid}` } }); } catch { return err('network', 502, h); }
        if (r.status === 401 || r.status === 403) return err('auth', 401, h);
        if (!r.ok) return err('network', 502, h);
        return json({ leagues: parseFanLeagues(await r.json()) }, 200, h, { 'Cache-Control': 'private, max-age=300' });
      }
      const m = /^\/espn\/league\/(\d+)$/.exec(url.pathname);
      if (m && req.method === 'GET') {
        const target = leagueUrl(m[1], url.searchParams.get('season') ?? '', (url.searchParams.get('views') ?? 'mTeam,mRoster,mMatchup,mSettings').split(','));
        if (!target) return err('bad_request', 400, h);
        const cache = (caches as unknown as { default: Cache }).default;
        const ck = new Request(target + '#' + (await env.ESPN_KV.get('espn:meta')));
        const hit = await cache.match(ck);
        if (hit) return new Response(hit.body, { status: hit.status, headers: { ...Object.fromEntries(hit.headers), ...h, 'X-Cache': 'hit' } });
        const headers: Record<string, string> = { Accept: 'application/json' };
        const enc = await env.ESPN_KV.get('espn:cookies');
        if (enc && env.ENC_KEY) { const c = JSON.parse(await decrypt(enc, env.ENC_KEY)); headers.Cookie = `espn_s2=${c.s2}; SWID=${c.swid}`; }
        let r: Response;
        try { r = await fetch(target, { headers }); } catch { return err('network', 502, h); }
        if (r.status === 401) return err(enc ? 'auth' : 'missing_secrets', 401, h);
        if (r.status === 403) return err('forbidden', 403, h);
        if (r.status === 404) return err('not_found', 404, h);
        if (!r.ok) return err('network', 502, h);
        const out = new Response(await r.text(), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=15' } });
        await cache.put(ck, out.clone());
        return new Response(out.body, { status: 200, headers: { 'Content-Type': 'application/json', ...h, 'X-Cache': 'miss' } });
      }
      return err('not_found', 404, h);
    } catch { return err('network', 500, h); }
  },
};
