import { describe, expect, it } from 'vitest';
import { relatedTask, type RelatedContext } from '../../src/renderer/tasks/relatedTasks';
import { frontmatterEntries, frontmatterList } from '../../src/shared/frontMatter';
import type { SehTaskDto } from '../../src/shared/sehTasks';

const task = (key: string, title: string | null, tracker?: string): SehTaskDto => ({ key, title, tracker: tracker === undefined ? null : { key: tracker } }) as SehTaskDto;

describe('frontmatterEntries', () => {
  const read = (block: string, key = 'depends'): string[] => {
    const text = `---\n${block}\n---\nbody\n`;
    const entries = frontmatterEntries(text, key);
    for (const e of entries) expect(text.slice(e.start, e.end)).toBe(e.value);
    expect(entries.map((e) => e.value)).toEqual(frontmatterList(text, key));
    return entries.map((e) => e.value);
  };

  it('places each entry of an inline, quoted, multi-line and dash list', () => {
    expect(read('depends: [099-a-b, "002-c", \'ABC-1\']')).toEqual(['099-a-b', '002-c', 'ABC-1']);
    expect(read('depends: [a,\n  b, # not-this\n  c]\nrelates: [d]')).toEqual(['a', 'b', 'c']);
    expect(read('depends:\n  - a\n  - "b" # note\n  - <img src=x>\nrelates: [d]')).toEqual(['a', 'b', '<img src=x>']);
    expect(read('id: x\nrelates: [ x , x ]', 'relates')).toEqual(['x', 'x']);
  });

  it('keeps the offsets with CRLF and a byte order mark', () => {
    const text = '\uFEFF---\r\ndepends:\r\n  - one\r\n  - two\r\n---\r\n';
    expect(frontmatterEntries(text, 'depends').map((e) => text.slice(e.start, e.end))).toEqual(['one', 'two']);
  });

  it('has nothing for a missing key, an empty list or an indented mapping', () => {
    expect(read('relates: [a]')).toEqual([]);
    expect(read('depends: []')).toEqual([]);
    expect(read('depends:\n  note: x')).toEqual([]);
  });
});

describe('relatedTask', () => {
  const tasks = [task('001-a', 'First'), task('002-b', null, 'ABC-2'), task('003-c', 'Shown')];
  const plain: RelatedContext = { tasks, project: null, projects: [], shown: '003-c' };
  const seh: RelatedContext = { tasks, project: 'app', projects: ['app', 'web'], shown: '003-c' };

  it('names a listed task by its key or tracker key', () => {
    expect(relatedTask('001-a', plain)).toEqual({ project: null, key: '001-a', label: 'Show 001-a: First' });
    expect(relatedTask('ABC-2', plain)).toEqual({ project: null, key: '002-b', label: 'Show ABC-2' });
  });

  it('leaves an unlisted task and the shown task plain', () => {
    expect(relatedTask('009-x', plain)).toBeNull();
    expect(relatedTask('003-c', plain)).toBeNull();
    expect(relatedTask('app/003-c', seh)).toBeNull();
    expect(relatedTask('web/001-a', plain)).toBeNull();
  });

  it('reads `<project>/<key>` in a seh directory', () => {
    expect(relatedTask('app/001-a', seh)).toEqual({ project: null, key: '001-a', label: 'Show app/001-a: First' });
    expect(relatedTask('web/001-a', seh)).toEqual({ project: 'web', key: '001-a', label: 'Show web/001-a' });
    expect(relatedTask('web/003-c', seh)).toEqual({ project: 'web', key: '003-c', label: 'Show web/003-c' });
    expect(relatedTask('nowhere/001-a', seh)).toBeNull();
    expect(relatedTask('web/', seh)).toBeNull();
  });
});
