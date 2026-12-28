// Usage: node scripts/check-packaged.mjs <path/to/app.asar.unpacked>
// Fails the build when a production dependency is missing from app.asar next to it, spawn-helper lacks u+x or a required helper is missing or not executable.
import { checkDependencies, checkExecutables, checkSpawnHelpers, REQUIRED_HELPERS } from './lib/packaged-checks.mjs';

const unpacked = process.argv[2];
if (!unpacked) {
  console.error('usage: check-packaged.mjs <app.asar.unpacked>');
  process.exit(2);
}

const results = [checkSpawnHelpers(unpacked), checkExecutables(unpacked, REQUIRED_HELPERS), checkDependencies(unpacked.replace(/\.unpacked\/?$/, ''))];
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(r.ok ? 'ok' : `FAIL ${r.reason}`, r.files ? r.files.join(', ') : '');
process.exit(failed.length === 0 ? 0 : 1);
