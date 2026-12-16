// Usage: node scripts/smoke-packaged.mjs <path/to/packed/executable> [extra electron args...]
// Runs the packed app in packaging-smoke mode (a PTY inside the packed app) and exits with its code.
// On Linux CI, pass --no-sandbox (no setuid chrome-sandbox on the runner) and run under xvfb-run.
import { spawn } from 'node:child_process';
import { smokeOutputPassed } from './lib/packaged-checks.mjs';

const [exe, ...extra] = process.argv.slice(2);
if (!exe) {
  console.error('usage: smoke-packaged.mjs <packed-executable> [args]');
  process.exit(2);
}

const child = spawn(exe, extra, {
  env: { ...process.env, SEH_PACKAGING_SMOKE: '1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let stdout = '';
child.stdout.on('data', (d) => {
  stdout += d;
  process.stdout.write(d);
});
const timer = setTimeout(() => {
  console.error('smoke: packed app did not exit within 60 s');
  child.kill('SIGKILL');
}, 60_000);
child.on('exit', (code) => {
  clearTimeout(timer);
  const passed = smokeOutputPassed(stdout);
  console.log(passed ? 'smoke: PTY ok, better-sqlite3 select 1 ok' : 'smoke: PTY or better-sqlite3 not ok');
  process.exit(code === 0 && passed ? 0 : 1);
});
