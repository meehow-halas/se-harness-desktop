// Pure checks shared by the CI scripts and their tests. No Electron needed.
import fs from 'node:fs';
import path from 'node:path';
import asar from '@electron/asar';

// The status helpers (008 sehd-hook, 016 sehd, 013 statusline) must be packed unpacked and executable.
export const REQUIRED_HELPERS = ['sehd-hook', 'sehd', 'claude-statusline.sh'];

// Walks a directory tree and returns every regular file whose name matches, sorted.
export function findFiles(root, matches) {
  const found = [];
  if (!fs.existsSync(root)) return found;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && matches(full)) found.push(full);
    }
  };
  walk(root);
  return found.sort();
}

export function isExecutable(file) {
  return (fs.statSync(file).mode & 0o100) !== 0;
}

// node-pty builds spawn-helper only on macOS (binding.gyp, OS=="mac"), so Linux builds have none to check.
// On macOS, node-pty resolves build/Release first (lib/utils.js), so the packed app runs
// node-pty/build/Release/spawn-helper. Prebuilt copies under node-pty/prebuilds are not executed by the
// app and ship without u+x from the npm tarball; they are not checked.
export function checkSpawnHelpers(unpackedDir, platform = process.platform) {
  if (platform !== 'darwin') return { ok: true, skipped: `spawn-helper is not built on ${platform}` };
  const helpers = findFiles(
    unpackedDir,
    (f) => path.basename(f) === 'spawn-helper' && f.split(path.sep).slice(-4).join('/') === 'node-pty/build/Release/spawn-helper',
  );
  if (helpers.length === 0) {
    return { ok: false, reason: `no node-pty/build/Release/spawn-helper under ${unpackedDir}` };
  }
  const notExecutable = helpers.filter((f) => !isExecutable(f));
  if (notExecutable.length > 0) {
    return { ok: false, reason: `spawn-helper without u+x: ${notExecutable.join(', ')}` };
  }
  return { ok: true, files: helpers };
}

// Named helpers (sehd-hook, sehd) must exist under app.asar.unpacked and be executable.
export function checkExecutables(unpackedDir, names) {
  const problems = [];
  for (const name of names) {
    const hits = findFiles(unpackedDir, (f) => path.basename(f) === name);
    if (hits.length === 0) problems.push(`${name} missing`);
    else if (!hits.every(isExecutable)) problems.push(`${name} not executable`);
  }
  return problems.length === 0 ? { ok: true } : { ok: false, reason: problems.join('; ') };
}

// electron-builder collects node_modules through `npm ls`, so an npm setting such as `depth=0` silently drops the
// dependencies of dependencies. Every production dependency, at any level, must resolve inside app.asar.
export function checkDependencies(asarFile) {
  if (!fs.existsSync(asarFile)) return { ok: false, reason: `${asarFile} is missing` };
  const files = new Set(asar.listPackage(asarFile, {}).map((f) => f.split(path.sep).join('/').replace(/^\//, '')));
  // Node resolution: the nearest node_modules/<name> at or above the dependent's directory.
  const locate = (from, name) => {
    for (let dir = from; ; dir = path.posix.dirname(dir)) {
      const candidate = path.posix.join(dir, 'node_modules', name);
      if (files.has(`${candidate}/package.json`)) return candidate;
      if (dir === '.') return null;
    }
  };
  const missing = [];
  const seen = new Set(['.']);
  for (const dir of seen) {
    const manifest = JSON.parse(asar.extractFile(asarFile, path.join(dir, 'package.json')).toString('utf8'));
    for (const name of Object.keys(manifest.dependencies ?? {})) {
      if (manifest.optionalDependencies?.[name]) continue;
      const found = locate(dir, name);
      if (found) seen.add(found);
      else missing.push(`${name} (needed by ${manifest.name})`);
    }
  }
  return missing.length === 0 ? { ok: true } : { ok: false, reason: `missing from app.asar: ${missing.join(', ')}` };
}

// The packed app prints one line {"packagingSmoke":{"ok":...,"pty":{...},"sqlite":{...}}} (src/main/main.ts). The smoke
// passes only when that line exists and the whole result and both parts are ok.
export function smokeOutputPassed(text) {
  for (const line of text.split('\n')) {
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const smoke = parsed && parsed.packagingSmoke;
    if (smoke) return smoke.ok === true && smoke.pty?.ok === true && smoke.sqlite?.ok === true;
  }
  return false;
}

// Electron's binary is downloaded during install; a silent failure leaves dist/ empty or without path.txt.
export function checkElectronDist(projectRoot) {
  const electronDir = path.join(projectRoot, 'node_modules', 'electron');
  const dist = path.join(electronDir, 'dist');
  if (!fs.existsSync(dist)) return { ok: false, reason: `${dist} is missing` };
  if (!fs.existsSync(path.join(electronDir, 'path.txt'))) {
    return { ok: false, reason: `${path.join(electronDir, 'path.txt')} is missing (binary download incomplete)` };
  }
  return { ok: true };
}
