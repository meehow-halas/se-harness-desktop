import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionDto } from '../../src/shared/api';
import { SessionTile } from '../../src/renderer/sessions/SessionTile';
import { STALE_NOTE } from '../../src/renderer/sessions/SessionTile';
import { badgeTooltip } from '../../src/renderer/status/StatusBadge';

// 011: the status tooltip is shown on keyboard focus and named by the tile's open button (aria-describedby).
// Rendered to static markup; the focus rule itself is CSS (`.session-tile__open:focus-visible ~ .session-tile__tip`).

const session: SessionDto = {
  id: 'session-1',
  workspaceId: 'w1',
  harnessProfileId: 'claude',
  name: 'alpha',
  status: 'running',
  exitCode: null,
  createdAt: '2026-12-02T10:00:00.000Z',
  endedAt: null,
};

function render(liveStatus: string | null, stale = false): string {
  return renderToStaticMarkup(
    createElement(SessionTile, {
      session,
      preview: null,
      liveStatus,
      stale,
      onAction: () => undefined,
    }),
  );
}

describe('status tooltip text (011)', () => {
  it('is the status tooltip, with the note appended when the status may be out of date', () => {
    expect(badgeTooltip('idle')).toBe('The agent is idle.');
    expect(badgeTooltip('idle', STALE_NOTE)).toBe(`The agent is idle. ${STALE_NOTE}.`);
    expect(badgeTooltip(null)).toBeNull();
    expect(badgeTooltip('not-a-status')).toBeNull();
  });
});

describe('tile status tooltip (011)', () => {
  it('the open button names the tooltip element, and the element carries the text', () => {
    const markup = render('working');
    const match = /<button[^>]*class="session-tile__open"[^>]*aria-describedby="([^"]*)"/.exec(markup);
    expect(match).not.toBeNull();
    const ids = (match?.[1] ?? '').split(' ');
    const tipId = ids.find((id) => id.startsWith('session-tile-tip-'));
    expect(tipId).toBe('session-tile-tip-session-1');
    expect(markup).toContain(`<span id="${tipId}" class="session-tile__tip">The agent is working.</span>`);
  });

  it('the stale note is in the tooltip the button names', () => {
    const markup = render('idle', true);
    expect(markup).toContain(`<span id="session-tile-tip-session-1" class="session-tile__tip">The agent is idle. ${STALE_NOTE}.</span>`);
  });

  it('without a status there is no tooltip element and no tip id in the description', () => {
    const markup = render(null);
    expect(markup).not.toContain('session-tile__tip');
    expect(markup).not.toContain('session-tile-tip-');
  });
});
