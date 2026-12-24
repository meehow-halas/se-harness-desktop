import { beforeEach, describe, expect, it } from 'vitest';
import { HarnessDirectories } from '../../src/main/sessions/harnessDirectory';
import { StatusRouter } from '../../src/main/status/router';

let router: StatusRouter;
let directories: HarnessDirectories;
let token: string;

// One message as sehd-hook sends it: the payload is JSON text inside the envelope.
function report(harness: string, event: string, payload: unknown, from = token): unknown {
  return router.handle(JSON.stringify({ token: from, kind: 'event', harness, event, payload: JSON.stringify(payload) }));
}

beforeEach(() => {
  router = new StatusRouter();
  directories = new HarnessDirectories();
  directories.follow(router);
  token = router.issueToken('s1');
});

describe('HarnessDirectories (105)', () => {
  it('is unknown until the harness reports, and then follows the last report', () => {
    expect(directories.get('s1')).toBeNull();
    report('claude', 'UserPromptSubmit', { cwd: '/repo', prompt: 'x' });
    expect(directories.get('s1')).toBe('/repo');
    report('claude', 'Stop', { cwd: '/wt' });
    expect(directories.get('s1')).toBe('/wt');
    expect(directories.get('s2')).toBeNull();
  });

  it.each(['UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'Stop', 'Notification', 'StopFailure'])('takes cwd from the Claude Code %s hook', (event) => {
    report('claude', event, { cwd: '/repo' });
    expect(directories.get('s1')).toBe('/repo');
  });

  it('takes workspace.current_dir from the Claude Code statusline, not its cwd or project_dir', () => {
    report('claude', 'statusline', { cwd: '/start', workspace: { current_dir: '/wt', project_dir: '/start' } });
    expect(directories.get('s1')).toBe('/wt');
  });

  it('ignores a Claude Code report of a subagent', () => {
    report('claude', 'PreToolUse', { cwd: '/repo' });
    report('claude', 'PreToolUse', { cwd: '/repo/.claude/worktrees/x', agent_id: 'a1' });
    expect(directories.get('s1')).toBe('/repo');
  });

  it.each(['session_start', 'agent_start', 'agent_end', 'before_agent_start', 'input', 'tool_approval_requested'])('takes cwd from the omp %s event', (event) => {
    report('omp', event, { cwd: '/repo' });
    expect(directories.get('s1')).toBe('/repo');
  });

  it('keeps the directory when a report has none or an unusable one', () => {
    report('omp', 'session_start', { cwd: '/repo' });
    for (const payload of [{}, { cwd: 7 }, { cwd: 'relative' }, { cwd: '' }, null, 'x']) report('omp', 'agent_start', payload);
    report('claude', 'statusline', { workspace: null });
    expect(directories.get('s1')).toBe('/repo');
  });

  it('ignores Cursor reports', () => {
    report('cursor', 'stop', { cwd: '/repo' });
    expect(directories.get('s1')).toBeNull();
  });

  it('is unknown again after a restart, and a late report of the replaced process does not count', () => {
    report('claude', 'Stop', { cwd: '/old' });
    // The order of a restart: the ended process loses its token, then the new one gets its own.
    router.invalidateSession('s1');
    directories.forget('s1');
    const next = router.issueToken('s1');
    expect(report('claude', 'Stop', { cwd: '/old' })).toEqual({ status: 401, error: 'unauthorized' });
    expect(directories.get('s1')).toBeNull();
    report('claude', 'statusline', { workspace: { current_dir: '/new' } }, next);
    expect(directories.get('s1')).toBe('/new');
  });
});
