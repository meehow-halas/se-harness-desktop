import { describe, expect, it } from 'vitest';
import { sidebarSessionIds } from '../../src/main/projects/sidebarSessions';

// 131: the order the shared checkout warning names sessions in.
const source = (storedOrder: () => unknown) => ({
  storedOrder,
  projects: () => [{ id: 'a' }, { id: 'b' }],
  workspaces: (id: string) => (id === 'a' ? [{ id: 'a1' }, { id: 'a2' }] : [{ id: 'b1' }, { id: 'b2' }]),
  sessions: (id: string) => [{ id: `s-${id}` }],
});

describe('sidebar session order', () => {
  it('follows the stored project order and each project’s own workspace order', () => {
    const order = { projects: ['b', 'a'], workspaces: { a: ['a2', 'a1'], b: ['b1', 'b2'] } };
    expect(sidebarSessionIds(source(() => order))).toEqual(['s-b1', 's-b2', 's-a2', 's-a1']);
  });

  it('is creation order when the value is invalid or cannot be read', () => {
    const created = ['s-a1', 's-a2', 's-b1', 's-b2'];
    expect(sidebarSessionIds(source(() => 'nonsense'))).toEqual(created);
    expect(
      sidebarSessionIds(
        source(() => {
          throw new Error('bad json');
        }),
      ),
    ).toEqual(created);
  });
});
