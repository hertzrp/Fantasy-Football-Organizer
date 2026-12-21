/**
 * ESPN is on when a Worker address is baked into the build (GitHub repo variable WORKER_URL, see docs/runbooks/deploy.md).
 * Without it the app is Sleeper-only and shows no ESPN UI at all.
 */
export const WORKER_URL: string = ((import.meta.env.VITE_WORKER_URL as string | undefined) ?? '').replace(/\/$/, '');
export const ESPN_ENABLED = WORKER_URL.length > 0;
