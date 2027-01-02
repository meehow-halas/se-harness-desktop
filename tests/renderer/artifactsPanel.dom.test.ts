// @vitest-environment jsdom
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtifactsPanel } from '../../src/renderer/artifacts/ArtifactsPanel';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { setArtifactsFolders, setArtifactsPreview } from '../../src/renderer/worktrees/viewState';
import { ARTIFACT_DRAG_TYPE, type ArtifactNodeDto, type ArtifactTreeDto } from '../../src/shared/artifacts';
import { itemKeys, itemText } from './menuItemText';

// DOM test (075): the Artifacts pane with the artifacts bridge replaced by a fake.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function node(ref: string, over: Partial<ArtifactNodeDto> = {}): ArtifactNodeDto {
  return { ref, kind: ref.endsWith('/') ? 'folder' : 'file', scope: 'project', owner: 'Proj', context: false, version: 1, ...over };
}

let root: Root | null = null;
let container: HTMLDivElement;
let tree: ArtifactTreeDto;
let changed: (() => void) | null;
let written: string[];
let setContextImpl: (ref: string, on: boolean, version: number) => Promise<ArtifactNodeDto>;
let reads: string[];
let contextState: () => 'none' | 'same' | 'changed' | 'error';
let exportCalls: (string[] | null)[];
let exportImpl: () => Promise<unknown>;

beforeEach(() => {
  // The tree memory outlives a test: start every test from a collapsed tree with no preview.
  for (const key of ['session:x', 'project:x']) {
    setArtifactsFolders(key, []);
    setArtifactsPreview(key, null);
  }
  vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
  container = document.createElement('div');
  document.body.appendChild(container);
  tree = { supported: true, nodes: [node('artifact:/notes/'), node('artifact:/notes/a b.md', { scope: 'session', owner: 'Sess' }), node('artifact:/plan.md')] };
  changed = null;
  written = [];
  reads = [];
  contextState = () => 'none';
  exportCalls = [];
  exportImpl = async () => ({ status: 'saved', name: 'out.zip' });
  setContextImpl = async (ref, on, version) => ({ ...(tree.nodes.find((n) => n.ref === ref) as ArtifactNodeDto), context: on, version: version + 1 });
  (window as { seh?: unknown }).seh = {
    settings: { get: async (_k: string, f: unknown) => f, set: async () => undefined },
    sessions: { onChanged: () => () => undefined },
    clipboard: { writeText: async (t: string) => void written.push(t) },
    artifacts: {
      tree: async () => tree,
      read: async (_s: unknown, ref: string) => {
        reads.push(ref);
        return { content: `# Hello ${ref}`, version: 1 };
      },
      setContext: (_s: unknown, ref: string, on: boolean, version: number) => setContextImpl(ref, on, version),
      contextState: async () => contextState(),
      exportNodes: async (_s: unknown, refs: string[] | null) => {
        exportCalls.push(refs);
        return exportImpl();
      },
      onChanged: (l: () => void) => {
        changed = l;
        return () => undefined;
      },
    },
  };
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  document.body.innerHTML = '';
  delete (window as { seh?: unknown }).seh;
  vi.unstubAllGlobals();
});

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}
async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, element));
  });
  await settle();
}
const panel = (mode: 'session' | 'scope' = 'session') => createElement(ArtifactsPanel, { scope: { kind: mode === 'session' ? 'session' : 'project', id: 'x' }, mode });
const row = (ref: string): HTMLElement => container.querySelector<HTMLElement>(`[data-ref="${CSS.escape(ref)}"]`) as HTMLElement;
const click = async (el: HTMLElement, init: MouseEventInit = {}): Promise<void> => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
  });
  await settle();
};

