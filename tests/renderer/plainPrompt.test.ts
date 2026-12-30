import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openChanges, parseLog } from '../../src/main/seh/sehLog';
import { readSehSnapshot } from '../../src/main/seh/sehProject';
import { plainPrompt, type PromptInput } from '../../src/renderer/tasks/plainPrompt';
import { hasPrompt, noPrompt, taskActions } from '../../src/renderer/tasks/taskRules';
import type { SehSkill, SehTaskDto } from '../../src/shared/sehTasks';
import { spec, tempDir, write } from '../fixtures/sehProject';

// The plain prompts of a project without seh (109). The expected texts are the spec's.
const DO = [
  "Implement task 001-login.",
  "Spec: docs/features/001-login.feature.md. Follow docs/prompt/001-login.prompt.md.",
  "If docs/feature-log/001-login.log.md exists, read the last review in it. If that review rejected the work, fix what it names.",
  "Meet every requirement and acceptance criterion, and stay within the spec. Add or update tests and run the relevant ones.",
  "Set the spec's status to \"in progress\" when you start and \"implemented\" when you finish.",
  "When you finish, add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary:",
  "| YYYY-MM-DD | implementer | implemented | summary |",
  "If the log file does not exist, create it with these two lines above the row:",
  "| date | agent | action | note |",
  "|------|-------|--------|------|",
  "Do not commit or push. Report what you changed, the test results and anything left undone.",
].join('\n');

const CHECK = [
  "Review task 001-login against its spec.",
  "Spec: docs/features/001-login.feature.md.",
  "Check each requirement and acceptance criterion in the code and tests. For each one give met or not met, with evidence (file and line, or test result). Do not fix anything.",
  "If all are met, set the spec's status to \"done\"; otherwise set it to \"in progress\".",
  "Then add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary. When anything is not met, write rejected instead of accepted and list every criterion that is not met in the summary, on the same line:",
  "| YYYY-MM-DD | reviewer | review | review: accepted — summary |",
  "If the log file does not exist, create it with these two lines above the row:",
  "| date | agent | action | note |",
  "|------|-------|--------|------|",
  "Do not commit or push.",
].join('\n');

const RUN = [
  "Complete task 001-login from implementation to review.",
  "Spec: docs/features/001-login.feature.md. Follow docs/prompt/001-login.prompt.md.",
  "If docs/feature-log/001-login.log.md exists, read the last review in it. If that review rejected the work, fix what it names.",
  "First implement it. Meet every requirement and acceptance criterion, and stay within the spec. Add or update tests and run the relevant ones.",
  "Set the spec's status to \"in progress\" when you start and \"implemented\" when you finish.",
  "When the implementation is finished, add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary:",
  "| YYYY-MM-DD | implementer | implemented | summary |",
  "If the log file does not exist, create it with these two lines above the row:",
  "| date | agent | action | note |",
  "|------|-------|--------|------|",
  "Then review it separately, preferably with an agent that has a fresh context. Check each requirement and acceptance criterion in the code and tests. For each one give met or not met, with evidence (file and line, or test result). The review fixes nothing. After each review add this row to the same table. When anything is not met, write rejected instead of accepted and list every criterion that is not met in the summary, on the same line:",
  "| YYYY-MM-DD | reviewer | review | review: accepted — summary |",
  "If something is not met, set the status to \"in progress\", fix it, set \"implemented\", add the implementer row again and review again, until all are met. Then set the status to \"done\".",
  "Do not commit or push. Report what you changed, the test and review results and anything left undone.",
].join('\n');

const BASE: PromptInput = {
  key: '001-login',
  skill: 'doit',
  mode: 'interactive',
  statuses: ['todo', 'in progress', 'implemented', 'in review', 'done'],
  spec: 'docs/features/001-login.feature.md',
  hasSpec: true,
  prompt: 'docs/prompt/001-login.prompt.md',
  log: 'docs/feature-log/001-login.log.md',
  workIn: null,
  changes: [],
};
const of = (patch: Partial<PromptInput> = {}): string => plainPrompt({ ...BASE, ...patch });
const SKILLS: SehSkill[] = ['doit', 'checkit', 'runit'];
const CRITICAL =
  'Ask me only about critical decisions: contradictory requirements, loss of data, a new dependency, or a missing fact that changes behaviour. Decide the rest and record your decisions in the log.';
const ALONE = 'Do not ask questions; decide and record your decisions in the log.';

