import { describe, expect, it } from 'vitest';
import { artifactsViewState, setArtifactsFolders, setArtifactsPreview } from '../../src/renderer/worktrees/viewState';

// The Artifacts tree remembers expanded folders and the previewed artifact per scope (project, workspace, session).
describe('artifactsViewState', () => {
  it('is empty for a scope never seen', () => {
    expect(artifactsViewState('project:never')).toEqual({ folders: [], preview: null });
  });

  it('keeps folders and preview of different scopes apart, even with the same id', () => {
    setArtifactsFolders('project:p1', ['a', 'a/b']);
    setArtifactsPreview('project:p1', 'a/b/x.md');
    setArtifactsFolders('workspace:p1', ['c']);
    setArtifactsPreview('session:s1', 'y.md');
    expect(artifactsViewState('project:p1')).toEqual({ folders: ['a', 'a/b'], preview: 'a/b/x.md' });
    expect(artifactsViewState('workspace:p1')).toEqual({ folders: ['c'], preview: null });
    expect(artifactsViewState('session:s1')).toEqual({ folders: [], preview: 'y.md' });
  });

  it('changing folders keeps the preview and clearing the preview keeps the folders', () => {
    setArtifactsPreview('session:s2', 'f.md');
    setArtifactsFolders('session:s2', ['d']);
    expect(artifactsViewState('session:s2')).toEqual({ folders: ['d'], preview: 'f.md' });
    setArtifactsPreview('session:s2', null);
    expect(artifactsViewState('session:s2')).toEqual({ folders: ['d'], preview: null });
  });

  it('does not alias the array it was given', () => {
    const list = ['a'];
    setArtifactsFolders('session:s3', list);
    list.push('b');
    expect(artifactsViewState('session:s3').folders).toEqual(['a']);
  });
});
