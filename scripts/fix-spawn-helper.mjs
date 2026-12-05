// The node-pty npm tarball ships its macOS prebuilt spawn-helper without u+x, so a fresh `npm ci` cannot open a PTY
// under Node ("posix_spawnp failed") until the bit is set.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] ?? path.join('node_modules', 'node-pty', 'prebuilds');

for (const dir of fs.existsSync(root) ? fs.readdirSync(root) : []) {
  const helper = path.join(root, dir, 'spawn-helper');
  if (dir.startsWith('darwin-') && fs.existsSync(helper)) fs.chmodSync(helper, 0o755);
}
