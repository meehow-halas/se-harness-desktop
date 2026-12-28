import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';

// electron-builder's own schema check, from the copy installed with electron-builder (069 Q1).
const requireHere = createRequire(import.meta.url);
const builderRequire = createRequire(requireHere.resolve('electron-builder/package.json'));
const { validateConfiguration } = builderRequire('app-builder-lib/out/util/config/config');
const { DebugLogger } = builderRequire('builder-util');

const validate = (build: unknown): Promise<void> => validateConfiguration(build, new DebugLogger(false));

describe('electron-builder config', () => {
  it('accepts the build object of package.json', async () => {
    await expect(validate(structuredClone(pkg.build))).resolves.toBeUndefined();
  });

  it('rejects deb options nested under linux', async () => {
    const build = structuredClone(pkg.build) as { deb?: unknown; linux: { deb?: unknown } };
    const deb = build.deb ?? build.linux.deb;
    expect(deb, 'deb options under build.deb or build.linux.deb').toBeDefined();
    delete build.deb;
    build.linux.deb = deb;
    await expect(validate(build)).rejects.toThrow(/configuration\.linux/);
  });
});

describe('dist scripts', () => {
  // A user's `depth=0` in ~/.npmrc would otherwise leave dependencies of dependencies out of the package.
  it('run every electron-builder call with the whole npm dependency tree', () => {
    const scripts = Object.values(pkg.scripts).filter((s) => s.includes('electron-builder '));
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(script).toContain('npm_config_depth=Infinity electron-builder ');
  });
});
