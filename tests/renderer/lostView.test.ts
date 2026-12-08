import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { canSendInput } from '../../src/renderer/terminal/TerminalView';
import { LostView } from '../../src/renderer/sessions/LostView';
import type { SessionDto } from '../../src/shared/api';

// Rendered to static markup (no DOM needed). Checks the text a user and assistive technology get from the lost view.

const lost: SessionDto = {
  id: 's1',
  workspaceId: 'w',
  harnessProfileId: 'p',
  name: 'Review',
  status: 'lost',
  exitCode: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  endedAt: null,
};

const screen = (count: number): string =>
  Array.from({ length: count }, (_, i) => `row-${String(i + 1).padStart(2, '0')}`).join('\n') + '\n';

describe('LostView (006 D15)', () => {
  it('says the session ended with no live terminal, and where its history is', () => {
    const html = renderToStaticMarkup(createElement(LostView, { session: lost, lastScreen: screen(2) }));
    expect(html).toContain('This session ended and has no live terminal.');
    expect(html).toContain('Its history is in project details.');
    expect(html).toContain('role="status"');
  });

  it('shows the last stored screen, and the last lines of it when it is long', () => {
    const html = renderToStaticMarkup(createElement(LostView, { session: lost, lastScreen: screen(30) }));
    expect(html).toContain('row-30');
    expect(html).toContain('row-07');
    expect(html).not.toContain('row-06');
  });

  it('while an automatic resume runs, says so with aria-busy and keeps the stored screen (036)', () => {
    const html = renderToStaticMarkup(createElement(LostView, { session: lost, lastScreen: screen(2), resuming: true }));
    expect(html).toContain('Resuming session…');
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain('This session ended and has no live terminal.');
    expect(html).toContain('row-02');
  });

  it('says there is no stored screen when there is none, and shows no terminal', () => {
    const html = renderToStaticMarkup(createElement(LostView, { session: lost, lastScreen: null }));
    expect(html).toContain('No stored screen for this session.');
    expect(html).not.toContain('xterm');
  });
});

// The input rule of the terminal (006 D14): nothing is typed into an exited or read-only session.
describe('canSendInput', () => {
  it.each([
    [false, false, true],
    [true, false, false],
    [false, true, false],
    [true, true, false],
  ])('exited=%s readOnly=%s allows input: %s', (exited, readOnly, allowed) => {
    expect(canSendInput(exited, readOnly)).toBe(allowed);
  });
});
