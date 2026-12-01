// Sandboxed preload scripts can only require 'electron', so bundle the shared channel module into one file.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/preload/preload.ts'],
  outfile: 'dist/preload/preload.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  sourcemap: true,
});
