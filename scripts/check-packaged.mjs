// Usage: node scripts/check-packaged.mjs <path/to/app.asar.unpacked>
// Fails the build when spawn-helper lacks u+x or a required helper is missing or not executable.
import { checkExecutables, checkSpawnHelpers } from './lib/packaged-checks.mjs';

// The status helpers (008 sehd-hook, 016 sehd) must be packed unpacked and executable.
const REQUIRED_HELPERS = ['sehd-hook', 'sehd', 'claude-statusline.sh'];

const unpacked = process.argv[2];
if (!unpacked) {
  console.error('usage: check-packaged.mjs <app.asar.unpacked>');
  process.exit(2);
}

const results = [checkSpawnHelpers(unpacked), checkExecutables(unpacked, REQUIRED_HELPERS)];
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(r.ok ? 'ok' : `FAIL ${r.reason}`, r.files ? r.files.join(', ') : '');
process.exit(failed.length === 0 ? 0 : 1);