describe('Artifacts pane (075)', () => {
  it('shows each node with its scope icon and owner tooltip, and no editing control', async () => {
    await render(panel());
    await click(row('artifact:/notes/'), {});
    await act(async () => row('artifact:/notes/').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    expect(row('artifact:/notes/a b.md').title).toBe('Session: Sess');
    expect(row('artifact:/notes/a b.md').getAttribute('aria-label')).toBe('a b.md, Session');
    expect(row('artifact:/plan.md').getAttribute('aria-label')).toBe('plan.md, Project');
    const names = Array.from(container.querySelectorAll('button')).map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    expect(names.join('|')).not.toMatch(/create|rename|delete|move|new|edit/i);
  });

  it('shows the empty state without a create button', async () => {
    tree = { supported: true, nodes: [] };
    await render(panel());
    expect(container.textContent).toContain('No artifacts yet. Ask the agent to keep a note, plan or report here.');
    expect(container.querySelector('[role="tree"]')).toBeNull();
    expect(container.textContent).toContain('Select an artifact to preview it.');
  });

  it('previews a clicked file as markdown and shows "removed" when a live update drops it, keeping the tree', async () => {
    await render(panel());
    await click(row('artifact:/plan.md'));
    expect(container.querySelector('.files-preview__markdown-body h1')?.textContent).toContain('Hello artifact:/plan.md');
    tree = { supported: true, nodes: tree.nodes.filter((n) => n.ref !== 'artifact:/plan.md') };
    await act(async () => changed?.());
    await settle();
    expect(container.querySelector('[role="status"]')?.textContent).toContain('This artifact was removed.');
    expect(row('artifact:/notes/')).not.toBeNull();
  });

  it('drags the selection as space-separated references with the artifact drag type', async () => {
    await render(panel());
    await click(row('artifact:/plan.md'));
    await click(row('artifact:/notes/'), { metaKey: true });
    const data: Record<string, string> = {};
    const dataTransfer = { setData: (t: string, v: string) => void (data[t] = v), setDragImage: () => undefined, effectAllowed: '' };
    const event = new Event('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
    await act(async () => row('artifact:/plan.md').dispatchEvent(event));
    expect(JSON.parse(data[ARTIFACT_DRAG_TYPE] as string)).toEqual(['artifact:/notes/', 'artifact:/plan.md']);
    expect(row('artifact:/plan.md').getAttribute('draggable')).toBe('true');
  });

  it('copies the reference through the context menu, quoting a name with a space', async () => {
    await render(panel('scope'));
    await act(async () => row('artifact:/notes/').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    await act(async () => {
      row('artifact:/notes/a b.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    });
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(items.map(itemText)).toEqual(['Copy reference', 'Export as .md…']);
    expect(itemKeys()).toEqual([['Copy reference', 'C'], ['Export as .md…', 'E']]);
    await act(async () => items[0].click());
    await settle();
    expect(written).toEqual(["'artifact:/notes/a b.md' "]);
    expect(row('artifact:/plan.md').getAttribute('draggable')).toBe('false');
  });

  it('offers nothing to drag and an aria-disabled "Copy reference" in an unsupported session, but keeps the switch enabled', async () => {
    tree = { ...tree, supported: false };
    await render(panel());
    const banner = container.textContent ?? '';
    expect(banner).toContain('References need Claude Code or omp. Browsing and preview still work.');
    expect(row('artifact:/plan.md').getAttribute('draggable')).toBe('false');
    await act(async () => {
      row('artifact:/plan.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    });
    const item = document.body.querySelector<HTMLElement>('[role="menuitem"]') as HTMLElement;
    expect(item.getAttribute('aria-disabled')).toBe('true');
    const describedBy = item.getAttribute('aria-describedby') as string;
    expect(document.getElementById(describedBy)?.textContent).toContain('References need Claude Code or omp');
    await act(async () => item.click());
    expect(written).toEqual([]);
    const sw = row('artifact:/plan.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    expect(sw.disabled).toBe(false);
    expect(sw.getAttribute('aria-label')).toBe('Include in agent context: plan.md');
  });

  it('turns the context flag with the node version', async () => {
    const calls: [string, boolean, number][] = [];
    setContextImpl = async (ref, on, version) => {
      calls.push([ref, on, version]);
      tree = { ...tree, nodes: tree.nodes.map((n) => (n.ref === ref ? { ...n, context: on, version: version + 1 } : n)) };
      return tree.nodes.find((n) => n.ref === ref) as ArtifactNodeDto;
    };
    tree = { ...tree, nodes: tree.nodes.map((n) => (n.ref === 'artifact:/plan.md' ? { ...n, version: 7 } : n)) };
    await render(panel());
    const sw = row('artifact:/plan.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    await act(async () => sw.click());
    await settle();
    expect(calls).toEqual([['artifact:/plan.md', true, 7]]);
    expect((row('artifact:/plan.md').querySelector('input[role="switch"]') as HTMLInputElement).checked).toBe(true);
  });

  it('on a stale version shows "Artifact changed. Reloaded.", reloads and shows the reloaded flag', async () => {
    setContextImpl = async () => {
      tree = { ...tree, nodes: tree.nodes.map((n) => (n.ref === 'artifact:/plan.md' ? { ...n, context: true, version: 9 } : n)) };
      throw new Error('artifact changed since you read it — read again');
    };
    await render(panel());
    const sw = row('artifact:/plan.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    await act(async () => sw.click());
    await settle();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Artifact changed. Reloaded.');
    const after = row('artifact:/plan.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    expect(after.checked).toBe(true);
    expect(after.disabled).toBe(false);
  });

  it('shows a retry banner instead of the tree on a first-load error', async () => {
    (window as unknown as { seh: { artifacts: { tree(): Promise<ArtifactTreeDto> } } }).seh.artifacts.tree = async () => {
      throw new Error('boom');
    };
    await render(panel());
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Can't read the artifacts. boom");
    expect(Array.from(container.querySelectorAll('button')).some((b) => b.textContent === 'Retry')).toBe(true);
    expect(container.querySelector('[role="tree"]')).toBeNull();
  });

  const key = async (el: HTMLElement, k: string, init: KeyboardEventInit = {}): Promise<void> => {
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
    });
    await settle();
  };
  const tabbable = (): string[] =>
    Array.from(container.querySelectorAll<HTMLElement>('[role="treeitem"]')).filter((r) => r.tabIndex === 0).map((r) => r.dataset.ref as string);

  it('keeps exactly one treeitem in the tab order when the focused row disappears by collapsing its folder', async () => {
    await render(panel());
    await act(async () => row('artifact:/notes/').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    await click(row('artifact:/notes/a b.md'));
    expect(tabbable()).toEqual(['artifact:/notes/a b.md']);
    await click(row('artifact:/notes/').querySelector('.files-row__chevron') as HTMLElement);
    expect(row('artifact:/notes/a b.md')).toBeNull();
    expect(tabbable()).toEqual(['artifact:/notes/']);
    const sw = row('artifact:/plan.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    expect(sw.tabIndex).toBe(-1);
    expect((row('artifact:/notes/').querySelector('input[role="switch"]') as HTMLInputElement).tabIndex).not.toBe(-1);
  });

  it('moves with the arrow keys, expands and collapses folders, and Home/End jump to the ends', async () => {
    await render(panel());
    const first = row('artifact:/notes/');
    await act(async () => first.focus());
    await key(first, 'ArrowRight');
    expect(row('artifact:/notes/a b.md')).not.toBeNull();
    await key(first, 'ArrowRight');
    expect(document.activeElement).toBe(row('artifact:/notes/a b.md'));
    await key(row('artifact:/notes/a b.md'), 'ArrowLeft');
    expect(document.activeElement).toBe(first);
    await key(first, 'ArrowLeft');
    expect(row('artifact:/notes/a b.md')).toBeNull();
    await key(first, 'End');
    expect(document.activeElement).toBe(row('artifact:/plan.md'));
    await key(row('artifact:/plan.md'), 'ArrowUp');
    expect(document.activeElement).toBe(first);
    await key(first, 'ArrowDown');
    await key(row('artifact:/plan.md'), 'Home');
    expect(document.activeElement).toBe(first);
  });

  it('opens the row menu with Shift+F10', async () => {
    await render(panel());
    const first = row('artifact:/plan.md');
    await act(async () => first.focus());
    await key(first, 'F10', { shiftKey: true });
    expect(Array.from(document.querySelectorAll('[role="menuitem"]')).some((i) => itemText(i) === 'Copy reference')).toBe(true);
  });

  it('does not select the row or change the preview when its context switch is used', async () => {
    await render(panel());
    await click(row('artifact:/plan.md'));
    const before = reads.length;
    const sw = row('artifact:/notes/').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    await click(sw);
    expect(row('artifact:/notes/').getAttribute('aria-selected')).toBe('false');
    expect(row('artifact:/plan.md').getAttribute('aria-selected')).toBe('true');
    expect(reads.length).toBe(before);
  });
});

describe('Agent context notice (076)', () => {
  const banner = (): HTMLElement | null => container.querySelector('.banner[role="status"]:not(#none)') as HTMLElement | null;
  const changedBanner = (): HTMLElement | null => Array.from(container.querySelectorAll<HTMLElement>('.banner[role="status"]')).find((b) => b.textContent?.includes('Agent context changed since the session started')) ?? null;

  it('shows the status banner naming the command only when the state is changed, and hides it again when it returns', async () => {
    await render(panel());
    expect(changedBanner()).toBeNull();
    contextState = () => 'changed';
    await act(async () => changed?.());
    await settle();
    const b = changedBanner() as HTMLElement;
    expect(b.getAttribute('role')).toBe('status');
    expect(b.querySelector('code')?.textContent).toBe('sehd artifact context');
    expect(b.querySelector('button')).toBeNull();
    contextState = () => 'same';
    await act(async () => changed?.());
    await settle();
    expect(changedBanner()).toBeNull();
    expect(banner()).toBeNull();
  });

  it('shows no banner in a project or workspace tab even when the bridge says changed', async () => {
    contextState = () => 'changed';
    await render(panel('scope'));
    expect(changedBanner()).toBeNull();
  });

  it('shows the read error as a separate alert without Retry, hides the changed banner meanwhile, and clears it on success', async () => {
    contextState = () => 'error';
    await render(panel());
    const alert = Array.from(container.querySelectorAll<HTMLElement>('.banner[role="alert"]')).find((b) => b.textContent === 'Could not read the artifact context.');
    expect(alert).toBeDefined();
    expect(alert?.querySelector('button')).toBeNull();
    expect(changedBanner()).toBeNull();
    contextState = () => 'changed';
    await act(async () => changed?.());
    await settle();
    expect(container.textContent).not.toContain('Could not read the artifact context.');
    expect(changedBanner()).not.toBeNull();
  });

  it('keeps the switch of a node under a context-on folder focusable, aria-disabled, described by its reason, and inert', async () => {
    tree = { supported: true, nodes: [node('artifact:/notes/', { context: true }), node('artifact:/notes/a.md', { context: false }), node('artifact:/plan.md')] };
    await render(panel());
    await act(async () => row('artifact:/notes/').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    const sw = row('artifact:/notes/a.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    expect(sw.getAttribute('aria-disabled')).toBe('true');
    expect(sw.disabled).toBe(false);
    const reason = document.getElementById(sw.getAttribute('aria-describedby') as string);
    expect(reason?.textContent).toBe('Included through the parent folder notes');
    const calls: string[] = [];
    setContextImpl = async (ref, on, version) => {
      calls.push(ref);
      return { ...(tree.nodes.find((n) => n.ref === ref) as ArtifactNodeDto), context: on, version };
    };
    await click(sw);
    await act(async () => {
      sw.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      sw.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
    });
    await settle();
    expect(calls).toEqual([]);
    // The folder's own switch and a node outside it stay active.
    const folderSw = row('artifact:/notes/').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    expect(folderSw.getAttribute('aria-disabled')).toBeNull();
    expect((row('artifact:/plan.md').querySelector('input[role="switch"]') as HTMLInputElement).getAttribute('aria-disabled')).toBeNull();
  });
});

describe('Artifacts pane export (078)', () => {
  const menuLabels = (): string[] => Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')).map(itemText);
  const openMenu = async (el: HTMLElement): Promise<void> => {
    await act(async () => {
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    });
  };
  const item = (label: string): HTMLElement => Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((i) => itemText(i) === label) as HTMLElement;
  const toolbar = (): HTMLElement => Array.from(container.querySelectorAll<HTMLElement>('.list-actions button')).find((b) => /Export all visible|Exporting/.test(b.textContent ?? '')) as HTMLElement;

  it('labels the entry by what is selected: file, folder, several nodes', async () => {
    await render(panel('scope'));
    await openMenu(row('artifact:/notes/'));
    expect(menuLabels()).toEqual(['Copy reference', 'Export folder as .zip…']);
    await act(async () => item('Export folder as .zip…').click());
    await settle();
    expect(exportCalls).toEqual([['artifact:/notes/']]);
    await click(row('artifact:/plan.md'), { metaKey: true });
    await openMenu(row('artifact:/plan.md'));
    expect(menuLabels()).toEqual(['Copy reference', 'Export 2 items as .zip…']);
  });

  it('exports all visible from the toolbar, shows the success toast and returns focus to the button', async () => {
    await render(panel('scope'));
    const button = toolbar();
    await act(async () => button.focus());
    await click(button);
    expect(exportCalls).toEqual([null]);
    expect(document.body.textContent).toContain('Exported to out.zip');
    await act(async () => new Promise((r) => requestAnimationFrame(() => r(null))));
    expect(document.activeElement).toBe(button);
  });

  it('a cancelled dialog shows no message; a failure shows a toast whose Try again repeats the same export', async () => {
    await render(panel('scope'));
    exportImpl = async () => ({ status: 'cancelled' });
    await click(toolbar());
    expect(document.body.textContent).not.toMatch(/Exported|Export failed/);
    exportImpl = async () => {
      throw new Error("Error invoking remote method 'artifacts:export': Error: disk full");
    };
    await click(toolbar());
    expect(document.body.textContent).toContain('Export failed: disk full');
    exportImpl = async () => ({ status: 'saved', name: 'again.zip' });
    const retry = Array.from(document.body.querySelectorAll<HTMLElement>('button')).find((b) => b.textContent === 'Try again') as HTMLElement;
    await click(retry);
    expect(exportCalls).toEqual([null, null, null]);
    expect(document.body.textContent).toContain('Exported to again.zip');
  });

  it('shows "Exporting…" with aria-busy while the dialog is open and runs one export at a time', async () => {
    await render(panel('scope'));
    let release: (v: unknown) => void = () => undefined;
    exportImpl = () => new Promise((resolve) => { release = resolve; });
    await click(toolbar());
    expect(toolbar().textContent).toBe('Exporting…');
    expect(toolbar().getAttribute('aria-busy')).toBe('true');
    await click(toolbar());
    expect(exportCalls).toHaveLength(1);
    await act(async () => release({ status: 'cancelled' }));
    await settle();
    expect(toolbar().textContent).toBe('Export all visible…');
  });

  it('offers "Export all visible…" on empty space, and keeps entries aria-disabled with the reason when there is no file', async () => {
    tree = { supported: true, nodes: [node('artifact:/empty/')] };
    await render(panel('scope'));
    expect(toolbar().getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(toolbar().getAttribute('aria-describedby') as string)?.textContent).toBe('Nothing to export');
    await click(toolbar());
    expect(exportCalls).toEqual([]);
    await openMenu(row('artifact:/empty/'));
    expect(item('Export folder as .zip…').getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(item('Export folder as .zip…').getAttribute('aria-describedby') as string)?.textContent).toBe('Nothing to export');
    await act(async () => item('Export folder as .zip…').click());
    expect(exportCalls).toEqual([]);
  });

  it('opens a menu with only "Export all visible…" on empty space of the tree', async () => {
    await render(panel('scope'));
    await openMenu(container.querySelector('.files-panel__tree') as HTMLElement);
    expect(menuLabels()).toEqual(['Export all visible…']);
  });
});


describe('Artifacts tree scope icons and context switch (081, 084)', () => {
  const HELP_CONTEXT = 'An agent receives this artifact when its session starts. Changes do not apply to sessions already running.';
  // Keyboard focus (a key press first, so focus counts as visible) opens React Aria's tooltip.
  const focusByKeyboard = async (el: HTMLElement): Promise<void> => {
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      el.focus();
    });
    await settle();
  };
  const tooltips = (): string[] => Array.from(document.querySelectorAll('[role="tooltip"]')).map((t) => t.textContent ?? '');
  const scopeIcon = (ref: string): HTMLElement => row(ref).querySelector('[role="img"]') as HTMLElement;

  it('has no column header and no text scope badge', async () => {
    await render(panel());
    expect(container.querySelector('.artifacts-columns')).toBeNull();
    expect(container.textContent).not.toContain('Scope');
    expect(container.querySelector('.chip')).toBeNull();
    const treeEl = container.querySelector('[role="tree"]') as HTMLElement;
    expect(Array.from(treeEl.children).every((c) => c.getAttribute('role') === 'treeitem')).toBe(true);
    // The row text is only the name: no Project / Workspace / Session word.
    expect(row('artifact:/plan.md').textContent).toBe('plan.md');
  });

  it('gives each scope its own icon shape, tooltip and accessible name with the owner', async () => {
    tree = {
      supported: true,
      nodes: [node('artifact:/p.md', { owner: '' }), node('artifact:/w.md', { scope: 'workspace', owner: 'Work' }), node('artifact:/s.md', { scope: 'session', owner: 'Sess' })],
    };
    await render(panel());
    const expected: Array<[string, string, string]> = [
      ['artifact:/p.md', 'package', 'Project: visible to the whole project'],
      ['artifact:/w.md', 'layers', 'Workspace: visible in this workspace and its sessions (Work)'],
      ['artifact:/s.md', 'terminal', 'Session: visible only in this session (Sess)'],
    ];
    for (const [ref, glyph, text] of expected) {
      const icon = scopeIcon(ref);
      expect(icon.getAttribute('aria-label')).toBe(text);
      expect(icon.getAttribute('title')).toBe(text);
      expect(icon.querySelector('[data-icon]')?.getAttribute('data-icon')).toBe(glyph);
      expect(icon.hasAttribute('tabindex')).toBe(false);
    }
    // The icon comes right before the switch.
    const children = Array.from(row('artifact:/p.md').children);
    const iconAt = children.indexOf(scopeIcon('artifact:/p.md'));
    expect(children[iconAt + 1]?.querySelector('input[role="switch"]')).not.toBeNull();
  });

  it('keeps the scope word in the row accessible name', async () => {
    tree = { supported: true, nodes: [node('artifact:/s.md', { scope: 'session' })] };
    await render(panel());
    expect(row('artifact:/s.md').getAttribute('aria-label')).toBe('s.md, Session');
  });

  it('explains the switch on keyboard focus without changing its accessible name, and adds no tab stop in the tree', async () => {
    await render(panel());
    const sw = row('artifact:/plan.md').querySelector<HTMLInputElement>('input[role="switch"]') as HTMLInputElement;
    expect(sw.getAttribute('aria-label')).toBe('Include in agent context: plan.md');
    await focusByKeyboard(sw);
    expect(tooltips()).toEqual([HELP_CONTEXT]);
    expect(sw.getAttribute('aria-label')).toBe('Include in agent context: plan.md');
    const treeEl = container.querySelector('[role="tree"]') as HTMLElement;
    const stops = Array.from(treeEl.querySelectorAll<HTMLElement>('[tabindex], input, button')).filter((e) => e.tabIndex >= 0);
    expect(stops.map((e) => e.getAttribute('role') ?? e.tagName)).toEqual(['treeitem', 'switch']);
  });
});

describe('Artifacts pane refresh (078 follow-up)', () => {
  it('the refresh button compares the agent context again, not only the tree', async () => {
    let state: 'changed' | 'same' = 'changed';
    contextState = () => state;
    await render(panel());
    expect(container.textContent).toContain('Agent context changed since the session started');
    state = 'same';
    await click(container.querySelector('button[aria-label="Refresh artifacts"]') as HTMLElement);
    expect(container.textContent).not.toContain('Agent context changed since the session started');
  });
});


describe('held tree (137)', () => {
  function later(): (next: ArtifactTreeDto) => Promise<void> {
    let resolve!: (next: ArtifactTreeDto) => void;
    const promise = new Promise<ArtifactTreeDto>((r) => (resolve = r));
    (window as unknown as { seh: { artifacts: { tree(): Promise<ArtifactTreeDto> } } }).seh.artifacts.tree = () => promise;
    return async (next) => {
      await act(async () => resolve(next));
      await settle();
    };
  }
  const leave = (): void => {
    act(() => root?.unmount());
    root = null;
  };

  it('shows the last tree in the first render of a return, then the fresh one, keeping focus and selection', async () => {
    await render(panel());
    await click(row('artifact:/plan.md'));
    leave();
    const answer = later();
    root = createRoot(container);
    await act(async () => root?.render(createElement(ToastProvider, null, panel())));
    expect(row('artifact:/plan.md')).not.toBeNull();
    expect(container.querySelector('.files-panel__skeleton')).toBeNull();
    await click(row('artifact:/plan.md'));
    act(() => row('artifact:/plan.md').focus());
    await answer({ supported: true, nodes: [...tree.nodes, node('artifact:/zzz.md')] });
    expect(row('artifact:/zzz.md')).not.toBeNull();
    expect(document.activeElement).toBe(row('artifact:/plan.md'));
    expect(row('artifact:/plan.md').getAttribute('aria-selected')).toBe('true');
  });

  it('puts focus on the list when the fresh tree no longer holds the focused row', async () => {
    await render(panel());
    leave();
    const answer = later();
    root = createRoot(container);
    await act(async () => root?.render(createElement(ToastProvider, null, panel())));
    act(() => row('artifact:/plan.md').focus());
    await answer({ supported: true, nodes: tree.nodes.filter((n) => n.ref !== 'artifact:/plan.md') });
    expect(document.activeElement).toBe(row('artifact:/notes/'));
  });

  it('does not say an artifact is gone before the fresh read, and opens one created since', async () => {
    await render(panel());
    leave();
    setArtifactsPreview('session:x', 'artifact:/new.md');
    const answer = later();
    root = createRoot(container);
    await act(async () => root?.render(createElement(ToastProvider, null, panel())));
    expect(container.textContent).not.toContain('This artifact was removed.');
    await answer({ supported: true, nodes: [...tree.nodes, node('artifact:/new.md')] });
    expect(container.querySelector('.files-preview__markdown-body h1')?.textContent).toContain('Hello artifact:/new.md');
  });

  it('keeps each scope to its own tree', async () => {
    await render(panel());
    leave();
    later();
    await act(async () => {
      root = createRoot(container);
      root.render(createElement(ToastProvider, null, panel('scope')));
    });
    expect(row('artifact:/plan.md')).toBeNull();
    expect(container.querySelector('.files-panel__skeleton')).not.toBeNull();
  });
});
