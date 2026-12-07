import { describe, expect, it } from 'vitest';
import { prettyJson } from '../../src/renderer/files/jsonView';

describe('prettyJson', () => {
  it('re-indents with two spaces', () => {
    expect(prettyJson('{"a":[1,2],"b":{"c":null}}')).toEqual({
      ok: true,
      pretty: '{\n  "a": [\n    1,\n    2\n  ],\n  "b": {\n    "c": null\n  }\n}',
    });
  });

  it('reports the parser message for text that is not valid JSON', () => {
    const result = prettyJson('{"a": 1,}');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected a parse error');
    expect(result.message).toMatch(/JSON/);
  });
});
