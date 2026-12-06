// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProjectDialog } from '../../src/renderer/projects/dialogs';
import type { HarnessProfileDto } from '../../src/shared/api';

// A new project starts with the default harness: the profile flagged isDefault is the one selected in the dialog.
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
});

function profile(id: string, name: string, isDefault: boolean): HarnessProfileDto {
  return {
    id,
    name,
    builtIn: null,
    command: name.toLowerCase(),
    args: [],
    env: {},
    icon: '',
    defaultModel: null,
    modelTemplate: '',
    promptTemplate: '',
    usageAdapter: '',
    provider: null,
    resolvedPath: null,
    detectedVersion: null,
    isDefault,
    status: { level: 'ready', reason: null },
  } as HarnessProfileDto;
}

describe('new project harness (default harness)', () => {
  it('starts on the profile flagged as the default, not on the first one', async () => {
    const profiles = [profile('a', 'Alpha', false), profile('b', 'Beta', true)];
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ProjectDialog, { project: null, profiles, onSave: async () => undefined, onClose: () => undefined }));
    });
    const trigger = document.querySelector<HTMLElement>('#project-harness .select__value');
    expect(trigger?.textContent).toBe('Beta');
  });
});
