// @vitest-environment jsdom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { saveComparison } from '../../src/renderer/changes/comparisonStore';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { buildInsertText, type NoteRef, type ReviewNote } from '../../src/shared/reviewNotes';
import {
  comparisonsKey,
  EMPTY_SNAPSHOT,
  UNCOMMITTED,
  type BranchListDto,
  type ChangeDiffDto,
  type ChangeEntryDto,
  type ChangesSnapshotDto,
  type CommitDto,
  type ComparisonDto,
  type DiffLineDto,
} from '../../src/shared/changes';
import type { ShellScopeDto } from '../../src/shared/api';

// DOM tests (104): what the Changes pane compares with. Git is a fake that answers per comparison; its branch names are
// ones the code does not know. Each test has its own session, because the choices are kept for the whole module.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOP = '/var/repos/shop';
const TRUNK = 'refs/remotes/origin/trunk';
const STACK = 'refs/heads/stack';
const C1: CommitDto = { id: 'a'.repeat(40), short: 'aaaaaaa', subject: 'Add the cart' };
const C2: CommitDto = { id: 'b'.repeat(40), short: 'bbbbbbb', subject: 'Fix totals' };

const file = (path: string, over: Partial<ChangeEntryDto> = {}): ChangeEntryDto => ({ path, origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 1, ...over });
const ok = (over: Partial<ChangesSnapshotDto>): ChangesSnapshotDto => ({ ...EMPTY_SNAPSHOT, branch: 'topic', top: TOP, hasCommits: true, defaultBase: TRUNK, commitCount: 2, uncommitted: 1, ...over });
const linesOf = (mark: string): DiffLineDto[] => [
  { type: 'hunk', text: '@@ -4,2 +4,2 @@', oldLine: null, newLine: null },
  { type: 'remove', text: `old ${mark}`, oldLine: 4, newLine: null },
  { type: 'add', text: `new ${mark}`, oldLine: null, newLine: 4 },
];

let sessions = 0;
let scope: ShellScopeDto;
let status: (worktree: string | null, comparison: ComparisonDto) => Promise<ChangesSnapshotDto>;
let diff: (path: string, comparison: ComparisonDto) => Promise<ChangeDiffDto>;
let branches: () => Promise<BranchListDto>;
let commits: (base: string | null) => Promise<CommitDto[]>;
let stored: Map<string, unknown>;
let committed: string[];
let notes: ReviewNote[];
let onReveal: ReturnType<typeof vi.fn<(path: string, ref?: NoteRef) => void>>;
let root: Root | null = null;
let container: HTMLDivElement;

const label = (c: ComparisonDto): string => (c.view === 'commit' ? `commit ${c.commit?.short}` : c.view === 'all' ? `all ${c.base ?? 'default'}` : 'uncommitted');

beforeEach(() => {
  sessions += 1;
  scope = { kind: 'session', id: `cmp-${sessions}` };
  stored = new Map();
  committed = [];
  notes = [];
  onReveal = vi.fn();
  status = async (_worktree, c) => {
    if (c.view === 'commit') return ok({ entries: [file('shared.ts')] });
    if (c.view === 'all') return ok({ entries: [file('done.ts', { added: 10, removed: 2 }), file('pic.png', { added: null, removed: null }), file('shared.ts')], commitCount: c.base === STACK ? 1 : 2 });
    return ok({ entries: [file('shared.ts')] });
  };
  diff = async (path, c) => ({ kind: 'text', lines: linesOf(`${path} in ${label(c)}`), added: 1, removed: 1 });
  branches = async () => ({ branches: [TRUNK, STACK, 'refs/heads/topic'], defaultBase: TRUNK });
  commits = async () => [C2, C1];
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },
    uiState: { get: async (key: string) => stored.get(key), set: async (key: string, value: unknown) => void stored.set(key, value) },
    changes: {
      status: (_s: ShellScopeDto, worktree: string | null, c: ComparisonDto) => status(worktree, c),
      diff: (_s: ShellScopeDto, path: string, _o: string | null, _u: boolean, _w: string | null, c: ComparisonDto) => diff(path, c),
      branches: () => branches(),
      commits: (_s: ShellScopeDto, base: string | null) => commits(base),
      commit: async (_s: ShellScopeDto, message: string, worktree: string | null) => {
        committed.push(`${worktree ?? 'root'}: ${message}`);
        return { ok: true };
      },
    },
    files: {
      relativeTo: async (_s: ShellScopeDto, absolute: string) => (absolute.startsWith(TOP) ? absolute.slice(TOP.length + 1) : null),
      readPreview: async () => ({ kind: 'text', text: 'something else', size: 1, mtimeMs: 1 }),
    },
  };
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  unmount();
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

