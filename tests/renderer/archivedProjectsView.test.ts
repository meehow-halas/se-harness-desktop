import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArchivedProjectsView, archivedCountsText } from '../../src/renderer/projects/ArchivedProjectsView';

// Archived projects page (019): the counts line, and the page's first render (loading state with its heading).
describe('archived projects page (019)', () => {
  it('the counts line names the workspaces and sessions archived with the project', () => {
    expect(archivedCountsText({ workspaces: 1, sessions: 0 })).toBe('1 workspace, 0 sessions');
    expect(archivedCountsText({ workspaces: 3, sessions: 12 })).toBe('3 workspaces, 12 sessions');
  });

  it('opens with the heading and the loading skeleton', () => {
    const html = renderToStaticMarkup(
      createElement(ArchivedProjectsView, {
        refreshKey: 0,
        onRestored: () => undefined,
        onToast: () => undefined,
      }),
    );
    expect(html).toContain('<h1');
    expect(html).toContain('Archived projects');
    // Back lives in the projects sidebar while the archive is open (Settings-style), not in the page.
    expect(html).not.toContain('Back to canvas');
    expect(html).toContain('Loading archived projects');
  });
});