describe('the prompt texts', () => {
  it('are exactly the spec ones in each mode, with no skill, command or mode line', () => {
    for (const [skill, text] of [['doit', DO], ['checkit', CHECK], ['runit', RUN]] as const) {
      expect(of({ skill })).toBe(text);
      expect(of({ skill, mode: 'critical' })).toBe(`${text}\n${CRITICAL}`);
      expect(of({ skill, mode: 'autonomous' })).toBe(`${text}\n${ALONE}`);
      for (const mode of ['interactive', 'critical', 'autonomous'] as const) expect(of({ skill, mode })).not.toMatch(/\/_|_(runit|doit|checkit)|Mode:/);
    }
  });

  it('take the configured status strings', () => {
    const text = of({ skill: 'runit', statuses: ['Nowe', 'W toku', 'Gotowe', 'Przegląd', 'Zrobione'] });
    expect(text).toContain('Set the spec\'s status to "W toku" when you start and "Gotowe" when you finish.');
    expect(text).toContain('Then set the status to "Zrobione".');
    expect(of({ skill: 'runit', hasSpec: false, statuses: ['Nowe', 'b', 'c', 'd', 'e'] })).toContain('status "Nowe"');
  });

  it('leave the Follow sentence out without a prompt file', () => {
    for (const skill of SKILLS) expect(of({ skill, prompt: null })).not.toContain('Follow');
    expect(of({ prompt: null })).toContain('\nSpec: docs/features/001-login.feature.md.\n');
  });

  it('ask for the spec and its approval first when there is none', () => {
    const second =
      'The spec docs/features/001-login.feature.md does not exist. Write it first, with requirements, acceptance criteria and status "todo", and show it to me for approval before you implement. Follow docs/prompt/001-login.prompt.md.';
    for (const mode of ['interactive', 'critical', 'autonomous'] as const) expect(of({ skill: 'runit', hasSpec: false, mode }).split('\n')[1]).toBe(second);
    expect(of({ skill: 'runit', hasSpec: false, mode: 'autonomous' })).toContain('Do not ask questions except for that approval; decide and record your decisions in the log.');
  });

  it('list the open changes after the Spec line and before the last review, indented and cleaned', () => {
    for (const skill of ['doit', 'runit'] as const) {
      const lines = of({ skill, changes: ['spec change: a\tb', 'two\nlines\u0007'] }).split('\n');
      expect(lines.slice(2, 7)).toEqual([
        'The spec was changed after the task was built. Changes to build:',
        '- spec change: a b',
        '- two',
        '  lines ',
        'If docs/feature-log/001-login.log.md exists, read the last review in it. If that review rejected the work, fix what it names.',
      ]);
      expect(of({ skill })).not.toContain('Changes to build');
    }
  });

  it('say nothing about the log kept in the tracker, and put the worktree after the first line', () => {
    for (const skill of SKILLS) {
      const text = of({ skill, log: null, mode: 'critical', workIn: '/w/tree' });
      expect(text.split('\n')[1]).toBe('Work in /w/tree.');
      expect(text).not.toMatch(/log file|feature-log|\| date|YYYY|last review|add this row|implementer|reviewer/);
      expect(text).toContain('record your decisions in your report.');
    }
  });
});

// The rows are taken from the prompt text itself, filled in as the prompt says.
const installed = path.resolve(__dirname, '../../.seh');

