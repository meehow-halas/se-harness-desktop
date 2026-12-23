import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installApp } from '../../scripts/lib/install-app.mjs';

let root: string;
let appsDir: string;
let calls: string[][];

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'install-app-'));
  appsDir = path.join(root, 'Applications');
  fs.mkdirSync(appsDir);
  calls = [];
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

// Stands in for the external commands: the build writes its output, ditto copies, pgrep finds nothing unless `running`.
function fakeRun({ running, buildOutput }: { running?: string; buildOutput?: string } = {}) {
  return (command: string, args: string[]) => {
    calls.push([command, ...args]);
    if (command === 'pgrep' && !(running && args[1]!.startsWith(running))) throw Object.assign(new Error('no match'), { status: 1 });
    if (command === 'npm' && buildOutput) {
      fs.mkdirSync(path.dirname(path.join(root, buildOutput)), { recursive: true });
      fs.writeFileSync(path.join(root, buildOutput), 'new');
    }
    if (command === 'ditto') fs.cpSync(args[0]!, args[1]!, { recursive: true });
  };
}

const MAC_OUTPUT = 'release/mac-arm64/SE Harness.app/marker';

describe('installApp', () => {
  it('replaces the installed macOS app with the new build', () => {
    const target = path.join(appsDir, 'SE Harness.app');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'stale'), 'old');

    installApp({ platform: 'darwin', arch: 'arm64', version: '9.8.7', root, appsDir, run: fakeRun({ buildOutput: MAC_OUTPUT }) });

    expect(fs.readdirSync(target)).toEqual(['marker']);
    expect(fs.readdirSync(appsDir)).toEqual(['SE Harness.app']);
    expect(calls).toContainEqual(['npm', 'run', 'dist:mac']);
  });

  it.each([
    ['the installed copy', () => appsDir],
    ['the build output', () => path.join(root, 'release/mac-arm64')],
  ])('does not build while the macOS app runs from %s', (_name, dir) => {
    const run = fakeRun({ running: path.join(dir(), 'SE Harness.app') });
    expect(() => installApp({ platform: 'darwin', arch: 'arm64', version: '9.8.7', root, appsDir, run })).toThrow(/running/);
    expect(calls.filter((c) => c[0] !== 'pgrep')).toEqual([]);
  });

  it.each([
    ['x64', 'amd64'],
    ['arm64', 'arm64'],
  ])('installs the %s deb of the current version with apt', (arch, debArch) => {
    const output = `release/se-harness-desktop_9.8.7_${debArch}.deb`;

    installApp({ platform: 'linux', arch, version: '9.8.7', root, run: fakeRun({ buildOutput: output }) });

    expect(calls).toEqual([
      ['npm', 'run', 'dist:linux'],
      ['sudo', 'apt-get', 'install', '--reinstall', '-y', path.join(root, output)],
    ]);
  });

  it('does not install a deb left over from another version', () => {
    fs.mkdirSync(path.join(root, 'release'));
    fs.writeFileSync(path.join(root, 'release/se-harness-desktop_9.8.6_amd64.deb'), 'old');

    expect(() => installApp({ platform: 'linux', arch: 'x64', version: '9.8.7', root, run: fakeRun() })).toThrow(/9\.8\.7/);
    expect(calls.map((c) => c[0])).toEqual(['npm']);
  });

  it.each([
    ['win32', 'x64'],
    ['darwin', 'x64'],
    ['linux', 'arm'],
  ])('refuses %s %s before running anything', (platform, arch) => {
    expect(() => installApp({ platform, arch, version: '9.8.7', root, appsDir, run: fakeRun() })).toThrow(/unsupported/);
    expect(calls).toEqual([]);
  });
});
