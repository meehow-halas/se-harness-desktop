import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { resolveCommand } from './resolve';
import type { HarnessProbe } from './service';
import { parseVersionOutput, type HarnessKind } from './versions';

// tmux takes -V, the harnesses take --version.
const VERSION_ARGS: Record<HarnessKind, string> = {
  tmux: '-V',
  omp: '--version',
  'claude-code': '--version',
  'cursor-agent': '--version',
};

export function createProbe(getPath: () => string): HarnessProbe {
  return {
    resolve: (command) => resolveCommand(command, getPath()),
    version: (file, kind) =>
      new Promise((resolve) => {
        execFile(file, [VERSION_ARGS[kind]], { timeout: 5000, env: { ...process.env, PATH: getPath() } }, (err, stdout, stderr) => {
          if (err && stdout === '' && stderr === '') {
            resolve(null);
            return;
          }
          resolve(parseVersionOutput(kind, `${stdout}\n${stderr}`));
        });
      }),
  };
}

// Tested Cursor Agent versions from resources/adapters/cursor.json (010). Missing file means an empty list.
export function loadTestedCursorVersions(file: string): string[] {
  if (!fs.existsSync(file)) return [];
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { testedVersions?: unknown };
  return Array.isArray(parsed.testedVersions) ? parsed.testedVersions.filter((v): v is string => typeof v === 'string') : [];
}
