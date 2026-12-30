import { describe, expect, it } from 'vitest';
import { promptFiles } from '../../src/renderer/tasks/plainPrompt';
import { reasonLines, taskActions, type ActionPlace } from '../../src/renderer/tasks/taskRules';
import type { SehTaskDto } from '../../src/shared/sehTasks';

// The actions and prompt files of a task in a seh directory (112).
const doc = (state: 'file' | 'missing') => ({ state, path: null, absolutePath: null });
const task: SehTaskDto = {
  key: '001-a',
  title: null,
  status: { kind: 'group', group: 0, raw: 'todo' },
  archived: false,
  worktree: null,
  tracker: null,
  byKey: false,
  docs: { spec: doc('file'), prompt: doc('file'), log: doc('file'), tests: doc('missing') },
  needsDesign: false,
  unmetDepends: [],
  unreadDepends: [],
  trackerDepends: [],
  changes: [],
  logUnread: null,
};
const place: ActionPlace = { ended: false, noWorkspace: null, starting: false, directoryProblem: null, startedElsewhere: null };
const reasons = (patch: Partial<ActionPlace>, of: Partial<SehTaskDto> = {}): (string | undefined)[] =>
  taskActions({ ...task, ...of }, false, { ...place, ...patch }).actions.map((a) => a.reason?.kind);

describe('why an action of a seh directory is disabled', () => {
  it('says a directory that cannot be used for every action, after an ended session and before a missing workspace', () => {
    expect(reasons({ directoryProblem: 'gone', noWorkspace: 'none', startedElsewhere: '/seh' })).toEqual(['directory', 'directory']);
    expect(reasons({ directoryProblem: 'gone', ended: true })).toEqual(['ended', 'ended']);
  });

  it('says a session started elsewhere only when nothing else applies', () => {
    expect(reasons({ startedElsewhere: '/seh' })).toEqual(['elsewhere', 'elsewhere']);
    expect(reasons({ startedElsewhere: '/seh', starting: true })).toEqual(['starting', 'starting']);
    expect(reasons({ startedElsewhere: '/seh' }, { unmetDepends: ['api/000-x'] })).toEqual(['depends', 'depends']);
    const { actions } = taskActions({ ...task, status: { kind: 'group', group: 1, raw: 'doing' }, docs: { ...task.docs, prompt: doc('missing') } }, false, { ...place, startedElsewhere: '/seh' });
    expect(reasonLines(actions).map((l) => l.line.split(':')[0])).toEqual(['Do it', 'Run it']);
  });

  it('does not need the session to start there without seh', () => {
    expect(reasons({ startedElsewhere: '/seh', plain: true })).toEqual([undefined, undefined]);
  });
});

describe('the files of a plain prompt', () => {
  const worktree = { branch: '001-a', dir: '/code/wt', checkout: '/code' };
  it('takes them from the worktree only when the task files are in the repository', () => {
    expect(promptFiles('/code', { ...task, worktree }).spec).toBe('/code/wt/docs/features/001-a.feature.md');
    expect(promptFiles('/seh/projects/app', { ...task, worktree }, true)).toMatchObject({
      spec: '/seh/projects/app/docs/features/001-a.feature.md',
      log: '/seh/projects/app/docs/feature-log/001-a.log.md',
    });
  });
});