function Holder({ worktree }: { worktree: string | null }) {
  const [composer, setComposer] = useState<ComposerState | null>(null);
  const [draft, setDraft] = useState('');
  const [list, setList] = useState(notes);
  notes = list;
  const api: ReviewNotesApi = {
    state: { notes: list, removed: null },
    add: (note) => setList((l) => [...l, note]),
    edit: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    markInserted: vi.fn(),
    restore: vi.fn(),
    replaceRefs: (id, refs) => setList((l) => l.map((n) => (n.id === id ? { ...n, refs } : n))),
    draft,
    setDraft,
    composer,
    setComposer,
  };
  return createElement(ChangesPanel, { scope, worktree, name: 'S', onReveal, inputStatus: 'idle', onInsertText: () => undefined, notes: api });
}

function unmount(): void {
  if (root) act(() => root?.unmount());
  root = null;
}

async function show(worktree: string | null = null): Promise<void> {
  root ??= createRoot(container);
  await act(async () => root?.render(createElement(Holder, { worktree })));
  await until(() => !trigger().disabled);
}

// Each step is its own act: React applies the updates when an act ends.
async function until(check: () => boolean): Promise<void> {
  const deadline = Date.now() + 3000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`not reached; the page reads: ${document.body.textContent}`);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  }
}