describe('the rows of a prompt', () => {
  interface TaskState {
    parseLog(text: string): unknown[];
    changeOpen(entries: unknown[]): boolean;
  }
  const seh = createRequire(import.meta.url)(path.join(installed, 'scripts/task-state.cjs')) as TaskState;
  const CHANGE = '| 2026-12-01 | architect | spec | spec change: a |';

  const rowsOf = (skill: SehSkill): { row: string; head: string[] } => {
    const lines = of({ skill }).split('\n');
    const at = lines.indexOf('If the log file does not exist, create it with these two lines above the row:');
    return { row: lines.find((l) => l.startsWith('| YYYY-MM-DD'))!, head: lines.slice(at + 1, at + 3) };
  };
  const filled = (row: string, summary: string): string => row.replace('YYYY-MM-DD', '2026-12-02').replace(/summary \|$/, `${summary} |`);
  const UNMET = 'AC 2 (no test), AC 5 (src/a.ts:3 missing)';

  async function task(log: string): Promise<SehTaskDto> {
    const dir = tempDir();
    write(dir, 'docs/features/001-login.feature.md', spec('Login', 'implemented'));
    write(dir, 'docs/feature-log/001-login.log.md', log);
    const snapshot = await readSehSnapshot(dir);
    fs.rmSync(dir, { recursive: true, force: true });
    if (snapshot.state !== 'ok') throw new Error('no tasks');
    return snapshot.tasks[0];
  }
  const offers = (t: SehTaskDto): SehSkill[] => taskActions(t, false, { ended: false, noWorkspace: null, starting: false, plain: true }).actions.map((a) => a.skill);

  it('close an open change, in an existing log and in one the prompt creates, in the app and in task-state.cjs', async () => {
    for (const [skill, verdict] of [['doit', ''], ['checkit', 'accepted'], ['checkit', 'rejected']] as const) {
      const { row, head } = rowsOf(skill);
      const added = skill === 'doit' ? filled(row, 'built the change') : filled(row, UNMET).replace('review: accepted', `review: ${verdict}`);
      const created = [...head, added].join('\n');
      const existing = ['# Feature log', '', ...head, CHANGE, added].join('\n');
      expect(offers(await task([...head, CHANGE].join('\n')))).toEqual(['runit', 'doit']);
      for (const log of [existing, `${created}\n`]) {
        const found = await task(log);
        expect(found.changes, log).toEqual([]);
        expect(offers(found)).toEqual(['checkit']);
        expect(seh.changeOpen(seh.parseLog(log))).toBe(false);
      }
    }
  });

  it('ask for the unmet criteria in one rejecting row that counts as a review', () => {
    for (const skill of ['checkit', 'runit'] as const) {
      expect(of({ skill })).toContain('list every criterion that is not met in the summary, on the same line:');
      const review = of({ skill }).split('\n').find((l) => l.startsWith('| YYYY-MM-DD | reviewer'))!;
      const row = filled(review, UNMET).replace('accepted', 'rejected');
      const entries = parseLog(row);
      expect(entries).toEqual([{ agent: 'reviewer', action: 'review', items: [`review: rejected — ${UNMET}`] }]);
      expect(openChanges([CHANGE, row].join('\n'))).toEqual([]);
      expect(seh.changeOpen(seh.parseLog([CHANGE, row].join('\n')))).toBe(false);
    }
  });
});

describe('what a task offers without seh', () => {
  const place = { ended: false, noWorkspace: null, starting: false, plain: true };
  const doc = (state: 'file' | 'missing' | 'tracker') => ({ state, path: null, absolutePath: null });
  const base: SehTaskDto = {
    key: '001-a',
    title: null,
    status: { kind: 'group', group: 0, raw: 'todo' },
    archived: false,
    worktree: null,
    tracker: null,
    byKey: false,
    docs: { spec: doc('file'), prompt: doc('missing'), log: doc('missing'), tests: doc('missing') },
    needsDesign: true,
    unmetDepends: [],
    unreadDepends: [],
    trackerDepends: [],
    changes: [],
    logUnread: null,
  };
  const tracker = (writes: Partial<SehTaskDto['tracker'] & object>['writes']) =>
    ({ key: 'AB-1', name: 'Jira', url: null, writes, read: { reading: false, readAt: null, failure: null, content: null }, item: { reading: false, readAt: null, failure: null, content: null } }) as SehTaskDto['tracker'];
  const none = { spec: false, prompt: false, log: false, status: false };

  it('is not gated by a missing prompt file or design section', () => {
    expect(taskActions(base, false, place).actions.map((a) => [a.skill, a.reason])).toEqual([['runit', null], ['doit', null]]);
  });

  it('is only "Plan it" for a task with no spec file (127)', () => {
    const lone = { ...base, status: { kind: 'none' } as const, docs: { ...base.docs, spec: doc('missing'), prompt: doc('file') } };
    expect(taskActions(lone, false, place)).toMatchObject({ actions: [{ skill: 'planit' }], none: null });
  });

  it('names the tracker that keeps the spec, the status or the prompt', () => {
    expect(taskActions({ ...base, tracker: tracker({ ...none, spec: true }) }, false, place)).toEqual({ actions: [], none: 'No actions: the spec is kept in Jira' });
    expect(taskActions({ ...base, tracker: tracker({ ...none, status: true }) }, false, place)).toEqual({ actions: [], none: 'No actions: the status is kept in Jira' });
    const kept = { ...base, tracker: tracker({ ...none, prompt: true }), docs: { ...base.docs, prompt: doc('tracker') } };
    expect(hasPrompt(kept, true)).toBe(false);
    expect(noPrompt(kept, true)?.text).toBe('Prompt is kept in Jira');
  });

  it('is still gated by an unfinished dependency', () => {
    expect(taskActions({ ...base, unmetDepends: ['000-x'] }, false, place).actions.map((a) => a.reason?.text)).toEqual(['Needs 000-x to be done', 'Needs 000-x to be done']);
  });
});
