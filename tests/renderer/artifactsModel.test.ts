import { describe, expect, it } from 'vitest';
import { ARTIFACT_DRAG_TYPE, flattenArtifacts, parentOfRef, parseDraggedRefs, quoteRef, referenceText, type ArtifactNodeDto } from '../../src/shared/artifacts';
import { acceptsHarnessDrop } from '../../src/renderer/files/filesModel';

function node(ref: string, scope: ArtifactNodeDto['scope'] = 'project'): ArtifactNodeDto {
  return { ref, kind: ref.endsWith('/') ? 'folder' : 'file', scope, owner: 'o', context: false, version: 1 };
}

describe('artifact references (075)', () => {
  it('leaves a plain reference as it is and quotes one with a space or a quote', () => {
    expect(quoteRef('artifact:/plans/a.md')).toBe('artifact:/plans/a.md');
    expect(quoteRef('artifact:/my notes.md')).toBe("'artifact:/my notes.md'");
    expect(quoteRef("artifact:/it's.md")).toBe("'artifact:/it'\\''s.md'");
  });

  it('separates several references by spaces and adds no Enter', () => {
    const text = referenceText(['artifact:/a.md', 'artifact:/dir/', 'artifact:/b c.md']);
    expect(text).toBe("artifact:/a.md artifact:/dir/ 'artifact:/b c.md' ");
    expect(text).not.toMatch(/[\r\n]/);
  });

  it('reads a dragged payload and ignores a broken one', () => {
    expect(parseDraggedRefs(JSON.stringify(['artifact:/a.md', 3]))).toEqual(['artifact:/a.md']);
    expect(parseDraggedRefs('nope')).toEqual([]);
  });

  it('accepts the artifact drag type on the harness drop', () => {
    expect(acceptsHarnessDrop([ARTIFACT_DRAG_TYPE])).toBe(true);
    expect(acceptsHarnessDrop(['text/plain'])).toBe(false);
  });

  it('names the folder of a reference', () => {
    expect(parentOfRef('artifact:/a/b.md')).toBe('artifact:/a/');
    expect(parentOfRef('artifact:/a/b/')).toBe('artifact:/a/');
    expect(parentOfRef('artifact:/a.md')).toBeNull();
  });
});

describe('artifact rows (075)', () => {
  const nodes = [node('artifact:/Zeta.md'), node('artifact:/beta/'), node('artifact:/beta/x.md', 'session'), node('artifact:/alpha.md'), node('artifact:/Alpha/'), node('artifact:/Alpha/inner/')];

  it('lists folders first, then files, each alphabetical, with children under an expanded folder only', () => {
    const rows = flattenArtifacts(nodes, new Set(['artifact:/beta/']));
    expect(rows.map((r) => `${r.level}:${r.name}`)).toEqual(['1:Alpha', '1:beta', '2:x.md', '1:alpha.md', '1:Zeta.md']);
  });

  it('keeps a folder whose narrower children are not in the list', () => {
    const rows = flattenArtifacts([node('artifact:/shared/')], new Set(['artifact:/shared/']));
    expect(rows.map((r) => r.name)).toEqual(['shared']);
  });
});
