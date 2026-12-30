import { describe, expect, it } from 'vitest';
import { planPrompt } from '../../src/renderer/tasks/plainPrompt';
import { taskInsert } from '../../src/renderer/tasks/taskInsert';
import { rowChips } from '../../src/renderer/tasks/tasksModel';
import { commandText, isUnready, taskActions, type ActionPlace } from '../../src/renderer/tasks/taskRules';
import type { SehDocDto, SehSnapshotDto, SehStatusDto, SehTaskDto, SehTaskTrackerDto } from '../../src/shared/sehTasks';

// The readiness rule, the actions it gives and the "Plan it" texts (127).
const doc = (state: SehDocDto['state']): SehDocDto => ({ state, path: null, absolutePath: null });
const step = (group: number): SehStatusDto => ({ kind: 'group', group, raw: `s${group}` });
function task(spec: SehDocDto['state'], prompt: SehDocDto['state'], status: SehStatusDto = step(0), patch: Partial<SehTaskDto> = {}): SehTaskDto {
  return {
    key: '001-a',
    title: null,
    status,
    archived: false,
    worktree: null,
    tracker: null,
    byKey: false,
    dates: { created: null, modified: null, finished: null },
    docs: { spec: doc(spec), prompt: doc(prompt), log: doc('missing'), tests: doc('missing') },
    needsDesign: false,
    unmetDepends: [],
    unreadDepends: [],
    trackerDepends: [],
    changes: [],
    logUnread: null,
    ...patch,
  };
}

function tracker(writes: Partial<SehTaskTrackerDto['writes']>, content: { spec?: string; prompt?: string } | null): SehTaskTrackerDto {
  return {
    key: 'ABC-1',
    name: 'Jira',
    url: null,
    writes: { spec: false, prompt: false, log: false, status: false, ...writes },
    read: { reading: false, readAt: null, failure: null, content: content === null ? null : { summary: '', status: '', spec: null, prompt: null, log: null, ...content } },
    item: { reading: false, readAt: null, failure: null, content: null },
  };
}

const place: ActionPlace = { ended: false, noWorkspace: null, starting: false };
const offered = (of: SehTaskDto, plain = false, unreadable = false): string[] => taskActions(of, unreadable, { ...place, plain }).actions.map((a) => a.skill);

describe('which task is unready (127)', () => {
  it.each<[string, SehTaskDto, boolean]>([
    ['todo without a spec', task('missing', 'file'), true],
    ['todo without a prompt', task('file', 'missing'), true],
    ['todo with both', task('file', 'file'), false],
    ['in progress without a prompt', task('file', 'missing', step(1)), false],
    ['in progress without a spec', task('missing', 'file', step(1)), true],
    ['no status and no spec', task('missing', 'file', { kind: 'none' }), true],
    ['done without a spec', task('missing', 'missing', step(4)), false],
    ['archived without a spec', task('missing', 'missing', step(0), { archived: true }), false],
    ['unreadable spec', task('missing', 'missing', { kind: 'unreadable' }), false],
    ['unmapped status', task('missing', 'missing', { kind: 'unknown', raw: 'x' }), false],
  ])('with seh: %s', (_name, of, expected) => {
    expect(isUnready(of, false)).toBe(expected);
    expect(offered(of).includes('planit')).toBe(expected);
    if (expected) expect(offered(of)).toEqual(['planit']);
  });

  it('counts only a missing spec without seh, and nothing kept in a tracker', () => {
    expect(offered(task('file', 'missing'), true)).toEqual(['runit', 'doit']);
    expect(offered(task('missing', 'missing'), true)).toEqual(['planit']);
    for (const writes of [{ spec: true }, { status: true }]) expect(isUnready(task('missing', 'missing', step(0), { tracker: tracker(writes, null) }), false, true)).toBe(false);
    expect(isUnready(task('missing', 'missing', step(0), { byKey: true, tracker: tracker({}, null) }), false, true)).toBe(false);
  });

  it('keeps today with an unreadable config', () => {
    expect(isUnready(task('missing', 'missing'), true)).toBe(false);
    expect(offered(task('missing', 'missing'), false, true)).toEqual([]);
  });

  it('waits for a tracker-kept part to be read', () => {
    const kept = (content: { prompt?: string } | null): SehTaskDto => task('file', 'tracker', step(0), { tracker: tracker({ prompt: true }, content) });
    expect(offered(kept(null))).toEqual(['runit', 'doit']);
    expect(offered(kept({ prompt: 'do it' }))).toEqual(['runit', 'doit']);
    expect(offered(kept({ prompt: '' }))).toEqual(['planit']);
    expect(isUnready(task('tracker', 'file', step(2), { tracker: tracker({ spec: true }, { spec: '' }) }), false)).toBe(true);
  });

  it('is disabled by where it runs, never by unmet depends', () => {
    const of = task('missing', 'missing', step(0), { unmetDepends: ['000-x'] });
    const reason = (patch: Partial<ActionPlace>): string | undefined => taskActions(of, false, { ...place, ...patch }).actions[0].reason?.kind;
    expect(reason({})).toBeUndefined();
    expect(reason({ ended: true })).toBe('ended');
    expect(reason({ noWorkspace: 'none' })).toBe('workspace');
    expect(reason({ directoryProblem: 'gone' })).toBe('directory');
    expect(reason({ startedElsewhere: 'seh' })).toBe('elsewhere');
  });
});

