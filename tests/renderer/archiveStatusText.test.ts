import { describe, expect, it } from 'vitest';
import { archiveDateOf, archiveStatusText, sortNewestFirst } from '../../src/renderer/projects/ProjectDetailsView';
import type { ArchiveListSessionDto } from '../../src/shared/api';

const row = (over: Partial<ArchiveListSessionDto>): ArchiveListSessionDto => ({
  id: 'x', name: 'x', harnessName: 'H', status: 'exited', exitCode: null, archived: false, deletedAt: null, endedAt: null, ...over,
});

describe('archive row status text (014)', () => {
  it('shows the exit or end state without the date', () => {
    expect(archiveStatusText(row({ status: 'exited', exitCode: 7 }))).toBe('Exited (7)');
    expect(archiveStatusText(row({ status: 'exited', exitCode: null }))).toBe('Exited (?)');
    expect(archiveStatusText(row({ status: 'killed' }))).toBe('Killed');
    expect(archiveStatusText(row({ status: 'lost' }))).toBe('Lost');
    // A running row takes its live label; an archived one stored as running has no known end.
    expect(archiveStatusText(row({ status: 'running' }), 'Working')).toBe('Working');
    expect(archiveStatusText(row({ status: 'running', archived: true }), 'Working')).toBe('Unknown');
  });

  it('an archived row is dated by its deletion, an ended one by its end', () => {
    expect(archiveDateOf(row({ archived: true, deletedAt: '2026-12-02T09:00:00.000Z', endedAt: '2026-12-01T00:00:00.000Z' })))
      .toEqual({ label: 'archived', iso: '2026-12-02T09:00:00.000Z' });
    expect(archiveDateOf(row({ archived: false, endedAt: '2026-12-01T00:00:00.000Z' }))).toEqual({ label: 'ended', iso: '2026-12-01T00:00:00.000Z' });
  });

  it('lists the newest deletion first', () => {
    const sorted = sortNewestFirst([
      row({ id: 'old', archived: true, deletedAt: '2026-12-01T00:00:00.000Z' }),
      row({ id: 'new', archived: true, deletedAt: '2026-12-03T00:00:00.000Z' }),
      row({ id: 'mid', archived: false, endedAt: '2026-12-02T00:00:00.000Z' }),
    ]).map((s) => s.id);
    expect(sorted).toEqual(['new', 'mid', 'old']);
  });
});
