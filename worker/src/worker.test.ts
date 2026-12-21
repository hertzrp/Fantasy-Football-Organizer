import { afterEach, describe, expect, it, vi } from 'vitest';
import { decrypt, encrypt, safeEqual } from './crypto';
import worker, { cors, fanUrl, leagueUrl, parseFanLeagues, type Env } from './index';

const KEY = Buffer.from(new Uint8Array(32).map((_, i) => i + 1)).toString('base64');
const env = { ALLOWED_ORIGIN: 'https://example.github.io' } as Env;

describe('worker', () => {
  it('encrypts and decrypts, and never stores plaintext', async () => {
    const blob = await encrypt('espn_s2=secret', KEY);
    expect(blob).not.toContain('secret');
    expect(await decrypt(blob, KEY)).toBe('espn_s2=secret');
  });
  it('rejects a wrong key', async () => {
    const blob = await encrypt('x', KEY);
    const other = Buffer.from(new Uint8Array(32).fill(9)).toString('base64');
    await expect(decrypt(blob, other)).rejects.toThrow();
  });
  it('rejects a key of the wrong size', async () => expect(encrypt('x', 'AAAA')).rejects.toThrow());
  it('compares tokens exactly', () => { expect(safeEqual('a', 'a')).toBe(true); expect(safeEqual('a', 'b')).toBe(false); expect(safeEqual('a', 'ab')).toBe(false); });
  it('allows only our own origin (and localhost for dev)', () => {
    const r = (o: string) => cors(env, new Request('https://w', { headers: { Origin: o } }));
    expect(r('https://example.github.io')['Access-Control-Allow-Origin']).toBe('https://example.github.io');
    expect(r('http://localhost:5173')['Access-Control-Allow-Origin']).toBe('http://localhost:5173');
    expect(r('https://evil.example')['Access-Control-Allow-Origin']).toBeUndefined();
  });
  it('builds only whitelisted ESPN urls', () => {
    expect(leagueUrl('123456', '2026', ['mTeam', 'mRoster'])).toContain('/seasons/2026/segments/0/leagues/123456?view=mTeam&view=mRoster');
    expect(leagueUrl('12', '2026', ['mTeam'])).toBeNull();
    expect(leagueUrl('123456', '2026', ['evil'])).toBeNull();
    expect(leagueUrl('123456', '20x6', ['mTeam'])).toBeNull();
  });
  it('reads leagues out of the fan profile and skips junk', () => {
    const j = { preferences: [
      { metaData: { entry: { groupId: 123456, entryId: 4, seasonId: 2026 } } },
      { metaData: { entry: { groupId: '777888', entryId: '2', seasonId: '2026' } } },
      { metaData: { entry: { groupId: 123456, entryId: 4, seasonId: 2026 } } },
      { metaData: {} }, { metaData: { entry: { groupId: 'x' } } }, null,
    ] };
    expect(parseFanLeagues(j)).toEqual([{ leagueId: '123456', season: 2026, teamId: 4 }, { leagueId: '777888', season: 2026, teamId: 2 }]);
    expect(parseFanLeagues(null)).toEqual([]);
    expect(parseFanLeagues({ preferences: 'no' })).toEqual([]);
  });
  it('encodes the SWID in the fan url', () => expect(fanUrl('{AB-12}')).toContain('/fans/%7BAB-12%7D?'));
});

describe('worker routes (fake storage, stubbed ESPN)', () => {
  const store = new Map<string, string>();
  const E: Env = { ESPN_KV: { get: async k => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } }, ENC_KEY: KEY, CONNECT_TOKEN: 'tok', ALLOWED_ORIGIN: 'https://example.github.io' };
  const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request('https://w' + path, init), E);
  const site = { Origin: 'https://example.github.io' };
  afterEach(() => vi.unstubAllGlobals());

  it('health works with no login stored', async () => {
    const r = await call('/health'); const b = await r.json() as { ok: boolean; secretsConfigured: boolean };
    expect(b).toMatchObject({ ok: true, secretsConfigured: true });
  });
  it('refuses connect without the right token', async () => {
    expect((await call('/espn/connect', { method: 'POST', headers: { Authorization: 'Bearer nope' }, body: '{}' })).status).toBe(401);
  });
  it('refuses reads from other origins and says not_connected before a login exists', async () => {
    expect((await call('/espn/leagues', { headers: { Origin: 'https://evil.example' } })).status).toBe(403);
    const r = await call('/espn/leagues', { headers: site });
    expect(r.status).toBe(409); expect(await r.json()).toEqual({ error: 'not_connected' });
  });
  it('stores the login encrypted, then lists leagues using it', async () => {
    const c = await call('/espn/connect', { method: 'POST', headers: { Authorization: 'Bearer tok' }, body: JSON.stringify({ espn_s2: 'S2VAL', swid: '{AB-1}' }) });
    expect(c.status).toBe(200);
    expect(store.get('espn:cookies')).not.toContain('S2VAL');
    const seen: { url: string; cookie?: string }[] = [];
    vi.stubGlobal('fetch', async (u: string, init: { headers: Record<string, string> }) => { seen.push({ url: u, cookie: init.headers.Cookie }); return new Response(JSON.stringify({ preferences: [{ metaData: { entry: { groupId: 55555, entryId: 3, seasonId: 2026 } } }] })); });
    const r = await call('/espn/leagues', { headers: site });
    expect(await r.json()).toEqual({ leagues: [{ leagueId: '55555', season: 2026, teamId: 3 }] });
    expect(seen[0].cookie).toBe('espn_s2=S2VAL; SWID={AB-1}');
  });
  it('reports auth when ESPN rejects the stored login', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 401 }));
    const r = await call('/espn/leagues', { headers: site });
    expect(r.status).toBe(401); expect(await r.json()).toEqual({ error: 'auth' });
  });
  it('forgets the login on DELETE', async () => {
    await call('/espn/connect', { method: 'DELETE', headers: { Authorization: 'Bearer tok' } });
    expect(store.has('espn:cookies')).toBe(false);
  });
});
