// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionLimitSection } from '../../src/renderer/projects/SessionLimitSection';
import { projectSessionLimitKey, workspaceSessionLimitKey } from '../../src/shared/sessionLimit';

// DOM tests (045): the project Overview limit section, with the window bridge replaced by a fake.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.restoreAllMocks();
});

interface Bridge {
  stored: Map<string, unknown>;
  set: ReturnType<typeof vi.fn>;
}

// The stored settings are a map; `set` writes it unless `failNext` is set.
function bridge(initial: Record<string, unknown>, failSet = false): Bridge {
  const stored = new Map<string, unknown>(Object.entries(initial));
  const set = vi.fn(async (key: string, value: unknown) => {
    if (failSet) throw new Error('refused');
    stored.set(key, value);
  });
  (window as { seh?: unknown }).seh = {
    settings: {
      get: async (key: string, fallback: unknown) => (stored.has(key) ? stored.get(key) : fallback),
      set,
    },
    projects: {
      listWorkspaces: async () => [{ id: 'w1', projectId: 'p1', name: 'Main', harnessProfileId: 'h', directory: null, x: 0, y: 0, width: 1, height: 1, directoryMissing: false }],
    },
    sessions: { onChanged: () => () => undefined },
  };
  return { stored, set };
}

async function mount(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(SessionLimitSection, { projectId: 'p1' }));
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function input(id: string): HTMLInputElement {
  const el = container.querySelector<HTMLInputElement>(`input#${id}`);
  if (!el) throw new Error(`no input ${id}`);
  return el;
}

async function type(el: HTMLInputElement, text: string): Promise<void> {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function blur(el: HTMLInputElement): Promise<void> {
  // Blur only fires on an element that had focus.
  await act(async () => {
    el.focus();
  });
  await act(async () => {
    el.blur();
  });
  await act(async () => {
    await Promise.resolve();
  });
}

async function enter(el: HTMLInputElement): Promise<void> {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await act(async () => {
    await Promise.resolve();
  });
}

const PROJECT = 'session-limit-project';
const WORKSPACE = 'session-limit-workspace-w1';

describe('project session limit section (045)', () => {
  it('an inheriting field shows the inherited value as placeholder and names the global source', async () => {
    bridge({});
    await mount();
    expect(input(PROJECT).value).toBe('');
    expect(input(PROJECT).placeholder).toBe('30');
    expect(container.textContent).toContain('Inherited from global: 30');
    expect(input(WORKSPACE).placeholder).toBe('30');
  });

  it('a workspace under a project override names the project as its source', async () => {
    bridge({ [projectSessionLimitKey('p1')]: 8 });
    await mount();
    expect(input(WORKSPACE).placeholder).toBe('8');
    expect(container.textContent).toContain('Inherited from project: 8');
  });

  it('an invalid value shows the error and saves nothing', async () => {
    const { set } = bridge({});
    await mount();
    await type(input(PROJECT), '150');
    await blur(input(PROJECT));
    expect(set).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Enter a whole number from 0 to 100.');
  });

  it('Enter saves once; the blur that follows does not write the same value again', async () => {
    const { set, stored } = bridge({});
    await mount();
    await type(input(PROJECT), '7');
    await enter(input(PROJECT));
    await blur(input(PROJECT));
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(projectSessionLimitKey('p1'), 7);
    expect(stored.get(projectSessionLimitKey('p1'))).toBe(7);
  });

  it('a failed save restores the field to the last saved value (empty while inheriting)', async () => {
    bridge({}, true);
    await mount();
    await type(input(WORKSPACE), '12');
    await blur(input(WORKSPACE));
    expect(input(WORKSPACE).value).toBe('');
    expect(container.textContent).toContain('The session limit could not be saved.');
  });

  it('Use inherited clears the override and returns focus to the field', async () => {
    const { stored } = bridge({ [workspaceSessionLimitKey('w1')]: 5 });
    await mount();
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Use inherited');
    if (!button) throw new Error('no Use inherited button');
    await act(async () => {
      button.click();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(stored.get(workspaceSessionLimitKey('w1'))).toBeNull();
    expect(document.activeElement).toBe(input(WORKSPACE));
  });
});
