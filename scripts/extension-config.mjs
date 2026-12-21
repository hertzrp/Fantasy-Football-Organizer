// Writes extension/config.local.js so the extension is pre-filled and the person installing it types nothing.
// Usage: node scripts/extension-config.mjs https://fantasy-hub-espn.<you>.workers.dev <CONNECT_TOKEN>
import { writeFileSync } from 'node:fs';
const [url, token] = process.argv.slice(2);
if (!url || !token || !/^https:\/\/.+/.test(url)) { console.error('Usage: node scripts/extension-config.mjs <https://worker-url> <connect-token>'); process.exit(1); }
writeFileSync(new URL('../extension/config.local.js', import.meta.url), `self.FH_CONFIG = ${JSON.stringify({ workerUrl: url.replace(/\/$/, ''), token })};\n`);
console.log('Wrote extension/config.local.js (git-ignored). Load the extension folder in Chrome/Edge.');
