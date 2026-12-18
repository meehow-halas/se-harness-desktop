import { describe, expect, it } from 'vitest';
import { buildAgentContext, startPrompt, CONTEXT_BUDGET_BYTES } from '../../src/main/artifacts/agentContext';
import { contextState, startContextArgs, type SnapshotStore } from '../../src/main/artifacts/contextTracker';
import type { ArtifactStore } from '../../src/main/artifacts/store';

// 076: the start prompt, the 32 KB budget, the start snapshot and who gets argv.
const kv = (): SnapshotStore & { map: Map<string, unknown> } => {
  const map = new Map<string, unknown>();
  return { map, get: (k) => map.get(k), set: (k, v) => void map.set(k, v), delete: (k) => void map.delete(k) };
};
const storeOf = (active: () => { ref: string; content: string }[]): ArtifactStore => ({ activeContext: () => active() }) as unknown as ArtifactStore;

describe('buildAgentContext (076)', () => {
  it('keeps the injected part within the budget, in path order, and lists the rest by reference', () => {
    const big = 'x'.repeat(20 * 1024);
    const ctx = buildAgentContext([
      { ref: 'artifact:/a.md', content: big },
      { ref: 'artifact:/b.md', content: big },
      { ref: 'artifact:/c.md', content: 'tiny' },
    ]);
    expect(Buffer.byteLength(ctx.body)).toBeLessThanOrEqual(CONTEXT_BUDGET_BYTES);
    expect(ctx.included.map((i) => i.ref)).toEqual(['artifact:/a.md']);
    // The prefix rule: a later small file does not jump ahead of the one that did not fit.
    expect(ctx.overflow).toEqual(['artifact:/b.md', 'artifact:/c.md']);
    expect(startPrompt(ctx)).toContain('- artifact:/b.md');
    expect(startPrompt(ctx)).not.toContain('tiny');
  });

  it('changes the digest on content, set or order changes and returns to it when the state returns', () => {
    const a = buildAgentContext([{ ref: 'artifact:/a.md', content: 'one' }]).digest;
    expect(buildAgentContext([{ ref: 'artifact:/a.md', content: 'two' }]).digest).not.toBe(a);
    expect(buildAgentContext([]).digest).not.toBe(a);
    expect(buildAgentContext([{ ref: 'artifact:/a.md', content: 'one' }]).digest).toBe(a);
  });

  it('says no artifact is active when the set is empty and always carries the instruction', () => {
    const text = startPrompt(buildAgentContext([]));
    expect(text).toContain('sehd artifact');
    expect(text).toContain('artifact:/<path>');
    expect(text).toContain('create a new artifact on your own');
    expect(text).toContain('existing artifact only when the user asks');
    expect(text).toContain('No artifact is active.');
  });
});

describe('startContextArgs and contextState (076)', () => {
  const deps = (active: () => { ref: string; content: string }[], snapshots = kv()) => ({ store: storeOf(active), snapshots, projectOfWorkspace: (w: string) => (w === 'w1' ? 'p1' : null) });

  it('adds --append-system-prompt with the active content for Claude Code and omp only', () => {
    const d = deps(() => [{ ref: 'artifact:/rules.md', content: 'ALWAYS-TEST-FIRST' }]);
    for (const harness of ['claude-code', 'omp']) {
      const args = startContextArgs(harness, { sessionId: 's1', workspaceId: 'w1' }, d);
      expect(args[0]).toBe('--append-system-prompt');
      expect(args[1]).toContain('ALWAYS-TEST-FIRST');
    }
    expect(startContextArgs('cursor-agent', { sessionId: 's1', workspaceId: 'w1' }, d)).toEqual([]);
    expect(startContextArgs(null, { sessionId: 's1', workspaceId: 'w1' }, d)).toEqual([]);
  });

  it('still starts the session without injection when the context cannot be read', () => {
    const d = deps(() => {
      throw new Error('db down');
    });
    d.snapshots.set('artifacts.context.s1', 'old');
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      expect(startContextArgs('claude-code', { sessionId: 's1', workspaceId: 'w1' }, d)).toEqual([]);
    } finally {
      console.warn = warn;
    }
    expect(d.snapshots.map.size).toBe(0);
  });

  it('compares with the per-session snapshot: same, changed, and none without one', () => {
    let active = [{ ref: 'artifact:/a.md', content: 'v1' }];
    const d = deps(() => active);
    startContextArgs('claude-code', { sessionId: 's1', workspaceId: 'w1' }, d);
    const view = { projectId: 'p1', workspaceId: 'w1', sessionId: 's1' };
    expect(contextState('s1', view, d)).toBe('same');
    active = [{ ref: 'artifact:/a.md', content: 'v2' }];
    expect(contextState('s1', view, d)).toBe('changed');
    active = [{ ref: 'artifact:/a.md', content: 'v1' }];
    expect(contextState('s1', view, d)).toBe('same');
    expect(contextState('s2', { ...view, sessionId: 's2' }, d)).toBe('none');
  });
});
