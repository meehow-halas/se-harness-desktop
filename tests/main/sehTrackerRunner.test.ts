import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scriptsSignature, TrackerSettings } from '../../src/main/seh/trackerConsent';
import { failureOf, parseGetOutput, TrackerRunner, type CallRequest, type CallResult } from '../../src/main/seh/trackerRunner';
import { tempDir, write } from '../fixtures/sehProject';

let dir: string;
let runner: TrackerRunner;

beforeEach(() => {
  dir = tempDir();
  runner = new TrackerRunner({ env: () => process.env, graceMs: 300 });
});

afterEach(() => {
  runner.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

function script(body: string): void {
  write(dir, '.seh/scripts/jira', `#!/bin/sh\n${body}\n`);
  fs.chmodSync(path.join(dir, '.seh/scripts/jira'), 0o755);
}

function request(key: string, extra: Partial<CallRequest> = {}): { request: CallRequest; result: Promise<CallResult | null> } {
  let done!: (result: CallResult | null) => void;
  const result = new Promise<CallResult | null>((resolve) => (done = resolve));
  return { request: { id: key, root: dir, script: 'jira', key, userRequest: null, owners: new Set(['a']), allowed: async () => true, started: () => undefined, done, ...extra }, result };
}

const lines = (name: string): string[] => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), 'utf8').split('\n').filter(Boolean) : []);
const OUTPUT = "printf 'OK\\nkey: %s\\nsummary: S %s\\nstatus: Doing\\nissuetype: Task\\nBEGIN spec\\nthe spec\\nEND spec\\nBEGIN prompt\\n\\nEND prompt\\nBEGIN log\\n\\nEND log\\n' \"$2\" \"$2\"";

describe('the get output', () => {
  it('keeps marker lines that are part of the content', () => {
    const output = 'OK\nkey: A-1\nsummary: Title\nstatus: In Review\nissuetype: Task\nBEGIN spec\na\nEND spec\nb\nEND prompt\nEND spec\nBEGIN prompt\np\nBEGIN log\nEND log\nEND prompt\nBEGIN log\nl\nEND log\nmore\nEND log\n';
    expect(parseGetOutput(output)).toEqual({
      summary: 'Title',
      status: 'In Review',
      spec: 'a\nEND spec\nb\nEND prompt',
      prompt: 'p\nBEGIN log\nEND log',
      log: 'l\nEND log\nmore',
    });
    expect(parseGetOutput('BLOCKED: x — y\n')).toBeNull();
  });

  it('names why a call failed', () => {
    const kind = (line: string): string => failureOf(`${line}\n`, 1).kind;
    expect(kind('BLOCKED: Jira token is missing — put jiraToken in harness.credentials.local.json')).toBe('credentials');
    expect(kind('BLOCKED: Azure DevOps request failed — check the organization URL and retry')).toBe('network');
    expect(kind('BLOCKED: Jira HTTP 404: Issue does not exist — fix')).toBe('not-found');
    expect(kind('BLOCKED: Jira HTTP 401 — fix')).toBe('refused');
    expect(failureOf('BLOCKED: node is not available — install', 1)).toMatchObject({ kind: 'program', program: 'node' });
    expect(failureOf('garbage', 7)).toEqual({ kind: 'other', line: 'exit 7', program: null });
  });
});

