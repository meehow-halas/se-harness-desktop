// Usage: node scripts/check-packaged.mjs <path/to/app.asar.unpacked>
// Fails the build when spawn-helper lacks u+x or a required helper is missing or not executable.
import { checkExecutables, checkSpawnHelpers } from './lib/packaged-checks.mjs';

// sehd-hook (008) and sehd (016) are added by their features; list them here as they land.
const REQUIRED_HELPERS = [];

const unpacked = process.argv[2];
if (!unpacked) {
  console.error('usage: check-packaged.mjs <app.asar.unpacked>');
  process.exit(2);
}

const results = [checkSpawnHelpers(unpacked), checkExecutables(unpacked, REQUIRED_HELPERS)];
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(r.ok ? 'ok' : `FAIL ${r.reason}`, r.files ? r.files.join(', ') : '');
process.exit(failed.length === 0 ? 0 : 1);
