import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkElectronDist,
  checkExecutables,
  checkSpawnHelpers,
  REQUIRED_HELPERS,
} from '../../scripts/lib/packaged-checks.mjs';

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-pack-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

function writeFile(rel: string, mode: number): string {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, '#!/bin/sh\n');
  fs.chmodSync(full, mode);
  return full;
}

describe('checkSpawnHelpers', () => {
  it('passes when node-pty/build/Release/spawn-helper has the owner execute bit', () => {
    writeFile('node_modules/node-pty/build/Release/spawn-helper', 0o755);
    expect(checkSpawnHelpers(root, 'darwin').ok).toBe(true);
  });

  it('fails when the spawn-helper the app runs lacks u+x', () => {
    writeFile('node_modules/node-pty/build/Release/spawn-helper', 0o644);
    const result = checkSpawnHelpers(root, 'darwin');
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('without u+x');
  });

  it('ignores a non-executable prebuilt copy that the app does not run', () => {
    writeFile('node_modules/node-pty/build/Release/spawn-helper', 0o755);
    writeFile('node_modules/node-pty/prebuilds/darwin-arm64/spawn-helper', 0o644);
    expect(checkSpawnHelpers(root, 'darwin').ok).toBe(true);
  });

  it('fails when only a prebuilt copy exists (the app would not find build/Release)', () => {
    writeFile('node_modules/node-pty/prebuilds/darwin-arm64/spawn-helper', 0o755);
    expect(checkSpawnHelpers(root, 'darwin').ok).toBe(false);
  });

  it('fails when no spawn-helper exists under node-pty', () => {
    writeFile('node_modules/other/build/Release/spawn-helper', 0o755);
    expect(checkSpawnHelpers(root, 'darwin').ok).toBe(false);
  });

  it('passes on Linux, where node-pty builds no spawn-helper', () => {
    expect(checkSpawnHelpers(root, 'linux')).toEqual({ ok: true, skipped: 'spawn-helper is not built on linux' });
  });

  it('still fails on macOS when the helper is missing', () => {
    expect(checkSpawnHelpers(root, 'darwin').ok).toBe(false);
  });

  it('fails when the directory does not exist', () => {
    expect(checkSpawnHelpers(path.join(root, 'missing'), 'darwin').ok).toBe(false);
  });
});

describe('checkExecutables', () => {
  it('passes when each named helper exists and is executable', () => {
    writeFile('bin/sehd-hook', 0o755);
    expect(checkExecutables(root, ['sehd-hook'])).toEqual({ ok: true });
  });

  it('fails when a named helper is not executable', () => {
    writeFile('bin/sehd-hook', 0o644);
    const result = checkExecutables(root, ['sehd-hook']);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('sehd-hook not executable');
  });

  it('fails when a named helper is missing', () => {
    writeFile('bin/other', 0o755);
    expect(checkExecutables(root, ['sehd', 'sehd-hook']).reason).toBe('sehd missing; sehd-hook missing');
  });
});

describe('checkElectronDist', () => {
  it('fails when node_modules/electron/dist is missing', () => {
    expect(checkElectronDist(root).ok).toBe(false);
  });

  it('fails when dist exists but path.txt (download completion marker) does not', () => {
    fs.mkdirSync(path.join(root, 'node_modules/electron/dist'), { recursive: true });
    expect(checkElectronDist(root).ok).toBe(false);
  });

  it('passes when dist and path.txt both exist', () => {
    fs.mkdirSync(path.join(root, 'node_modules/electron/dist'), { recursive: true });
    fs.writeFileSync(path.join(root, 'node_modules/electron/path.txt'), 'Electron.app/Contents/MacOS/Electron');
    expect(checkElectronDist(root)).toEqual({ ok: true });
  });
});

describe('helpers in the repository', () => {
  it('are executable, so the packed copies pass check:packaged (069)', () => {
    const resources = path.join(__dirname, '../../resources');
    expect(checkExecutables(resources, REQUIRED_HELPERS)).toEqual({ ok: true });
  });
});
