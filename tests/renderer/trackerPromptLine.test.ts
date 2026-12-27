import { describe, expect, it } from 'vitest';
import { trackerPromptLine } from '../../src/renderer/tasks/trackerModel';

type Snapshot = Parameters<typeof trackerPromptLine>[0];
type Task = Parameters<typeof trackerPromptLine>[1];

const snapshot = (name: 'Jira' | 'Azure DevOps', scripts: string): Snapshot => ({ tracker: { name, scripts } });
const task = (key: string, byKey: boolean, itemKey: string): Task => ({ key, byKey, tracker: { key: itemKey } });

describe('the inserted prompt line (101)', () => {
  it('runs the script of the tracker kind, names the basename or the key, and quotes the path when needed', () => {
    expect(trackerPromptLine(snapshot('Azure DevOps', '../.seh/scripts'), task('005-x', false, '41'))).toBe('Read the implementation prompt of 005-x (../.seh/scripts/ado get 005-x)');
    expect(trackerPromptLine(snapshot('Jira', '.seh/scripts'), task('GG-7', true, 'GG-7'))).toBe('Read the implementation prompt of GG-7 (.seh/scripts/jira get GG-7)');
    expect(trackerPromptLine(snapshot('Jira', '../my app/.seh/scripts'), task('005-x', false, 'GG-5'))).toBe("Read the implementation prompt of 005-x ('../my app/.seh/scripts'/jira get 005-x)");
  });

  it('names the project in a seh directory (114)', () => {
    const of = (name: 'Jira' | 'Azure DevOps', scripts: string): Snapshot => ({ ...snapshot(name, scripts), seh: { project: 'web' } });
    expect(trackerPromptLine(of('Jira', '.seh/scripts'), task('ABC-1', true, 'ABC-1'))).toBe('Read the implementation prompt of web/ABC-1 (.seh/scripts/jira --project web get ABC-1)');
    expect(trackerPromptLine(of('Azure DevOps', '../my app/.seh/scripts'), task('005-x', false, '41'))).toBe("Read the implementation prompt of web/005-x ('../my app/.seh/scripts'/ado --project web get 005-x)");
  });
});
