// `npm run dev:host`: serve the web app beyond localhost. DEV_HOST picks one
// address (e.g. a Tailscale IP). A script, so it behaves the same on Windows.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
const host = process.env.DEV_HOST?.trim() || '0.0.0.0';

spawn(process.execPath, [next, 'dev', '-H', host, ...process.argv.slice(2)], { stdio: 'inherit' })
  .on('exit', (code) => process.exit(code ?? 0));
