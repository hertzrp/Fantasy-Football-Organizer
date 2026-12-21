/** Small fetch wrapper: timeout + one retry. Throws on non-2xx so callers can keep last good data. */
export async function getJson<T>(url: string, timeoutMs = 10000, retries = 1, fresh = false): Promise<T> {
  let lastErr: unknown;
  for (let a = 0; a <= retries; a++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(url, fresh ? { signal: ctl.signal, cache: 'no-store' } : { signal: ctl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return (await r.json()) as T;
    } catch (e) { lastErr = e; } finally { clearTimeout(t); }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
