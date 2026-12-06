import { describe, expect, it } from 'vitest';
import { filterPalette, paletteOptionLabel, type PaletteItem } from '../../src/renderer/projects/shortcutTargets';
import { archivedStatusLabel } from '../../src/renderer/projects/appTree';

// 022: status words, "unread" and the archived sessions group in the command palette filter.
const items: PaletteItem[] = [
  { id: 'needs:a', group: 'Needs input', name: 'api-refactor', context: 'Shop / Backend', status: 'needs_input', unread: true },
  { id: 'session:a', group: 'Sessions', name: 'api-refactor', context: 'Shop / Backend', status: 'needs_input', unread: true },
  { id: 'session:b', group: 'Sessions', name: 'docs pass', context: 'Shop / Docs', status: 'maybe_needs_input' },
  { id: 'session:c', group: 'Sessions', name: 'api tests', context: 'Shop / Backend', status: 'working' },
  { id: 'session:d', group: 'Sessions', name: 'crash repro', context: 'Lab / Main', status: 'error' },
  { id: 'session:e', group: 'Sessions', name: 'old api', context: 'Lab / Main', status: 'exited' },
  { id: 'workspace:w', group: 'Workspaces', name: 'Backend', context: 'Shop' },
  { id: 'action:next', group: 'Actions', name: 'Next session needing input', context: '' },
  { id: 'archived:z', group: 'Archived sessions', name: 'api spike', context: 'Shop / Backend', finalStatus: 'Killed' },
];

const ids = (query: string): string[] => filterPalette(items, query).flatMap((s) => s.items.map((i) => i.id));
const groups = (query: string): string[] => filterPalette(items, query).map((s) => s.group);

describe('palette status matching (022)', () => {
  it('"needs input" finds needs input and maybe needs input sessions and nothing else', () => {
    expect(ids('needs input').sort()).toEqual(['needs:a', 'session:a', 'session:b']);
    expect(ids('Needs Input').sort()).toEqual(['needs:a', 'session:a', 'session:b']);
  });

  it('a status word finds sessions in that status only', () => {
    expect(ids('error')).toEqual(['session:d']);
    expect(ids('working')).toEqual(['session:c']);
  });

  it('"unread" finds unread sessions', () => {
    expect(ids('unread').sort()).toEqual(['needs:a', 'session:a']);
  });

  it('a name word plus a status word narrows to sessions matching both', () => {
    expect(ids('api working')).toEqual(['session:c']);
    expect(ids('api exited')).toEqual(['session:e']);
  });

  it('an archived session matches by its final status text', () => {
    expect(ids('killed')).toEqual(['archived:z']);
  });
});

describe('palette archived sessions group (022)', () => {
  it('is hidden with an empty query', () => {
    expect(groups('')).not.toContain('Archived sessions');
    expect(ids('')).not.toContain('archived:z');
  });

  it('is the last group even when it holds the best match', () => {
    // The archived name starts with the query (best rank); the live session only has it as a later word.
    const pair: PaletteItem[] = [
      { id: 'session:m', group: 'Sessions', name: 'my zeta', context: 'Shop / Backend', status: 'idle' },
      { id: 'archived:y', group: 'Archived sessions', name: 'zeta', context: 'Shop / Backend', finalStatus: 'Exited' },
    ];
    expect(filterPalette(pair, 'zeta').map((s) => s.group)).toEqual(['Sessions', 'Archived sessions']);
    expect(groups('spike')).toEqual(['Archived sessions']);
    expect(groups('backend').at(-1)).toBe('Archived sessions');
  });
});

describe('palette option name (022)', () => {
  it('a session row names its status and unread mark', () => {
    expect(paletteOptionLabel(items[0]!)).toBe('api-refactor, Shop / Backend, Needs input, unread');
    expect(paletteOptionLabel(items[3]!)).toBe('api tests, Shop / Backend, Working');
  });

  it('an archived row names its final status; other rows keep their visible text', () => {
    expect(paletteOptionLabel(items[8]!)).toBe('api spike, Shop / Backend, Killed');
    expect(paletteOptionLabel(items[6]!)).toBeUndefined();
  });

  it('the final status of an archived session reads as ended', () => {
    expect(archivedStatusLabel({ status: 'killed', exitCode: null })).toBe('Killed');
    expect(archivedStatusLabel({ status: 'lost', exitCode: null })).toBe('Lost');
    expect(archivedStatusLabel({ status: 'exited', exitCode: 3 })).toBe('Exited (3)');
    expect(archivedStatusLabel({ status: 'exited', exitCode: null })).toBe('Exited (?)');
    // A running row should never be archived; it does not claim an end it did not have.
    expect(archivedStatusLabel({ status: 'running', exitCode: null })).toBe('Unknown');
  });
});