describe('the "Plan it" texts (127)', () => {
  it('names the key in the seh command, with the mode on its own line', () => {
    expect(commandText('x-', 'planit', 'api/001-a', 'interactive')).toBe('/x-planit api/001-a');
    expect(commandText('x-', 'planit', '001-a', 'critical')).toBe('/x-planit 001-a\nMode: critical');
    expect(commandText('x-', 'planit', '001-a', 'autonomous')).toBe('/x-planit 001-a\nMode: autonomous');
  });

  it('asks a plain harness to write the spec only', () => {
    const input = { key: '001-a', statuses: ['nowe', 'b', 'c', 'd', 'e'], spec: '/r/docs/features/001-a.feature.md', prompt: null, workIn: null };
    const text = planPrompt({ ...input, mode: 'interactive' });
    expect(text.split('\n')[0]).toBe('Write the spec of task 001-a.');
    expect(text).toContain('/r/docs/features/001-a.feature.md');
    expect(text).toContain('status (nowe)');
    expect(text).toContain('Implement nothing. Do not commit or push.');
    expect(text).toContain('get my approval before you write it');
    expect(text).not.toMatch(/(^|\s)\/\S*(planit|runit|doit)\b/);
    expect(planPrompt({ ...input, mode: 'critical' })).toContain('Ask me only about critical decisions');
    const auto = planPrompt({ ...input, mode: 'autonomous', prompt: '/r/p.prompt.md' });
    expect(auto).toContain('Do not ask questions');
    expect(auto).not.toContain('approval');
    expect(auto).toContain('Follow /r/p.prompt.md.');
  });
});

describe('what a row inserts (127)', () => {
  const at = (state: SehDocDto['state'], absolutePath: string | null = null): SehDocDto => ({ state, path: null, absolutePath });
  const snapshot: Extract<SehSnapshotDto, { state: 'ok' }> = {
    state: 'ok', root: '/r', prefix: 'x-', groups: [], tasks: [], configError: null, folderErrors: [], sehSkew: null, unreadable: false,
    tracker: { name: 'Jira', consent: 'allowed', command: '', directory: '', always: true, scripts: '.seh/scripts', keyPattern: 'x' },
  };
  const of = (spec: SehDocDto, prompt: SehDocDto, status = step(1)): SehTaskDto => ({
    ...task('file', 'file', status, { tracker: tracker({ prompt: prompt.state === 'tracker' }, null) }),
    docs: { spec, prompt, log: doc('missing'), tests: doc('missing') },
  });
  const specFile = at('file', '/wt/docs/features/001-a.feature.md');
  const promptFile = at('file', '/wt/docs/prompt/001-a.prompt.md');

  it('takes the prompt of a task about to be built, else the spec, else the other one', () => {
    expect(taskInsert(snapshot, of(specFile, promptFile))).toEqual({ kind: 'file', path: promptFile.absolutePath, name: '001-a.prompt.md' });
    expect(taskInsert(snapshot, of(specFile, promptFile, step(4)))).toMatchObject({ path: specFile.absolutePath });
    expect(taskInsert(snapshot, of(specFile, doc('missing')))).toMatchObject({ path: specFile.absolutePath });
    expect(taskInsert(snapshot, of(doc('missing'), promptFile, step(4)))).toMatchObject({ path: promptFile.absolutePath });
  });

  it('gives the line of a tracker prompt where it can be read, else the spec, else the reason', () => {
    expect(taskInsert(snapshot, of(specFile, doc('tracker')))).toMatchObject({ kind: 'line', name: '001-a' });
    expect(taskInsert(snapshot, of(specFile, doc('tracker')), 'other')).toMatchObject({ kind: 'file', path: specFile.absolutePath });
    const nothing = taskInsert(snapshot, of(doc('missing'), doc('tracker')), 'other');
    expect(nothing.kind === 'none' && nothing.reason).toContain('other');
    expect(taskInsert(snapshot, of(doc('missing'), doc('missing')))).toEqual({ kind: 'none', reason: 'No file to insert' });
  });

  it('puts the mark before every other chip', () => {
    const changed = task('file', 'file', step(1), { changes: ['x'] });
    expect(rowChips(changed, 2, true)[0]).toBe('no plan');
    expect(rowChips(changed, 2, false)).not.toContain('no plan');
  });
});
