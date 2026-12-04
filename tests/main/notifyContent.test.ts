import { describe, expect, it } from 'vitest';
import { BODY_MAX, notificationFor } from '../../src/main/notify/content';
import { openRequestFor, type OpenLookup } from '../../src/main/notify/openRequest';

const place = { name: 'agent', project: 'Shop', workspace: 'api' };

describe('notification text (012)', () => {
  it('uses the adapter reason for needs input and error, else the place or a hint', () => {
    expect(notificationFor('needs_input', place, 'Cursor is asking to trust this folder').body).toBe('Cursor is asking to trust this folder');
    expect(notificationFor('needs_input', place, null).body).toBe('Shop › api');
    expect(notificationFor('error', place, null)).toEqual({ title: 'agent has an error', body: 'Open the session to see details.' });
  });

  it('keeps the body on one line of at most 120 characters with an ellipsis', () => {
    const body = notificationFor('error', place, `first\nsecond ${'x'.repeat(200)}`).body;
    expect(body).toHaveLength(BODY_MAX);
    expect(body.startsWith('first second x')).toBe(true);
    expect(body.endsWith('…')).toBe(true);
  });
});

describe('what a click opens (012)', () => {
  const lookup: OpenLookup = {
    session: (id) => (id === 'never' ? null : { workspaceId: 'w' }),
    workspace: (id) => ({ id, projectId: 'p' }),
    sessionsOf: () => [{ id: 'live' }],
  };

  it('opens a listed session, reports an archived or unknown one as missing, and the canvas for a burst', () => {
    expect(openRequestFor('live', lookup)).toEqual({ kind: 'session', sessionId: 'live', workspaceId: 'w', projectId: 'p' });
    expect(openRequestFor('archived', lookup)).toEqual({ kind: 'missing' });
    expect(openRequestFor('never', lookup)).toEqual({ kind: 'missing' });
    expect(openRequestFor(null, lookup)).toEqual({ kind: 'canvas' });
  });
});
