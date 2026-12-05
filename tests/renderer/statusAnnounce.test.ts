import { describe, expect, it } from 'vitest';
import { announcementFor, type StatusNotice } from '../../src/renderer/status/announce';

const input = (sessionName: string, status: StatusNotice['status'] = 'needs_input'): StatusNotice => ({
  sessionName,
  workspaceName: 'Alpha',
  status,
});

describe('live announcements (011 D11, D17)', () => {
  it('names the session and the workspace for one notice', () => {
    expect(announcementFor([input('build')])).toBe('build in Alpha needs input');
    expect(announcementFor([input('build', 'error')])).toBe('build in Alpha has an error');
  });

  it('a batch of three needs-input notices is counted, without the workspace name', () => {
    expect(announcementFor([input('a'), input('b'), input('c')])).toBe('3 sessions need input');
  });

  it('a mixed batch is counted as needing attention', () => {
    expect(announcementFor([input('a'), input('b', 'error')])).toBe('2 sessions need attention');
  });

  it('an empty batch says nothing', () => {
    expect(announcementFor([])).toBe('');
  });
});
