// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HarnessRow } from '../../src/renderer/settings/HarnessesView';
import type { HarnessProfileDto } from '../../src/shared/api';

const row = (level: 'ready' | 'unavailable', reason: string | null) =>
  renderToStaticMarkup(
    createElement(HarnessRow, {
      profile: { id: 'x', name: 'Mine', command: 'my-cli', resolvedPath: '/opt/my-cli', status: { level, reason } } as HarnessProfileDto,
      onEdit: () => undefined,
      onDelete: () => undefined,
    }),
  );

describe('harness row (017)', () => {
  it('shows name, command, status with its reason, and only a "..." button for the actions', () => {
    const html = row('unavailable', 'not found on PATH');
    expect(html).toContain('>Mine</button>');
    expect(html).toContain('my-cli');
    expect(html).toContain('Unavailable');
    expect(html).toContain('not found on PATH');
    expect(html).toContain('aria-label="Actions for Mine"');
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(row('ready', null)).toContain('Ready');
  });

  // The name button covers the whole row, so only its tooltip is reachable by the pointer.
  it('puts the full resolved path in the tooltip of the covering button', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(HarnessRow, { profile: { id: 'x', name: 'Mine', command: 'my-cli', resolvedPath: '/opt/my-cli', status: { level: 'ready', reason: null } } as HarnessProfileDto, onEdit: () => undefined, onDelete: () => undefined }));
    });
    container.querySelector<HTMLButtonElement>('.harness-row__name')?.focus();
    await act(async () => undefined);
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe('/opt/my-cli');
    await act(async () => root.unmount());
    container.remove();
  });
});
