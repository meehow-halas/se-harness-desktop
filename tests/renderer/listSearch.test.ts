import { describe, expect, it } from 'vitest';
import { filterChanges, searchArtifacts } from '../../src/renderer/find/listSearch';
import type { ArtifactNodeDto } from '../../src/shared/artifacts';
import type { ChangeEntryDto } from '../../src/shared/changes';
import { nameMatches, normalizeQuery } from '../../src/shared/textSearch';

const file = (ref: string): ArtifactNodeDto => ({ ref, kind: 'file' }) as ArtifactNodeDto;
const folder = (ref: string): ArtifactNodeDto => ({ ref, kind: 'folder' }) as ArtifactNodeDto;

const nodes = [
  folder('artifact:/docs/'),
  folder('artifact:/docs/plans/'),
  file('artifact:/docs/plans/Road.md'),
  file('artifact:/docs/other.md'),
  folder('artifact:/reports/'),
  file('artifact:/reports/q1.md'),
];

describe('nameMatches', () => {
  it('matches the name, and the path only for a query with a slash', () => {
    expect(nameMatches('a.ts', 'src/a.ts', normalizeQuery('  SRC '))).toBe(false);
    expect(nameMatches('a.ts', 'src/a.ts', normalizeQuery('SRC/A'))).toBe(true);
    expect(nameMatches('Żółw.ts', 'Żółw.ts', normalizeQuery('żó'.normalize('NFD')))).toBe(true);
  });
});

describe('searchArtifacts', () => {
  const shown = (query: string, toggled: Record<string, boolean> = {}) => searchArtifacts(nodes, query, toggled).rows.map((r) => r.node.ref);

  it('shows a match under its parents, open, without its siblings', () => {
    expect(shown('road')).toEqual(['artifact:/docs/', 'artifact:/docs/plans/', 'artifact:/docs/plans/Road.md']);
  });

  it('keeps a folder matched by name closed until opened, then shows its whole contents', () => {
    expect(shown('reports')).toEqual(['artifact:/reports/']);
    expect(shown('reports', { 'artifact:/reports/': true })).toEqual(['artifact:/reports/', 'artifact:/reports/q1.md']);
  });

  it("applies the user's collapse of a folder that holds a match", () => {
    expect(shown('road', { 'artifact:/docs/': false })).toEqual(['artifact:/docs/']);
  });
});

describe('filterChanges', () => {
  const entry = (path: string, origPath: string | null = null): ChangeEntryDto => ({ path, origPath }) as ChangeEntryDto;
  const entries = [entry('src/new.ts', 'lib/before.ts'), entry('docs/a.md')];

  it('matches the path and the old path of a rename; an empty search keeps all', () => {
    expect(filterChanges(entries, 'BEFORE')).toEqual([entries[0]]);
    expect(filterChanges(entries, 'docs/')).toEqual([entries[1]]);
    expect(filterChanges(entries, '  ')).toEqual(entries);
  });
});
