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
    // A changed built task: "Do it" without a prompt is offered only there since 130.
    const { actions } = taskActions({ ...task, status: { kind: 'group', group: 2, raw: 'built' }, changes: ['wider'], docs: { ...task.docs, prompt: doc('missing') } }, false, { ...place, startedElsewhere: '/seh' });
    expect(reasonLines(actions).map((l) => l.line.split(':')[0])).toEqual(['Do it', 'Run it']);
  });

  it('does not need the session to start there without seh', () => {
    expect(reasons({ startedElsewhere: '/seh', plain: true })).toEqual([undefined, undefined]);
  });
});

describe('the actions of each status (130)', () => {
  const offered = (of: Partial<SehTaskDto>, plain: boolean): string[] => taskActions({ ...task, ...of }, false, { ...place, plain }).actions.map((a) => a.label);
  const at = (group: 0 | 1 | 2 | 3 | 4): Partial<SehTaskDto> => ({ status: { kind: 'group', group, raw: `own ${group}` } });

  for (const plain of [false, true]) {
    it(`offers them ${plain ? 'without' : 'with'} seh`, () => {
      expect([0, 1, 2, 3, 4].map((g) => offered(at(g as 0), plain))).toEqual([['Run it', 'Do it'], ['Resume'], ['Check it'], ['Check it'], []]);
      expect([1, 2, 3].map((g) => offered({ ...at(g as 1), changes: ['wider'] }, plain))).toEqual([['Resume'], ['Run it', 'Do it'], ['Run it', 'Do it']]);
      expect(offered({ ...at(1), archived: true }, plain)).toEqual([]);
      expect(offered({ ...at(0), docs: { ...task.docs, prompt: doc('missing') } }, plain)).toEqual(plain ? ['Run it', 'Do it'] : ['Plan it']);
      // A task in progress needs neither a prompt nor a design to be resumed.
      const [resume] = taskActions({ ...task, ...at(1), needsDesign: true, docs: { ...task.docs, prompt: doc('missing') } }, false, { ...place, plain }).actions;
      expect(resume).toEqual({ skill: 'runit', label: 'Resume', reason: null, resume: true });
    });
  }

  it('disables Resume with the reason of Run it', () => {
    const patches: [Partial<ActionPlace>, Partial<SehTaskDto>][] = [
      [{ ended: true }, {}], [{ directoryProblem: 'gone' }, {}], [{ noWorkspace: 'none' }, {}], [{ baseBranch: 'set' }, {}],
      [{}, { unmetDepends: ['000-x'] }], [{ starting: true }, {}], [{ startedElsewhere: '/seh' }, {}],
    ];
    for (const [patch, of] of patches) {
      expect(reasons(patch, { ...of, ...at(1) })).toEqual([reasons(patch, of)[0]]);
      expect(reasons(patch, of)[0]).toBeDefined();
    }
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
