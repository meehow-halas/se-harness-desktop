import { describe, expect, it } from 'vitest';
import { AUTO_NAME_MAX_LENGTH, deriveAutoName, promptFromPayload } from '../../src/main/sessions/sessionName';

describe('auto name from the first prompt (021)', () => {
  it('uses a short prompt as it is', () => {
    expect(deriveAutoName('Fix the login redirect bug')).toBe('Fix the login redirect bug');
  });

  it('takes only the first non-empty line of a multi-line prompt', () => {
    const prompt: string = '\n\n  Refactor the parser  \nthen add tests\n';
    expect(deriveAutoName(prompt)).toBe('Refactor the parser');
  });

  it('takes the first line of a CRLF or CR prompt', () => {
    expect(deriveAutoName('Plan the release\r\nthen tag it')).toBe('Plan the release');
    expect(deriveAutoName('Plan the release\rthen tag it')).toBe('Plan the release');
  });

  it('skips a first line that holds only control characters', () => {
    expect(deriveAutoName('\u0007\u0008\nAdd the retry logic')).toBe('Add the retry logic');
  });

  it('collapses whitespace runs and removes control characters', () => {
    const prompt: string = 'Add\t\tthe   \u0007retry\u001b  logic';
    expect(deriveAutoName(prompt)).toBe('Add the retry logic');
  });

  it('cuts a long prompt at the last word boundary within 40 characters and adds an ellipsis', () => {
    const prompt: string = 'word '.repeat(24).trim(); // 119 characters
    const name = deriveAutoName(prompt);
    expect(name).not.toBeNull();
    const base = (name ?? '').replace(/…$/, '');
    expect(name?.endsWith('…')).toBe(true);
    expect(base.length).toBeLessThanOrEqual(AUTO_NAME_MAX_LENGTH);
    expect(base.length).toBeGreaterThan(AUTO_NAME_MAX_LENGTH - 5);
    expect(base.split(' ').every((word) => word === 'word')).toBe(true);
  });

  it('keeps the word before a space that is the 41st character', () => {
    const prompt: string = `${'a'.repeat(19)} ${'b'.repeat(20)} ${'c'.repeat(30)}`;
    expect(deriveAutoName(prompt)).toBe(`${'a'.repeat(19)} ${'b'.repeat(20)}…`);
  });

  it('cuts before a word that would pass the 40th character', () => {
    const prompt: string = `${'a'.repeat(19)} ${'b'.repeat(19)} ${'c'.repeat(30)}`;
    expect(deriveAutoName(prompt)).toBe(`${'a'.repeat(19)} ${'b'.repeat(19)}…`);
  });

  it('hard-cuts a single word longer than the limit', () => {
    const prompt: string = 'x'.repeat(120);
    expect(deriveAutoName(prompt)).toBe(`${'x'.repeat(AUTO_NAME_MAX_LENGTH)}…`);
  });

  it('does not split a surrogate pair at the cut', () => {
    const prompt: string = `${'a'.repeat(39)}😀${'b'.repeat(20)}`;
    expect(deriveAutoName(prompt)).toBe(`${'a'.repeat(39)}😀…`);
  });

  it('returns no name for a slash command, a wake message, or an empty prompt', () => {
    expect(deriveAutoName('/model')).toBeNull();
    expect(deriveAutoName('[sehd] wake: child finished')).toBeNull();
    expect(deriveAutoName('   \n  ')).toBeNull();
  });

  it('skips a slash command or wake message even with leading control characters or whitespace', () => {
    expect(deriveAutoName('\u0007/model')).toBeNull();
    expect(deriveAutoName('  [sehd] wake')).toBeNull();
  });

  it('a slash later in the text does not disqualify the prompt', () => {
    expect(deriveAutoName('Explain /model usage')).toBe('Explain /model usage');
  });

  it('reads the prompt text from a hook payload only when it is a string', () => {
    expect(promptFromPayload({ prompt: 'Add tests', session_id: 'x' })).toBe('Add tests');
    expect(promptFromPayload({ prompt: 3 })).toBeNull();
    expect(promptFromPayload({ message: 'Add tests' })).toBeNull();
    expect(promptFromPayload('Add tests')).toBeNull();
  });
});

describe('auto name from a tag-wrapped first prompt (038 R1)', () => {
  it('names the session from the text inside a wrapper tag', () => {
    expect(deriveAutoName('<agent-message from="a84162f337">Fix the login bug</agent-message>')).toBe('Fix the login bug');
  });

  it('unwraps nested wrapper tags', () => {
    const prompt: string = '<outer kind="x"><inner-note a=\'1\' b="2">Review the parser</inner-note></outer>';
    expect(deriveAutoName(prompt)).toBe('Review the parser');
  });

  it('unwraps a multi-line wrapped prompt and takes its first line', () => {
    const prompt: string = '<agent-message from="x">\n\n  Plan the release\nthen tag it\n</agent-message>\n';
    expect(deriveAutoName(prompt)).toBe('Plan the release');
  });

  it('applies the 40-character rule to the unwrapped text', () => {
    const inner: string = 'word '.repeat(24).trim();
    const name = deriveAutoName(`<agent-message from="x">${inner}</agent-message>`);
    expect(name).toBe(deriveAutoName(inner));
    expect(name?.startsWith('<')).toBe(false);
  });

  it('keeps tags inside the user text', () => {
    expect(deriveAutoName('Use <div> here')).toBe('Use <div> here');
    expect(deriveAutoName('<b>bold</b> is wrong here')).toBe('<b>bold</b> is wrong here');
  });

  it('does not unwrap when the first tag closes before the end of the prompt', () => {
    expect(deriveAutoName('<b>one</b> and <b>two</b>')).toBe('<b>one</b> and <b>two</b>');
  });

  it('does not unwrap when the closing tag does not match the opening one', () => {
    expect(deriveAutoName('<agent-message>text</other>')).toBe('<agent-message>text</other>');
  });

  it('does not name the session from a wrapped slash command, wake message or empty text', () => {
    expect(deriveAutoName('<agent-message from="x">/clear</agent-message>')).toBeNull();
    expect(deriveAutoName('<agent-message from="x">[sehd] wake</agent-message>')).toBeNull();
    expect(deriveAutoName('<agent-message from="x">   </agent-message>')).toBeNull();
    expect(deriveAutoName('<agent-message from="x"></agent-message>')).toBeNull();
  });
});
