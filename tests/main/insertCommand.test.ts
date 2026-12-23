import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandInserter, type CommandInsertDeps } from '../../src/main/sessions/insertCommand';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';
import { tempDir } from '../fixtures/sehProject';

// Real tmux; the "harness" records every byte it receives.
const COMMAND = '/_runit 002-login\nMode: critical';

let dir: string;
let tmux: TmuxServer;
let received: string;

beforeEach(() => {
  dir = tempDir();
  tmux = new TmuxServer(`seh-test-${randomUUID().slice(0, 8)}`);
  received = path.join(dir, 'received');
  fs.writeFileSync(received, '');
});

afterEach(async () => {
  await tmux.run(['kill-server']);
  fs.rmSync(dir, { recursive: true, force: true });
});

// `steps`: [ms after the start, what the harness prints].
async function harness(steps: [number, string][]): Promise<void> {
  const script = path.join(dir, 'harness.cjs');
  fs.writeFileSync(
    script,
    `process.stdin.setRawMode(true);
     process.stdin.on('data', (d) => require('fs').appendFileSync(${JSON.stringify(received)}, d));
     for (const [ms, text] of ${JSON.stringify(steps)}) setTimeout(() => process.stdout.write(text), ms);
     process.stdout.write('up');`,
  );
  await tmux.exec(['-f', '/dev/null', 'new-session', '-d', '-s', 'one', `'${process.execPath}' '${script}'`]);
  await expect.poll(() => tmux.paneText('one'), { timeout: 5000 }).toContain('up');
}

// tmux before `bracket_paste_flag` (3.4 on Ubuntu 24.04) cannot tell whether a pane takes bracketed paste.
const hasFlag = async (): Promise<boolean> => (await tmux.exec(['display-message', '-p', '-t', '=one:', '#{bracket_paste_flag}'])).trim() !== '';

class OldTmux extends TmuxServer {
  override async exec(args: readonly string[]): Promise<string> {
    return args.includes('#{bracket_paste_flag}') ? '\n' : super.exec(args);
  }
}

function inserter(over: Partial<CommandInsertDeps> = {}): CommandInserter {
  return new CommandInserter({
    tmux,
    session: () => ({ tmuxName: 'one' }),
    statusOf: () => 'starting',
    inputLineEmpty: async () => /^>$/m.test((await tmux.paneText('one')) ?? ''),
    timeoutMs: 3000,
    pollMs: 30,
    ...over,
  });
}
const input = (): string => fs.readFileSync(received, 'utf8');

const BRACKETED_ON = '\u001b[?2004h';

describe('inserting a command (100)', () => {
  it('inserts both lines as one bracketed paste, with no Enter', async (ctx) => {
    await harness([[0, BRACKETED_ON]]);
    if (!(await hasFlag())) ctx.skip();
    await expect.poll(() => tmux.exec(['display-message', '-p', '-t', '=one:', '#{bracket_paste_flag}'])).toBe('1\n');
    expect(await inserter().insert('s1', COMMAND, false)).toBe(true);
    await expect.poll(input).toBe(`\u001b[200~${COMMAND}\u001b[201~`);
  });

  it('inserts nothing when the harness does not take bracketed paste', async (ctx) => {
    await harness([]);
    if (!(await hasFlag())) ctx.skip();
    expect(await inserter().insert('s1', COMMAND, false)).toBe(false);
    expect(await inserter({ timeoutMs: 200 }).insert('s1', COMMAND, true)).toBe(false);
    expect(input()).toBe('');
  });

  it('waits for the input line, not only for bracketed paste (a trust dialog asks for it too)', async () => {
    await harness([[0, `${BRACKETED_ON}\r\nTrust this folder?`], [700, '\r\n>']]);
    expect(await inserter({ timeoutMs: 200 }).insert('s1', COMMAND, true)).toBe(false);
    expect(input()).toBe('');
    expect(await inserter().insert('s1', COMMAND, true)).toBe(true);
    await expect.poll(input).toContain(COMMAND);
  });

  it('on a tmux that cannot tell, inserts only into a started harness the app knows', async () => {
    await harness([[0, BRACKETED_ON]]);
    const old = new OldTmux(tmux.socket);
    expect(await inserter({ tmux: old }).insert('s1', COMMAND, false)).toBe(false);
    expect(await inserter({ tmux: old, statusOf: () => 'idle', inputLineEmpty: async () => null }).insert('s1', COMMAND, false)).toBe(false);
    expect(input()).toBe('');
    expect(await inserter({ tmux: old, statusOf: () => 'idle' }).insert('s1', COMMAND, false)).toBe(true);
    await expect.poll(input).toBe(`\u001b[200~${COMMAND}\u001b[201~`);
  });

  it('refuses text that could end the paste or press Enter', async () => {
    await harness([[0, BRACKETED_ON]]);
    const known = inserter({ tmux: new OldTmux(tmux.socket), statusOf: () => 'idle' });
    for (const text of ['/_runit a\u001b[201~\rls', '/_runit a\rls', '/_runit a\u0003']) expect(await known.insert('s1', text, false)).toBe(false);
    expect(await known.insert('s1', COMMAND, false)).toBe(true);
    await expect.poll(input).toBe(`\u001b[200~${COMMAND}\u001b[201~`);
  });

  it('stops waiting when the session ends', async () => {
    await harness([]);
    let running = true;
    setTimeout(() => (running = false), 100);
    const before = Date.now();
    expect(await inserter({ session: () => (running ? { tmuxName: 'one' } : null) }).insert('s1', COMMAND, true)).toBe(false);
    expect(Date.now() - before).toBeLessThan(2000);
  });
});
