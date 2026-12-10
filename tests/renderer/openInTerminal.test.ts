import { describe, expect, it } from 'vitest';
import { openInTerminal, type OpenInTerminalDeps } from '../../src/renderer/files/openInTerminal';
import type { ShellScopeDto, ShellStartDto } from '../../src/shared/api';

// The bridge and the view's two outcomes are replaced by fakes that record what the renderer asks for.
function fakeDeps(start: () => Promise<ShellStartDto>) {
  const opened: { scope: ShellScopeDto; cols: number; rows: number; directory: string }[] = [];
  const typed: { key: string; data: string }[] = [];
  const shown: true[] = [];
  const failed: unknown[] = [];
  const deps: OpenInTerminalDeps = {
    shells: {
      open(scope, cols, rows, directory) {
        opened.push({ scope, cols, rows, directory });
        return start();
      },
      input(key, data) {
        typed.push({ key, data });
      },
    },
    showPane() {
      shown.push(true);
    },
    fail(reason) {
      failed.push(reason);
    },
  };
  return { deps, opened, typed, shown, failed };
}

const scope: ShellScopeDto = { kind: 'project', id: 'proj-1' };

describe('Open in terminal (046)', () => {
  it('asks for the scope shell in the given directory', async () => {
    const fake = fakeDeps(async () => ({ key: 'project:proj-1', reused: false, cwd: '/work/app/src' }));
    await openInTerminal(fake.deps, scope, '/work/app/src');
    expect(fake.opened).toEqual([{ scope, cols: 80, rows: 24, directory: '/work/app/src' }]);
  });

  it('types a quoted cd into a running shell, then shows the pane', async () => {
    const fake = fakeDeps(async () => ({ key: 'project:proj-1', reused: true, cwd: '/work/app' }));
    await openInTerminal(fake.deps, scope, "/Users/ana/it's a folder");
    expect(fake.typed).toEqual([{ key: 'project:proj-1', data: "cd -- '/Users/ana/it'\\''s a folder'\r" }]);
    expect(fake.shown).toHaveLength(1);
    expect(fake.failed).toEqual([]);
  });

  it('types nothing into a new shell, which already starts in the directory, and shows the pane', async () => {
    const fake = fakeDeps(async () => ({ key: 'project:proj-1', reused: false, cwd: '/work/app/src' }));
    await openInTerminal(fake.deps, scope, '/work/app/src');
    expect(fake.typed).toEqual([]);
    expect(fake.shown).toHaveLength(1);
  });

  it('passes the refusal to fail, types nothing and does not show the pane when the folder is gone', async () => {
    const refusal = new Error("Can't start a shell: the folder /work/gone no longer exists.");
    const fake = fakeDeps(async () => {
      throw refusal;
    });
    await openInTerminal(fake.deps, scope, '/work/gone');
    expect(fake.failed).toEqual([refusal]);
    expect(fake.typed).toEqual([]);
    expect(fake.shown).toEqual([]);
  });
});
