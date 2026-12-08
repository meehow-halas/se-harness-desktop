import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { claudeSettingsJson, shellQuote } from '../../src/main/status/harnessArgs';
import { userStatuslineCommand } from '../../src/main/usage/userStatusline';

describe('statusLine injection (013)', () => {
  it('without a statusline the settings keep only the hooks (009 unchanged)', () => {
    const parsed = JSON.parse(claudeSettingsJson()) as Record<string, unknown>;
    expect(parsed.statusLine).toBeUndefined();
  });

  it('with a statusline the command is the helper with the user command as its argument', () => {
    const parsed = JSON.parse(
      claudeSettingsJson({ helperPath: '/app/resources/status/claude-statusline.sh', userCommand: 'bunx ccusage statusline' }),
    ) as { statusLine: { type: string; command: string } };
    expect(parsed.statusLine.type).toBe('command');
    expect(parsed.statusLine.command).toBe("sh '/app/resources/status/claude-statusline.sh' 'bunx ccusage statusline'");
  });

  it('shellQuote gives back the exact value through a real shell, quotes and spaces included', () => {
    const tricky = `echo "it's" $HOME \\n`;
    const out = execFileSync('sh', ['-c', `printf '%s' ${shellQuote(tricky)}`], { encoding: 'utf8' });
    expect(out).toBe(tricky);
  });
});

describe('the user statusline command (013, read-only)', () => {
  it('a command statusline is returned as is', () => {
    expect(userStatuslineCommand('{"statusLine":{"type":"command","command":"my-bar"}}')).toBe('my-bar');
  });

  it('no statusline, another type, or a broken file gives nothing to forward', () => {
    expect(userStatuslineCommand('{}')).toBe('');
    expect(userStatuslineCommand('{"statusLine":{"type":"other","command":"x"}}')).toBe('');
    expect(userStatuslineCommand('not json')).toBe('');
  });
});

describe('the branch line in the Claude Code statusline (037)', () => {
  const helper = new URL('../../resources/status/claude-statusline.sh', import.meta.url).pathname;
  const git = (cwd: string, ...args: string[]): string =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd, encoding: 'utf8' }).trim();
  // The helper gets the statusline JSON on stdin; SEHD_HOOK is unset so only the statusline output is seen.
  // Q7: the line is dim (SGR 2) and reset after it, so no fixed colour is set.
  const dim = (text: string): string => `\u001b[2m${text}\u001b[0m\n`;
  const runHelper = (userCommand: string, currentDir: string): string => {
    const json = JSON.stringify({ workspace: { current_dir: currentDir } });
    const env = { ...process.env, SEHD_HOOK: '' };
    return execFileSync('sh', [helper, userCommand], { input: json, encoding: 'utf8', env });
  };
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'seh-statusline-git-'));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('without the user command, the statusline gets refreshInterval 1 so the branch line is redrawn every second', () => {
    const parsed = JSON.parse(
      claudeSettingsJson({ helperPath: '/app/resources/status/claude-statusline.sh', userCommand: '' }),
    ) as { statusLine: { command: string; refreshInterval?: number } };
    expect(parsed.statusLine.refreshInterval).toBe(1);
    expect(parsed.statusLine.command).toBe("sh '/app/resources/status/claude-statusline.sh' ''");
  });

  it('with the user own command, no refreshInterval is added (their statusline runs as before)', () => {
    const parsed = JSON.parse(
      claudeSettingsJson({ helperPath: '/app/resources/status/claude-statusline.sh', userCommand: 'bunx ccusage statusline' }),
    ) as { statusLine: Record<string, unknown> };
    expect('refreshInterval' in parsed.statusLine).toBe(false);
  });

  it('prints the branch of the directory given in workspace.current_dir, from a subdirectory', () => {
    git(root, 'init', '-q', '-b', 'feat-a', root);
    const sub = join(root, 'nested');
    mkdirSync(sub);
    expect(runHelper('', sub)).toBe(dim('⑂ feat-a'));
  });

  it('shows the branch after a checkout, the next time the helper runs', () => {
    git(root, 'init', '-q', '-b', 'feat-a', root);
    git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
    expect(runHelper('', root)).toBe(dim('⑂ feat-a'));
    git(root, 'checkout', '-q', '-b', 'main-x');
    expect(runHelper('', root)).toBe(dim('⑂ main-x'));
  });

  it('a detached HEAD prints the first 7 characters of the commit', () => {
    git(root, 'init', '-q', '-b', 'main', root);
    git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
    const sha = git(root, 'rev-parse', 'HEAD');
    git(root, 'checkout', '-q', '--detach');
    expect(runHelper('', root)).toBe(dim(`⑂ detached ${sha.slice(0, 7)}`));
  });

  it('reads a current_dir with JSON escapes (a quote and a backslash in the name) and prints its branch', () => {
    const odd = join(root, 'say "hi" \\ there');
    mkdirSync(odd);
    git(odd, 'init', '-q', '-b', 'escaped', odd);
    expect(runHelper('', odd)).toBe(dim('⑂ escaped'));
  });

  it('decodes \\uXXXX and a surrogate pair in current_dir (the JSON is written with the escapes, as Claude Code may send it)', () => {
    const name = 'café-😀';
    const dir = join(root, name);
    mkdirSync(dir);
    git(dir, 'init', '-q', '-b', 'unicode', dir);
    // root holds no characters that need JSON escapes, so only the name's own escapes appear in the text.
    const json = `{"workspace":{"current_dir":"${root}/caf\\u00e9-\\ud83d\\ude00"}}`;
    const out = execFileSync('sh', [helper, ''], { input: json, encoding: 'utf8', env: { ...process.env, SEHD_HOOK: '' } });
    expect(out).toBe(dim('⑂ unicode'));
  });

  it('outside a repository it prints nothing and exits 0', () => {
    expect(runHelper('', root)).toBe('');
  });

  it('with the user own command, its output is exactly that command output and no branch line is added', () => {
    git(root, 'init', '-q', '-b', 'feat-a', root);
    expect(runHelper('echo mine', root)).toBe('mine\n');
  });
});