const trigger = (): HTMLButtonElement => {
  const el = container.querySelector<HTMLButtonElement>('.changes-compare');
  if (el === null) throw new Error('no comparison trigger');
  return el;
};
const paths = (): string[] => Array.from(container.querySelectorAll('.changes-item__path')).map((el) => el.textContent ?? '');
const dialog = (): HTMLElement | null => document.querySelector('[role="dialog"][aria-label="Compare"]');
const items = (): HTMLElement[] => Array.from(dialog()?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);
const item = (name: string): HTMLElement => {
  const found = items().find((el) => el.querySelector('.picker__label')?.textContent === name);
  if (found === undefined) throw new Error(`no menu item ${name}`);
  return found;
};
const options = (): HTMLElement[] => Array.from(dialog()?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
const byName = (name: string): HTMLElement => {
  const found = Array.from(document.querySelectorAll<HTMLElement>('button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name);
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
};
const field = (): HTMLInputElement => {
  const el = dialog()?.querySelector('input');
  if (!el) throw new Error('no search field');
  return el;
};

async function press(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}
async function key(name: string): Promise<void> {
  await act(async () => {
    const el = document.activeElement ?? document.body;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: name, code: name, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: name, code: name, bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}
async function type(text: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field(), text);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function choose(...names: string[]): Promise<void> {
  await press(trigger());
  await press(item(names[0]));
  if (names[1] === undefined) return;
  await until(() => options().length > 0);
  const row = options().find((el) => el.querySelector('.picker__label')?.textContent === names[1]);
  if (row === undefined) throw new Error(`no row ${names[1]}`);
  await press(row);
}

describe('the header', () => {
  it('names Uncommitted by default and shows the file count and line total', async () => {
    const asked: ComparisonDto[] = [];
    const answer = status;
    status = (w, c) => {
      asked.push(c);
      return answer(w, c);
    };
    await show();
    expect(asked[0]).toEqual(UNCOMMITTED);
    expect(trigger().getAttribute('aria-label')).toBe('Compare: Uncommitted');
    expect(trigger().getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('.changes-toolbar')?.textContent).toContain('1 file');
    expect(container.querySelector('.changes-toolbar')?.textContent).toContain('+1 −1');
    // Three rows: the Worktree select, the toolbar with the options button last, the search (120).
    const rows = Array.from(container.querySelector('.changes-panel__head')?.children ?? []).map((el) => el.className);
    expect(rows).toEqual(['worktree-select', 'changes-toolbar', 'list-toolbar']);
    expect(container.querySelector('.changes-toolbar')?.lastElementChild?.getAttribute('aria-label')).toBe('Changes options');
  });

  it('sums the counted files and says how many are not in the total', async () => {
    await show();
    await choose('All changes');
    await until(() => paths().length === 3);
    expect(trigger().textContent).toBe('vs origin/trunk');
    const total = Array.from(container.querySelectorAll<HTMLElement>('.changes-panel__count')).find((el) => el.textContent?.includes('+11 −3'));
    expect(total?.textContent).toContain('11 lines added, 3 removed');
    expect(total?.title).toBe('1 file without a line count is not included.');
  });

  it('has no total when no file is counted, and no toolbar without a repository', async () => {
    status = async () => ok({ entries: [file('pic.png', { added: null, removed: null })] });
    await show();
    expect(container.querySelector('.changes-toolbar')?.textContent).not.toContain('+');
    unmount();
    // Another view, so nothing is held for it (137); the read is answered after the first look.
    scope = { kind: 'session', id: `${scope.id}-plain` };
    let answer!: (snapshot: ChangesSnapshotDto) => void;
    status = () => new Promise((resolve) => (answer = resolve));
    root = createRoot(container);
    await act(async () => root?.render(createElement(Holder, { worktree: null })));
    expect(trigger().disabled).toBe(true);
    await act(async () => answer({ ...EMPTY_SNAPSHOT, state: 'no-repo' }));
    await until(() => container.querySelector('.changes-toolbar') === null);
    expect(container.textContent).toContain('Not a git repository');
  });
});

describe('the menu', () => {
  it('lists the choices with their details and marks the active one', async () => {
    status = async () => ok({ entries: [], uncommitted: 0 });
    await show();
    await press(trigger());
    expect(items().map((el) => el.textContent)).toEqual(['UncommittedWorking tree vs HEAD · no files', 'All changesvs origin/trunk', 'Compare againstorigin/trunk', 'Commits2']);
    expect(items().map((el) => el.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false']);
    expect(document.activeElement).toBe(item('Uncommitted'));
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it.each([
    ['no commits since the base', { commitCount: 0 }, ['Commits'], 'No commits since origin/trunk'],
    ['no default branch', { defaultBase: null, commitCount: null }, ['All changes', 'Commits'], 'No default branch. Pick one under Compare against.'],
    ['a branch without commits', { hasCommits: false, commitCount: null }, ['All changes', 'Compare against', 'Commits'], 'This branch has no commits yet.'],
  ])('disables what cannot be chosen, with the reason: %s', async (_name, over, disabled, reason) => {
    status = async () => ok({ entries: [file('a.ts')], ...over });
    await show();
    await press(trigger());
    expect(items().filter((el) => el.getAttribute('aria-disabled') === 'true').map((el) => el.querySelector('.picker__label')?.textContent)).toEqual(disabled);
    for (const name of disabled) expect(item(name).textContent).toContain(reason);
    await press(item('Commits'));
    expect(options()).toEqual([]);
    expect(trigger().textContent).toBe('Uncommitted');
  });

  it('does not show the previous base\'s commit count for a base that is still being read', async () => {
    let release: () => void = () => undefined;
    status = async (_w, c) => {
      if (c.base !== STACK) return ok({ entries: [file('a.ts')], commitCount: 0 });
      await new Promise<void>((resolve) => (release = resolve));
      return ok({ entries: [file('a.ts')], commitCount: 7 });
    };
    await show();
    await choose('Compare against', 'stack');
    await press(trigger());
    expect(item('Commits').textContent).toBe('CommitsLoading…');
    expect(item('Commits').getAttribute('aria-disabled')).not.toBe('true');
    await act(async () => release());
    await until(() => item('Commits').textContent === 'Commits7');
  });

  it('after a failed read says so, with no zero and no reason', async () => {
    status = async () => Promise.reject(new Error('git broke'));
    await show();
    expect(container.querySelector('.changes-toolbar')?.textContent).toBe('CompareUncommitted');
    await press(trigger());
    expect(item('Commits').textContent).toBe('CommitsCould not read.');
    expect(item('Uncommitted').textContent).toBe('UncommittedWorking tree vs HEAD');
    expect(items().some((el) => el.getAttribute('aria-disabled') === 'true')).toBe(false);
  });
});

describe('the lists', () => {
  it('search the branches, mark the default and the current base, and compare with the picked one', async () => {
    await show();
    await press(trigger());
    await press(item('Compare against'));
    await until(() => options().length === 3);
    expect(options().map((el) => el.textContent)).toEqual(['origin/trunkdefault', 'stack', 'topic']);
    expect(options().map((el) => el.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(document.activeElement).toBe(field());
    await type('STA');
    expect(options().map((el) => el.textContent)).toEqual(['stack']);
    await type('zzz');
    expect(dialog()?.textContent).toContain('No branches match');
    await type('sta');
    await key('Enter');
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    await until(() => paths().length === 3);
    expect(trigger().textContent).toBe('vs stack');
    expect(stored.get(comparisonsKey(scope.id))).toEqual({ '': { view: 'all', base: STACK, commit: null } });
  });

  it('find a commit by subject or id and show it; the check is then on Commits', async () => {
    const bases: Array<string | null> = [];
    commits = async (base) => {
      bases.push(base);
      return [C2, C1];
    };
    await show();
    await choose('Compare against', 'stack');
    await choose('Uncommitted');
    await press(trigger());
    await press(item('Commits'));
    await until(() => options().length === 2);
    // The picked base stays the base after Uncommitted.
    expect(bases).toEqual([STACK]);
    await type('totals');
    expect(options().map((el) => el.textContent)).toEqual(['Fix totalsbbbbbbb']);
    await type('aaaa');
    expect(options().map((el) => el.textContent)).toEqual(['Add the cartaaaaaaa']);
    await press(options()[0]);
    await until(() => paths().length === 1);
    expect(trigger().getAttribute('aria-label')).toBe('Compare: Commit aaaaaaa: Add the cart');
    await press(trigger());
    expect(item('Commits').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(item('Commits'));
  });

  it('work with the keyboard: Right opens, arrows move, Esc steps back and returns focus', async () => {
    await show();
    await press(trigger());
    await key('ArrowDown');
    await key('ArrowDown');
    expect(document.activeElement).toBe(item('Compare against'));
    await key('ArrowRight');
    await until(() => options().length === 3);
    await key('ArrowDown');
    expect(document.getElementById(field().getAttribute('aria-activedescendant') ?? '')?.textContent).toBe('stack');
    await type('top');
    await key('Escape');
    expect(field().value).toBe('');
    await key('Escape');
    expect(document.activeElement).toBe(item('Compare against'));
    await key('Escape');
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(trigger().textContent).toBe('Uncommitted');
  });

  it('say that they load', async () => {
    let release: () => void = () => undefined;
    commits = async () => {
      await new Promise<void>((resolve) => (release = resolve));
      return [C1];
    };
    await show();
    await press(trigger());
    await press(item('Commits'));
    expect(dialog()?.textContent).toContain('Loading commits…');
    expect(dialog()?.textContent).not.toContain('No commits match');
    await act(async () => release());
    await until(() => options().length === 1);
    expect(dialog()?.textContent).not.toContain('Loading commits…');
  });

  it('show an error with Try again, and the back button returns to the choices', async () => {
    let fail = true;
    branches = async () => {
      if (fail) throw new Error('refs broke');
      return { branches: [STACK], defaultBase: null };
    };
    await show();
    await press(trigger());
    await press(item('Compare against'));
    await until(() => dialog()?.textContent?.includes('refs broke') === true);
    fail = false;
    await press(byName('Try again'));
    await until(() => options().length === 1);
    expect(document.activeElement).toBe(field());
    await press(byName('Back from Compare against'));
    expect(document.activeElement).toBe(item('Compare against'));
  });
});

describe('a change of comparison', () => {
  it('never shows the previous list or diff, and keeps the listed files expanded', async () => {
    await show();
    await press(byName('Show diff: shared.ts'));
    await until(() => container.textContent?.includes('new shared.ts in uncommitted') === true);
    // The old comparison's next diff answer is still on its way when the choice is made.
    let release: () => void = () => undefined;
    const answer = status;
    status = async (w, c) => {
      if (c.view === 'all') await new Promise<void>((resolve) => (release = resolve));
      return answer(w, c);
    };
    await choose('All changes');
    expect(container.textContent).toContain('Loading changes…');
    expect(paths()).toEqual([]);
    expect(container.textContent).not.toContain('in uncommitted');
    await act(async () => release());
    await until(() => container.textContent?.includes('new shared.ts in all default') === true);
    expect(container.textContent).not.toContain('in uncommitted');
  });

  it('drops a diff of the old comparison that arrives late', async () => {
    let late: (() => void) | null = null;
    const answer = diff;
    diff = async (path, c) => {
      if (c.view === 'uncommitted') await new Promise<void>((resolve) => (late = resolve));
      return answer(path, c);
    };
    await show();
    await press(byName('Show diff: shared.ts'));
    await choose('All changes');
    await until(() => container.textContent?.includes('in all default') === true);
    await act(async () => late?.());
    expect(container.textContent).not.toContain('in uncommitted');
  });

  it('announces the comparison and the file count', async () => {
    await show();
    await choose('All changes');
    await until(() => paths().length === 3);
    expect(Array.from(container.querySelectorAll('[role="status"]')).map((el) => el.textContent)).toContain('vs origin/trunk. 3 changed files');
  });
});

describe('empty and not comparable', () => {
  it('offers all changes when nothing is uncommitted but the branch has commits', async () => {
    const answer = status;
    status = async (w, c) => (c.view === 'uncommitted' ? ok({ entries: [], uncommitted: 0 }) : answer(w, c));
    await show();
    expect(container.textContent).toContain('No uncommitted changes. The working tree matches HEAD.');
    await press(byName('Show all changes'));
    await until(() => paths().length === 3);
    expect(document.activeElement).toBe(trigger());
  });

  it.each<[string, ComparisonDto, Partial<ChangesSnapshotDto>, string, string]>([
    ['nothing since the base', { view: 'all', base: STACK, commit: null }, {}, 'No changes since stack.', 'vs stack'],
    ['an empty commit', { view: 'commit', base: null, commit: C1 }, {}, 'This commit changes no files.', 'Commit aaaaaaa: Add the cart'],
    ['no common history', { view: 'all', base: STACK, commit: null }, { issue: 'no-history' }, "Can't compare with stack. No common history.", 'vs stack'],
    ['no commits', { view: 'all', base: null, commit: null }, { issue: 'no-commits', hasCommits: false }, 'This branch has no commits yet.', 'vs origin/trunk'],
    ['no base', { view: 'all', base: null, commit: null }, { issue: 'no-base', defaultBase: null }, 'No default branch. Pick one under Compare against.', 'All changes'],
  ])('says it for %s and keeps the menu usable', async (_name, chosen, over, text, value) => {
    stored.set(comparisonsKey(scope.id), { '': chosen });
    status = async () => ok({ entries: [], ...over });
    await show();
    expect(container.querySelector('.changes-panel__state')?.textContent).toBe(text);
    expect(trigger().textContent).toBe(value);
    await press(trigger());
    expect(items()).toHaveLength(4);
  });
});

describe('the remembered choice', () => {
  it('is kept per worktree, each opened first with Uncommitted', async () => {
    await show('/wt/a');
    await choose('All changes');
    await until(() => paths().length === 3);
    await show('/wt/b');
    expect(trigger().textContent).toBe('Uncommitted');
    await show('/wt/a');
    expect(trigger().textContent).toBe('vs origin/trunk');
    expect(stored.get(comparisonsKey(scope.id))).toEqual({ '/wt/a': { view: 'all', base: null, commit: null } });
  });

  it('is read from the store; a broken value is Uncommitted', async () => {
    stored.set(comparisonsKey(scope.id), { '': { view: 'all', base: STACK, commit: null }, '/wt/x': { view: 'nonsense' } });
    await show();
    expect(trigger().textContent).toBe('vs stack');
    await show('/wt/x');
    expect(trigger().textContent).toBe('Uncommitted');
  });

  it.each<[string, ComparisonDto, ChangesSnapshotDto['gone'], string | null, string]>([
    ['a base in All changes', { view: 'all', base: STACK, commit: null }, { kind: 'branch', name: STACK, next: UNCOMMITTED }, TRUNK, 'stack is no longer available. Showing Uncommitted.'],
    ['a commit', { view: 'commit', base: null, commit: C1 }, { kind: 'commit', name: C1.short, next: UNCOMMITTED }, TRUNK, 'Commit aaaaaaa is no longer available. Showing Uncommitted.'],
    ['a base behind Uncommitted', { view: 'uncommitted', base: STACK, commit: null }, { kind: 'branch', name: STACK, next: UNCOMMITTED }, TRUNK, 'stack is no longer available. The base is origin/trunk again.'],
    ['a base with no default', { view: 'uncommitted', base: STACK, commit: null }, { kind: 'branch', name: STACK, next: UNCOMMITTED }, null, 'stack is no longer available. Pick a base under Compare against.'],
  ])('that is gone gives Uncommitted and a notice until the next choice: %s', async (_name, chosen, gone, defaultBase, text) => {
    stored.set(comparisonsKey(scope.id), { '': chosen });
    const answer = status;
    status = async (w, c) => (JSON.stringify(c) === JSON.stringify(chosen) ? ok({ entries: [file('shared.ts')], gone, defaultBase }) : { ...(await answer(w, c)), defaultBase });
    await show();
    const alert = (): string | undefined => container.querySelector('.changes-panel__notice[role="alert"]')?.textContent ?? undefined;
    expect(alert()).toBe(text);
    expect(trigger().textContent).toBe('Uncommitted');
    expect(paths()).toEqual(['shared.ts']);
    await until(() => JSON.stringify(stored.get(comparisonsKey(scope.id))) === JSON.stringify({ '': UNCOMMITTED }));
    // Another worktree does not show it; coming back does.
    await show('/wt/other');
    expect(alert()).toBeUndefined();
    await show();
    expect(alert()).toBe(text);
    await choose('Uncommitted');
    expect(alert()).toBeUndefined();
  });
});

describe('actions', () => {
  it('commit from another comparison: the form says how many files, and the worktree gets the commit', async () => {
    const answer = status;
    status = async (w, c) => ({ ...(await answer(w, c)), uncommitted: 2 });
    await show('/wt/a');
    await choose('All changes');
    await until(() => paths().length === 3);
    await press(byName('Changes options'));
    await press(Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) => el.textContent?.startsWith('Commit')) as HTMLElement);
    expect(container.querySelector('.changes-panel__form')?.textContent).toContain('2 uncommitted files will be committed.');
    await act(async () => {
      const area = container.querySelector('textarea');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'work');
      area?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await press(byName('Commit'));
    expect(committed).toEqual(['/wt/a: work']);
  });

  it('cannot commit committed changes, though they are listed', async () => {
    stored.set(comparisonsKey(scope.id), { '': { view: 'all', base: null, commit: null } });
    status = async () => ok({ entries: [file('done.ts')], uncommitted: 0, upstream: 'origin/topic', hasRemote: true, unpushed: true });
    await show();
    await press(byName('Changes options'));
    const state = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).slice(0, 3).map((el) => [el.querySelector('span')?.textContent, el.getAttribute('aria-disabled'), el.querySelector('span')?.title ?? '']);
    expect(state).toEqual([['Commit', 'true', 'No changes to commit'], ['Push', null, ''], ['Commit + Push', 'true', 'No changes to commit']]);
  });
});

describe('review notes', () => {
  // Selects one diff line, opens the note field with the shortcut and adds the note.
  async function select(type: 'add' | 'remove'): Promise<void> {
    const line = container.querySelector<HTMLElement>(`.changes-diff__line--${type}`);
    if (line === null) throw new Error('no line');
    Range.prototype.getBoundingClientRect = (): DOMRect => new DOMRect();
    const range = document.createRange();
    range.selectNodeContents(line);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    const mac = /Mac/.test(navigator.platform);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', bubbles: true, cancelable: true, ...(mac ? { metaKey: true } : { ctrlKey: true, shiftKey: true }) }));
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  const composer = (): HTMLElement | null => container.querySelector('.review-composer');
  async function add(): Promise<void> {
    await act(async () => {
      composer()?.querySelector('textarea')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    // Adding a note moves focus to the file's header one frame later; a popover opened before that would lose it.
    await act(async () => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
  const markers = (): number => container.querySelectorAll('.changes-diff__marker-button').length;
  async function openShared(mark: string): Promise<void> {
    if (container.querySelector('[aria-label="Hide diff: shared.ts"]') === null) await press(byName('Show diff: shared.ts'));
    await until(() => container.textContent?.includes(`new shared.ts in ${mark}`) === true);
  }

  it('on a removed line of All changes names the base, and is marked only there', async () => {
    await show();
    await choose('All changes');
    await until(() => paths().length === 3);
    await openShared('all default');
    await select('remove');
    expect(composer()?.textContent).toContain('shared.ts:4 (vs origin/trunk)');
    await add();
    expect(buildInsertText(notes)).toBe('1. shared.ts:4 (vs origin/trunk) (removed lines)\n> - old shared.ts in all default');
    expect(markers()).toBe(1);
    await choose('Uncommitted');
    await openShared('uncommitted');
    expect(markers()).toBe(0);
    // Opening it here shows the file, and the comparison stays.
    await press(byName('Show notes'));
    await press(byName('shared.ts:4 (vs origin/trunk)'));
    expect(trigger().textContent).toBe('Uncommitted');
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('on an added line of All changes reads as today and is marked in Uncommitted too', async () => {
    await show();
    await choose('All changes');
    await until(() => paths().length === 3);
    await openShared('all default');
    await select('add');
    await add();
    expect(notes[0].refs[0].compare).toBeUndefined();
    expect(buildInsertText(notes)).toBe('1. shared.ts:4\n> new shared.ts in all default');
  });

  it('in a commit names it, is not checked against the disk, and is marked only in that commit', async () => {
    await show();
    await choose('Commits', C1.subject);
    await until(() => paths().length === 1);
    await openShared('commit aaaaaaa');
    await select('add');
    await add();
    expect(buildInsertText(notes)).toBe('1. shared.ts:4 (commit aaaaaaa)\n> new shared.ts in commit aaaaaaa');
    // Showing the list checks the notes: the file on disk reads differently.
    await press(byName('Show notes'));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(notes[0].refs[0].codeChanged).toBe(false);
    expect(markers()).toBe(1);
    await choose('Commits', C2.subject);
    await openShared('commit bbbbbbb');
    expect(markers()).toBe(0);
    await choose('All changes');
    await openShared('all default');
    expect(markers()).toBe(0);
  });

  it('a note on the working tree opens in Files from a commit, at its line', async () => {
    const ref: NoteRef = { path: 'shared.ts', absolutePath: `${TOP}/shared.ts`, startLine: 1, endLine: 1, side: 'new', quote: [{ type: 'context', text: 'something else' }], codeChanged: false };
    notes = [{ id: 'n', text: 'Why?', refs: [ref] }];
    stored.set(comparisonsKey(scope.id), { '': { view: 'commit', base: null, commit: C1 } });
    await show();
    await press(byName('Show notes'));
    await press(byName('shared.ts:1'));
    await until(() => onReveal.mock.calls.length === 1);
    expect(onReveal).toHaveBeenCalledWith(`${TOP}/shared.ts`, ref);
  });

  it('an open note field keeps its text and its comparison when another one is chosen', async () => {
    await show();
    await choose('All changes');
    await until(() => paths().length === 3);
    await openShared('all default');
    await select('remove');
    await act(async () => {
      const area = composer()?.querySelector('textarea');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'keep me');
      area?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await choose('Uncommitted');
    await until(() => paths().length === 1);
    expect(composer()?.querySelector('textarea')?.value).toBe('keep me');
    await add();
    expect(notes[0]).toMatchObject({ text: 'keep me', refs: [{ compare: { base: TRUNK } }] });
  });
});

describe('held contents (137)', () => {
  const dirty = (path: string): ChangesSnapshotDto => ok({ entries: [file(path)] });
  // A read that is answered when the test says so.
  function later(): { answer(snapshot: ChangesSnapshotDto): Promise<void> } {
    let resolve!: (snapshot: ChangesSnapshotDto) => void;
    const promise = new Promise<ChangesSnapshotDto>((r) => (resolve = r));
    status = () => promise;
    return { answer: (snapshot) => act(async () => resolve(snapshot)) };
  }
  async function mount(worktree: string | null = null): Promise<void> {
    root = createRoot(container);
    await act(async () => root?.render(createElement(Holder, { worktree })));
  }
  const menuItem = async (name: string): Promise<HTMLElement> => {
    await press(byName('Changes options'));
    await until(() => document.querySelector('[role="menu"]') !== null);
    const found = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) => el.textContent?.startsWith(name));
    if (found === undefined) throw new Error(`no item ${name}`);
    return found;
  };

  it('shows the list and the open diff at once on return, then the fresh read, with the git actions waiting for it', async () => {
    await show();
    await press(byName('Show diff: shared.ts'));
    await until(() => container.textContent?.includes('new shared.ts in uncommitted') === true);
    unmount();
    const read = later();
    diff = () => new Promise(() => undefined);
    await mount();
    expect(paths()).toEqual(['shared.ts']);
    expect(container.textContent).toContain('new shared.ts in uncommitted');
    expect(container.textContent).not.toContain('Loading');
    expect(trigger().disabled).toBe(false);
    const commit = await menuItem('Commit');
    expect(commit.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(commit.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Reading changes…');
    expect(commit.querySelector<HTMLElement>('span[title]')?.title).toBe('Reading changes…');
    await press(commit);
    expect(container.querySelector('.changes-panel__form')).toBeNull();
    await until(() => document.querySelector('[role="menu"]')?.contains(document.activeElement) === true);
    await key('Escape');
    await until(() => document.querySelector('[role="menu"]') === null);
    await read.answer(dirty('other.ts'));
    await until(() => paths()[0] === 'other.ts');
    expect((await menuItem('Commit')).getAttribute('aria-disabled')).not.toBe('true');
  });

  it('does not show a list read for another comparison', async () => {
    await show();
    await choose('All changes');
    await until(() => paths().length === 3);
    unmount();
    // The choice changed without this view reading for it.
    await saveComparison(scope.id, null, UNCOMMITTED);
    later();
    await mount();
    expect(paths()).toEqual([]);
    expect(container.textContent).toContain('Loading changes');
  });

  it('keeps each worktree to its own list when answers arrive late', async () => {
    const other = `${TOP}-b`;
    const reads: { worktree: string | null; resolve(s: ChangesSnapshotDto): void }[] = [];
    status = (worktree) => new Promise((resolve) => reads.push({ worktree, resolve }));
    await mount();
    await act(async () => reads[0].resolve(dirty('a.ts')));
    unmount();
    await mount(other);
    expect(paths()).toEqual([]);
    unmount();
    await mount();
    expect(paths()).toEqual(['a.ts']);
    unmount();
    await mount(other);
    // The answers of the views left behind arrive now.
    await act(async () => reads[2].resolve(dirty('late-a.ts')));
    await act(async () => reads[1].resolve(dirty('late-b.ts')));
    expect(paths()).toEqual([]);
    await act(async () => reads[3].resolve(dirty('b.ts')));
    expect(paths()).toEqual(['b.ts']);
    unmount();
    await mount();
    expect(paths()).toEqual(['a.ts']);
  });

  it('keeps each seh project to its own list', async () => {
    const base = scope;
    scope = { ...base, project: 'shop' };
    await show();
    unmount();
    scope = { ...base, project: 'billing' };
    later();
    await mount();
    expect(paths()).toEqual([]);
    unmount();
    scope = { ...base, project: 'shop' };
    await mount();
    expect(paths()).toEqual(['shared.ts']);
  });

  it('shows a held empty state, its count and comparison at once, and says nothing when the read brings the same', async () => {
    status = async () => ok({ entries: [], uncommitted: 0 });
    await show();
    const text = container.querySelector('.changes-panel__state')?.textContent;
    unmount();
    const read = later();
    await mount();
    expect(container.querySelector('.changes-panel__state')?.textContent).toBe(text);
    expect(container.textContent).not.toContain('Loading');
    expect(trigger().textContent).toBe('Uncommitted');
    expect(container.querySelector('.changes-toolbar__count')?.textContent).toContain('0 files');
    const said = (): string => Array.from(container.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).map((el) => el.textContent ?? '').join('|');
    const before = said();
    await read.answer(ok({ entries: [], uncommitted: 0 }));
    expect(said()).toBe(before);
  });

  it('holds an open commit form back until the first read, with no visible text for it', async () => {
    // An open form is kept between mounts in a seh view only.
    scope = { ...scope, project: 'shop' };
    await show();
    await press(await menuItem('Commit'));
    const submit = (): HTMLButtonElement => container.querySelector<HTMLButtonElement>('.changes-panel__actions button')!;
    await act(async () => {
      const area = container.querySelector('.changes-panel__form textarea');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'msg');
      area?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    unmount();
    const read = later();
    await mount();
    expect(submit().getAttribute('aria-disabled')).toBe('true');
    expect(submit().title).toBe('Reading changes…');
    expect(submit().disabled).toBe(false);
    expect(document.getElementById(submit().getAttribute('aria-describedby') ?? '')?.textContent).toBe('Reading changes…');
    expect(container.querySelector('.changes-panel__form')?.textContent).not.toContain('Reading changes');
    await press(submit());
    expect(committed).toEqual([]);
    await read.answer(dirty('shared.ts'));
    expect(submit().getAttribute('aria-disabled')).toBe('false');
    await press(submit());
    await until(() => committed.length === 1);
  });

  it('shows a failed read in place, and the last list without the error on the next return', async () => {
    await show();
    unmount();
    status = async () => ({ ...EMPTY_SNAPSHOT, state: 'error', message: 'index locked' });
    await mount();
    await until(() => container.textContent?.includes('index locked') === true);
    unmount();
    later();
    await mount();
    expect(paths()).toEqual(['shared.ts']);
    expect(container.textContent).not.toContain('index locked');
  });
});
