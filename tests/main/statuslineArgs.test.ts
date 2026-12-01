import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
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
