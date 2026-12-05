import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../../src/renderer/projects/dialogs';

describe('the close button of a dialog (017)', () => {
  beforeEach(() => vi.stubGlobal('document', { activeElement: null }));
  afterEach(() => vi.unstubAllGlobals());

  const render = (busy: boolean) =>
    renderToStaticMarkup(createElement(Modal, { title: 'Any', onClose: () => undefined, busy }, 'body'));
  const close = (html: string) => html.match(/<button[^>]*aria-label="Close"[^>]*>/)?.[0];

  it('is there, named, and enabled while the dialog is idle', () => {
    expect(close(render(false))).toBeDefined();
    expect(close(render(false))).not.toContain('disabled');
  });

  it('is disabled while the dialog is busy, as Cancel and Esc are', () => {
    expect(close(render(true))).toContain('disabled');
  });
});

describe('the dialog panel can take focus when it has no control (018 Esc)', () => {
  beforeEach(() => vi.stubGlobal('document', { activeElement: null }));
  afterEach(() => vi.unstubAllGlobals());

  it('is focusable, so Esc reaches it in a dialog with only text', () => {
    const html = renderToStaticMarkup(createElement(Modal, { title: 'Keyboard shortcuts', onClose: () => undefined }, createElement('p', null, 'text')));
    expect(html).toMatch(/role="dialog"[^>]*tabindex="-1"/);
  });
});

