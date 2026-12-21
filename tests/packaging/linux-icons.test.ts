import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ICON_SIZES } from '../../scripts/lib/deb-checks.mjs';

// The deb gets one hicolor entry per <N>x<N>.png of the directory named by build.linux.icon.
const root = resolve(__dirname, '../..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const iconDir = join(root, pkg.build.linux.icon);

// Width and height from the PNG IHDR chunk.
function pngSize(file: string): string {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

function iconProblems(dir: string): string[] {
  const names = new Set(readdirSync(dir));
  return ICON_SIZES.flatMap((size: number) => {
    const name = `${size}x${size}.png`;
    if (!names.has(name)) return [`${name} is missing`];
    const real = pngSize(join(dir, name));
    return real === `${size}x${size}` ? [] : [`${name} is really ${real}`];
  });
}

const temps: string[] = [];
function copyOfIconDir(skip?: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'linux-icons-'));
  temps.push(dir);
  for (const name of readdirSync(iconDir)) if (name !== skip) copyFileSync(join(iconDir, name), join(dir, name));
  return dir;
}
afterAll(() => temps.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('Linux icon directory', () => {
  it('has one PNG of the right pixel size for every hicolor size', () => {
    expect(iconProblems(iconDir)).toEqual([]);
  });

  it('reports a file whose pixel size differs from its name', () => {
    const dir = copyOfIconDir();
    copyFileSync(join(iconDir, '512x512.png'), join(dir, '256x256.png'));
    expect(iconProblems(dir)).toEqual(['256x256.png is really 512x512']);
  });

  it('reports a missing size', () => {
    expect(iconProblems(copyOfIconDir('48x48.png'))).toEqual(['48x48.png is missing']);
  });
});
