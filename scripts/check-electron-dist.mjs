// Fails the CI job when Electron's binary download did not complete after install.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkElectronDist } from './lib/packaged-checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const result = checkElectronDist(root);
console.log(result.ok ? 'ok node_modules/electron/dist' : `FAIL ${result.reason}`);
process.exit(result.ok ? 0 : 1);
