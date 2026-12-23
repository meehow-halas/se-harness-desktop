// Usage: npm run install:app
// Builds the app and installs it: /Applications on macOS, the deb with apt on Linux.
// Not named "install": npm runs a script of that name on every `npm install` and `npm ci`.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installApp } from './lib/install-app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

try {
  const installed = installApp({
    platform: process.platform,
    arch: process.arch,
    version,
    root,
    run: (command, args) => execFileSync(command, args, { cwd: root, stdio: 'inherit' }),
  });
  console.log(`install:app ok: ${installed}`);
} catch (error) {
  console.error(`install:app: ${error.message}`);
  process.exit(1);
}
