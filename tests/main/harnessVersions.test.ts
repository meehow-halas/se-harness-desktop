import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareVersions, harnessStatus, parseVersionOutput } from '../../src/main/harness/versions';
import { resolveCommand } from '../../src/main/harness/resolve';
import { expandTemplate, templateArgs } from '../../src/main/harness/argTemplates';

const readFileSync = fs.readFileSync;

const TESTED = JSON.parse(
  readFileSync(path.resolve(__dirname, '../../resources/adapters/cursor.json'), 'utf8'),
).testedVersions as string[];

describe('parseVersionOutput', () => {
  it.each([
    ['tmux', 'tmux 3.8\n', '3.8'],
    ['tmux', 'tmux 3.3a', '3.3'],
    ['claude-code', '2.1.326 (Claude Code)\n', '2.1.326'],
    ['omp', 'omp/19.4.0\n', '19.4.0'],
    ['cursor-agent', '2026.12.01-2cce722\n', '2026.12.01-2cce722'],
  ] as const)('reads %s version from "%s"', (kind, output, expected) => {
    expect(parseVersionOutput(kind, output)).toBe(expected);
  });

  it('returns null for output it cannot read', () => {
    expect(parseVersionOutput('tmux', 'command not found')).toBeNull();
    expect(parseVersionOutput('omp', 'no version here')).toBeNull();
    expect(parseVersionOutput('cursor-agent', 'Error: 2026.12.01')).toBeNull();
  });
});

describe('compareVersions', () => {
  it.each([
    ['3.3', '3.4', -1],
    ['3.4', '3.4', 0],
    ['3.8', '3.4', 1],
    ['19.3.9', '19.4.0', -1],
    ['2.1.326', '2.1.326', 0],
    ['2.10.0', '2.9.9', 1],
  ])('compares %s with %s', (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign);
  });
});

describe('harnessStatus', () => {
  it('Claude Code: below minimum warns, equal and above are ready', () => {
    expect(harnessStatus('claude-code', '2.1.325')).toEqual({
      level: 'warning',
      reason: 'Version 2.1.325 is below the minimum 2.1.326',
    });
    expect(harnessStatus('claude-code', '2.1.326')).toEqual({ level: 'ready' });
    expect(harnessStatus('claude-code', '2.2.0')).toEqual({ level: 'ready' });
  });

  it('omp: below minimum warns, equal and above are ready', () => {
    expect(harnessStatus('omp', '19.3.0').level).toBe('warning');
    expect(harnessStatus('omp', '19.4.0')).toMatchObject({ level: 'warning', reason: expect.stringContaining('19.4.2') });
    expect(harnessStatus('omp', '19.4.1').level).toBe('warning');
    expect(harnessStatus('omp', '19.4.2').level).toBe('ready');
    expect(harnessStatus('omp', '20.0.0').level).toBe('ready');
  });

  it('Cursor Agent: a tested string is ready, any other string warns (never unavailable)', () => {
    expect(harnessStatus('cursor-agent', TESTED[0], TESTED).level).toBe('ready');
    expect(harnessStatus('cursor-agent', '2026.11.22-0000000', TESTED)).toEqual({
      level: 'warning',
      reason: 'Cursor Agent 2026.11.22-0000000 has not been tested for status detection. Status may be less accurate.',
    });
  });

  it('an unreadable version is unavailable', () => {
    expect(harnessStatus('omp', null).level).toBe('unavailable');
  });
});

describe('resolveCommand', () => {
  it('finds an executable on the given PATH value, not the process PATH', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-path-'));
    const exe = path.join(dir, 'fake-harness');
    fs.writeFileSync(exe, '#!/bin/sh\n');
    fs.chmodSync(exe, 0o755);
    expect(resolveCommand('fake-harness', `/nonexistent:${dir}`)).toBe(exe);
    expect(resolveCommand('fake-harness', '/nonexistent')).toBeNull();
    fs.chmodSync(exe, 0o644);
    expect(resolveCommand('fake-harness', dir)).toBeNull();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('returns null for an empty command', () => {
    expect(resolveCommand('  ', '/usr/bin')).toBeNull();
  });
});

describe('argument templates', () => {
  it('turns a value with spaces, quotes and $ into one unchanged argument', () => {
    const value = 'fix "the bug" in $HOME now';
    expect(expandTemplate('{prompt}', '{prompt}', value)).toEqual([value]);
    expect(templateArgs({ model: '--model {model}', prompt: '{prompt}' }, { model: 'a b', prompt: value })).toEqual([
      '--model',
      'a b',
      value,
    ]);
  });

  it('keeps a placeholder inside a token: --model={model}', () => {
    expect(expandTemplate('--model={model}', '{model}', 'opus')).toEqual(['--model=opus']);
  });

  it('refuses a value when the template is empty or has no placeholder', () => {
    expect(() => expandTemplate('', '{prompt}', 'x')).toThrow(/cannot take a prompt/);
    expect(() => expandTemplate('--fixed', '{model}', 'x')).toThrow(/no \{model\} placeholder/);
  });

  it('passes no argument for a value that was not given', () => {
    expect(templateArgs({ model: '--model {model}', prompt: '{prompt}' }, {})).toEqual([]);
  });
});

describe('tested Cursor versions file', () => {
  it('loads the list from resources/adapters/cursor.json and ignores a missing file', async () => {
    const { loadTestedCursorVersions } = await import('../../src/main/harness/probe');
    const file = path.resolve(__dirname, '../../resources/adapters/cursor.json');
    expect(loadTestedCursorVersions(file)).toContain('2026.12.02-5c6ebdc');
    expect(loadTestedCursorVersions(path.join(os.tmpdir(), 'seh-missing-cursor.json'))).toEqual([]);
  });
});
