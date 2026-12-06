import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// 026 acceptance: every control in the renderer goes through the wrappers in src/renderer/ui/. A raw control element
// or a React Aria / lucide import outside that directory fails this scan. The allow-list is limited to surfaces with
// their own pointer model or third-party rendering, each with its reason.
const ROOT = join(__dirname, '..', '..', 'src', 'renderer');

// Empty: every control outside ui/ goes through the wrappers (TerminalView's overlays included).
const ALLOW_LIST: Record<string, string> = {};

const RAW = /<(button|input|select|textarea|dialog|table)[\s>/]|role="(tablist|menu)"/;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return name.endsWith('.tsx') ? [path] : [];
  });
}

const outsideUi = tsxFiles(ROOT)
  .map((path) => relative(ROOT, path).split('\\').join('/'))
  .filter((rel) => !rel.startsWith('ui/'));

describe('renderer controls go through the ui wrappers (026)', () => {
  it('no raw control element outside src/renderer/ui/ except the allow-list', () => {
    const offenders = outsideUi.filter((rel) => RAW.test(readFileSync(join(ROOT, rel), 'utf8')) && !(rel in ALLOW_LIST));
    expect(offenders).toEqual([]);
  });

  it('every allow-list entry has a reason and still needs the exception', () => {
    for (const [rel, reason] of Object.entries(ALLOW_LIST)) {
      expect(reason.length).toBeGreaterThan(20);
      expect(RAW.test(readFileSync(join(ROOT, rel), 'utf8'))).toBe(true);
    }
  });

  it('no file outside src/renderer/ui/ imports react-aria-components or lucide-react', () => {
    const importers = outsideUi.filter((rel) => /from ['"](react-aria-components|lucide-react)/.test(readFileSync(join(ROOT, rel), 'utf8')));
    expect(importers).toEqual([]);
  });
});
