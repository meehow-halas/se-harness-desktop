// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { relativeUnder } from '../../src/shared/revealPath';
import { EMPTY_NOTES_STATE } from '../../src/shared/reviewNotes';

// DOM tests (059): the path a Files note carries is relative to the session's folder when the file is inside it, else
// absolute, using the same rule as 058. Two session layouts with fixture names that differ from the defaults.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function chord(): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    code: 'KeyL',
    ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }),
    bubbles: true,
    cancelable: true,
  });
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

// A whole-file chord in a file of the session's folder, with the folder's root as the session's root.
async function wholeFileRefPath(sessionRoot: string, absolutePath: string, root: Root, host: HTMLElement): Promise<string> {
  const setComposer = vi.fn();
  const api = { state: EMPTY_NOTES_STATE, add: vi.fn(), edit: vi.fn(), remove: vi.fn(), clear: vi.fn(), markInserted: vi.fn(), restore: vi.fn(), replaceRefs: vi.fn(), draft: '', setDraft: vi.fn(), composer: null, setComposer } as unknown as ReviewNotesApi;
  const scope: ShellScopeDto = { kind: 'session', id: 'sess-paths' };
  const entry: FileEntryDto = { name: 'notes.md', path: absolutePath.slice(sessionRoot.length + 1), absolutePath, kind: 'file', ignored: false };
  (window as { seh?: unknown }).seh = {
    files: {
      readPreview: async () => ({ kind: 'text', text: '# Heading', size: 9, mtimeMs: 1 }),
      relativeTo: async (_scope: ShellScopeDto, abs: string) => relativeUnder(sessionRoot, abs),
      onChanged: () => () => undefined,
    },
  };
  await act(async () => {
    root.render(createElement(FilePreviewer, { scope, entry, notes: api }));
  });
  await flush();
  const region = host.querySelector<HTMLElement>('.files-preview__content');
  if (region === null) throw new Error('no preview content');
  region.focus();
  await act(async () => {
    region.dispatchEvent(chord());
  });
  await flush();
  const composer = setComposer.mock.calls[0]?.[0] as ComposerState | undefined;
  if (composer === undefined) throw new Error('no composer opened');
  return composer.refs[0].path;
}

describe('Files note paths (059): session in a repository subfolder, and session outside any repository', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete (window as { seh?: unknown }).seh;
  });

  it('a session folder inside a repository: a file inside it is relative to that folder', async () => {
    const path = await wholeFileRefPath('/srv/monorepo/tools/field-run', '/srv/monorepo/tools/field-run/docs/notes.md', root, host);
    expect(path).toBe('docs/notes.md');
  });

  it('a session folder inside a repository: a file elsewhere in the repository is absolute', async () => {
    const path = await wholeFileRefPath('/srv/monorepo/tools/field-run', '/srv/monorepo/shared/notes.md', root, host);
    expect(path).toBe('/srv/monorepo/shared/notes.md');
  });

  it('a session outside any repository: a file inside its folder is relative, a file outside is absolute', async () => {
    const inside = await wholeFileRefPath('/srv/loose-session', '/srv/loose-session/scratch/notes.md', root, host);
    expect(inside).toBe('scratch/notes.md');
    const outside = await wholeFileRefPath('/srv/loose-session', '/home/other/notes.md', root, host);
    expect(outside).toBe('/home/other/notes.md');
  });
});