describe('running the script', () => {
  it('calls only get, with the user words as one argument and no shell', async () => {
    script(`printf '%s\\n' "$@" >> args\n${OUTPUT}`);
    const call = request('A-1', { userRequest: 'Show $(touch hacked) item' });
    runner.add(call.request);
    expect(await call.result).toMatchObject({ ok: true, content: { summary: 'S A-1', spec: 'the spec' } });
    expect(lines('args')).toEqual(['get', 'A-1', '--user-request', 'Show $(touch hacked) item']);
    expect(fs.existsSync(path.join(dir, 'hacked'))).toBe(false);
  });

  it('starts nothing without consent and says so when the script is missing', async () => {
    script('touch ran');
    const refused = request('A-1', { allowed: async () => false });
    runner.add(refused.request);
    expect(await refused.result).toMatchObject({ ok: false, failure: { kind: 'consent' } });
    expect(fs.existsSync(path.join(dir, 'ran'))).toBe(false);
    fs.rmSync(path.join(dir, '.seh'), { recursive: true });
    const gone = request('A-2');
    runner.add(gone.request);
    expect(await gone.result).toMatchObject({ ok: false, failure: { kind: 'script-missing' } });
  });

  it('runs at most four at once, one per task, the opened task first', async () => {
    script(`echo "$2" >> started\nwhile [ ! -f go ]; do sleep 0.05; done\n${OUTPUT}`);
    // The order the runner starts them in; two scripts started together may write in either order.
    const order: string[] = [];
    const tracked = (key: string) => request(key, { started: () => order.push(key) });
    const calls = ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6'].map(tracked);
    for (const call of calls) runner.add(call.request);
    const again = request('A-1');
    runner.add(again.request);
    expect(await again.result).toBeNull();
    const opened = tracked('A-6');
    runner.add(opened.request, true);
    await vi.waitFor(() => expect(lines('started')).toHaveLength(4), { timeout: 10_000 });
    await new Promise((r) => setTimeout(r, 200));
    expect(lines('started').sort()).toEqual(['A-1', 'A-2', 'A-3', 'A-4']);
    write(dir, 'go', '');
    await Promise.all(calls.map((c) => c.result));
    expect(lines('started')).toHaveLength(6);
    expect(order.slice(4)).toEqual(['A-6', 'A-5']);
  });

  it('ends a hanging call after its time limit and lets the script clean up', async () => {
    runner = new TrackerRunner({ env: () => process.env, timeoutMs: 400, graceMs: 2000 });
    script("tmp=secret; touch $tmp\ntrap 'rm -f secret; echo cleaned >> cleaned' EXIT\nx=$(sleep 30) || { echo 'BLOCKED: Jira request failed — retry'; exit 1; }");
    const call = request('A-1');
    const at = Date.now();
    runner.add(call.request);
    expect(await call.result).toMatchObject({ ok: false, failure: { kind: 'timeout' } });
    expect(Date.now() - at).toBeLessThan(10_000);
    expect(lines('cleaned')).toEqual(['cleaned']);
    expect(fs.existsSync(path.join(dir, 'secret'))).toBe(false);
  });

  it('ends a call whose helper keeps the output open after the script is gone', async () => {
    script('sleep 30 &\nexit 1');
    const call = request('A-1');
    runner.add(call.request);
    expect(await call.result).toMatchObject({ ok: false });
  });

  it('drops queued calls of a closed view and ends running ones on cancel', async () => {
    script(`echo "$2" >> started\ntrap 'echo "$0" >> cleaned' EXIT\nsleep 30 || exit 1`);
    const calls = ['A-1', 'A-2', 'A-3', 'A-4', 'A-5'].map((key) => request(key));
    for (const call of calls) runner.add(call.request);
    await vi.waitFor(() => expect(lines('started')).toHaveLength(4), { timeout: 10_000 });
    runner.drop('a');
    expect(await calls[4].result).toBeNull();
    runner.cancel(dir);
    expect(await Promise.all(calls.map((c) => c.result))).toEqual([null, null, null, null, null]);
    expect(lines('started')).toHaveLength(4);
    expect(lines('cleaned')).toHaveLength(4);
  });
});

describe('the consent signature', () => {
  it('changes with any script file and with the tracker address', async () => {
    script('true');
    const before = await scriptsSignature(dir, ['jira', 'https://a', 'me']);
    expect(await scriptsSignature(dir, ['jira', 'https://a', 'me'])).toBe(before);
    expect(await scriptsSignature(dir, ['jira', 'https://b', 'me'])).not.toBe(before);
    expect(await scriptsSignature(dir, ['jira', 'https://a', 'you'])).not.toBe(before);
    write(dir, '.seh/scripts/lib.sh', 'x');
    expect(await scriptsSignature(dir, ['jira', 'https://a', 'me'])).not.toBe(before);
  });
});

describe('the stored consent and keys', () => {
  it('asks first, asks again when the signature changes, and forgets on withdrawal; keys are kept once per directory', () => {
    const values = new Map<string, unknown>();
    const settings = new TrackerSettings({
      get: (key, fallback) => (values.has(key as string) ? (values.get(key as string) as string) : fallback),
      set: (key, value) => void values.set(key as string, value),
      delete: (key) => void values.delete(key as string),
    });
    expect(settings.consent('/a', 's1')).toBe('needed');
    settings.allow('/a', 's1');
    expect([settings.consent('/a', 's1'), settings.consent('/a', 's2'), settings.consent('/b', 's1')]).toEqual(['allowed', 'changed', 'needed']);
    settings.withdraw('/a');
    expect(settings.consent('/a', 's1')).toBe('needed');
    settings.addKey('/a', 'A-1');
    settings.addKey('/a', 'A-1');
    settings.addKey('/a', 'A-2');
    expect([settings.keys('/a'), settings.keys('/b')]).toEqual([['A-1', 'A-2'], []]);
    settings.removeKey('/a', 'A-1');
    expect(settings.keys('/a')).toEqual(['A-2']);
    expect([...values.keys()].every((key) => key.length <= 200)).toBe(true);
  });
});
