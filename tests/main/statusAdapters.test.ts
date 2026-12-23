import { describe, expect, it } from 'vitest';
import { claudeStatus, harnessStatus, ompStatus } from '../../src/main/status/adapters';
import { SessionStatusStore, type StatusChange } from '../../src/main/status/store';
import { claudeSettingsJson, CLAUDE_HOOK_EVENTS, harnessEnv, harnessHookArgs } from '../../src/main/status/harnessArgs';
import { parseClaudeAdapterConfig } from '../../src/main/status/adapterConfig';

describe('Claude Code event mapping (009)', () => {
  const cases: Array<[string, unknown, string | null]> = [
    ['UserPromptSubmit', { session_id: 'a' }, 'working'],
    ['PreToolUse', { tool_name: 'Bash' }, 'working'],
    ['PermissionRequest', { tool_name: 'Bash' }, 'needs_input'],
    ['Stop', { stop_hook_active: false }, 'idle'],
    ['SessionEnd', { reason: 'other' }, 'exited'],
    ['StopFailure', { error: 'rate_limit' }, 'error'],
    ['Notification', { notification_type: 'permission_prompt' }, 'needs_input'],
    ['Notification', { notification_type: 'elicitation_dialog' }, 'needs_input'],
    ['Notification', { notification_type: 'idle_prompt' }, null],
    ['Notification', {}, null],
    ['SomethingElse', {}, null],
  ];
  it.each(cases)('%s with %j → %s', (event, payload, expected) => {
    expect(claudeStatus(event, payload)).toBe(expected);
    expect(harnessStatus('claude', event, payload)).toBe(expected);
  });

  it('does not map by harness name alone', () => {
    expect(harnessStatus('claude-code', 'Stop', {})).toBeNull();
    expect(harnessStatus('unknown', 'Stop', {})).toBeNull();
  });
});

describe('omp event mapping (009)', () => {
  it('keeps working while willContinue is true, idles otherwise', () => {
    expect(ompStatus('agent_end', { willContinue: true })).toBeNull();
    expect(ompStatus('agent_end', { willContinue: false })).toBe('idle');
    expect(ompStatus('agent_end', { willContinue: null })).toBe('idle');
    expect(ompStatus('agent_end', {})).toBe('idle');
  });

  it('maps the other omp events, and session_stop is not an idle marker', () => {
    expect(ompStatus('agent_start', {})).toBe('working');
    expect(ompStatus('tool_approval_requested', { toolName: 'bash' })).toBe('needs_input');
    expect(ompStatus('tool_approval_resolved', { approved: true, toolName: 'bash' })).toBe('working');
    expect(ompStatus('tool_approval_resolved', { approved: false, toolName: 'bash' })).toBe('working');
    expect(ompStatus('session_shutdown', {})).toBe('exited');
    expect(ompStatus('session_stop', { stop_hook_active: false })).toBeNull();
    expect(harnessStatus('omp', 'agent_start', {})).toBe('working');
  });
});

describe('SessionStatusStore (009)', () => {
  it('stores each change with its timestamp and publishes only real changes', () => {
    let clock = 1000;
    const published: StatusChange[] = [];
    const store = new SessionStatusStore((c) => published.push(c), () => clock);
    store.set('s1', 'starting');
    clock = 2000;
    expect(store.set('s1', 'starting')).toBeNull();
    store.set('s1', 'idle', 'may be out of date');
    store.set('s1', 'idle');
    expect(published).toEqual([
      { sessionId: 's1', status: 'starting', at: 1000, annotation: null },
      { sessionId: 's1', status: 'idle', at: 2000, annotation: 'may be out of date' },
      { sessionId: 's1', status: 'idle', at: 2000, annotation: null },
    ]);
    expect(store.get('s1')?.status).toBe('idle');
  });
});

describe('harness hook injection (009)', () => {
  it('passes Claude Code hooks as --settings, calling sehd-hook through SEHD_HOOK, for every event', () => {
    const args = harnessHookArgs('claude-code', '/unused.ts');
    expect(args[0]).toBe('--settings');
    const settings = JSON.parse(args[1] ?? '') as { hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>> };
    expect(Object.keys(settings.hooks).sort()).toEqual([...CLAUDE_HOOK_EVENTS].sort());
    for (const event of CLAUDE_HOOK_EVENTS) {
      expect(settings.hooks[event]?.[0]?.hooks[0]?.command).toBe(`"$SEHD_HOOK" claude ${event}`);
    }
    expect(claudeSettingsJson()).toBe(args[1]);
  });

  it.each([
    ['concise', 'default'],
    ['hidden', 'focus'],
    ['detailed', undefined],
  ] as const)('the Claude Code Tool activity value %s gives viewMode %s and changes nothing else (094)', (activity, viewMode) => {
    const line = { helperPath: '/app/line.sh', userCommand: '' };
    const base = JSON.parse(harnessHookArgs('claude-code', '/x.ts', line, 'dark')[1] ?? '') as Record<string, unknown>;
    const got = JSON.parse(harnessHookArgs('claude-code', '/x.ts', line, 'dark', activity)[1] ?? '') as Record<string, unknown>;
    const { viewMode: actual, ...rest } = got;
    expect(actual).toBe(viewMode);
    expect('viewMode' in got).toBe(viewMode !== undefined);
    expect(rest).toEqual(base);
  });

  it('gives omp and cursor the same arguments for every Claude Code value (094)', () => {
    for (const builtIn of ['omp', 'cursor-agent']) {
      expect(harnessHookArgs(builtIn, '/x.ts', undefined, 'dark', 'hidden')).toEqual(harnessHookArgs(builtIn, '/x.ts'));
    }
  });

  it('sets the fullscreen variable for Claude Code sessions only (094)', () => {
    expect(harnessEnv('claude-code')).toEqual({ CLAUDE_CODE_NO_FLICKER: '1' });
    for (const builtIn of ['omp', 'cursor-agent', null]) expect(harnessEnv(builtIn)).toEqual({});
  });

  it('loads the omp hook module with --hook and gives cursor --trust and other kinds nothing', () => {
    expect(harnessHookArgs('omp', '/app/resources/status/omp-hook.ts')).toEqual([
      '--hook',
      '/app/resources/status/omp-hook.ts',
    ]);
    expect(harnessHookArgs('cursor-agent', '/x.ts')).toEqual(['--trust']);
    expect(harnessHookArgs(null, '/x.ts')).toEqual([]);
  });
});

describe('Claude adapter config (009)', () => {
  it('reads the trust patterns and the check delay from the file contents', () => {
    const config = parseClaudeAdapterConfig(
      JSON.stringify({ trustDialogPatterns: ['trust the files', 'folder \\?'], trustCheckAfterMs: 2500 }),
    );
    expect(config.trustCheckAfterMs).toBe(2500);
    expect(config.trustDialogPatterns.some((p) => p.test('Do you trust the files here?'))).toBe(true);
    expect(config.trustDialogPatterns.some((p) => p.test('ordinary output'))).toBe(false);
  });

  it('rejects a malformed file instead of guessing', () => {
    expect(() => parseClaudeAdapterConfig('[]')).toThrow();
    expect(() => parseClaudeAdapterConfig(JSON.stringify({ trustDialogPatterns: 'x', trustCheckAfterMs: 1 }))).toThrow();
    expect(() => parseClaudeAdapterConfig(JSON.stringify({ trustDialogPatterns: [], trustCheckAfterMs: -1 }))).toThrow();
  });
});
