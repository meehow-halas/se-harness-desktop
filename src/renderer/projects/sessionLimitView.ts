import { SESSION_LIMIT_MAX, SESSION_LIMIT_MIN } from '../../shared/sessionLimit';
import { STRINGS } from './strings';

// What a session-limit field holds after the user typed or left it (045).
// `empty` is an empty box: for an override it means nothing was typed, so nothing is saved.
export type LimitText = { kind: 'empty' } | { kind: 'value'; value: number } | { kind: 'invalid' };

// A whole number from 0 to 100 is a value. Anything else typed (a sign, a decimal, a word, out of range) is invalid.
export function parseLimitText(text: string): LimitText {
  const trimmed = text.trim();
  if (trimmed === '') return { kind: 'empty' };
  if (!/^\d+$/.test(trimmed)) return { kind: 'invalid' };
  const value = Number(trimmed);
  return value >= SESSION_LIMIT_MIN && value <= SESSION_LIMIT_MAX ? { kind: 'value', value } : { kind: 'invalid' };
}

export type LimitSavePlan = { kind: 'invalid' } | { kind: 'same' } | { kind: 'save'; value: number };

// Saved on blur or Enter. An invalid value is not saved and the last saved one stays. The same value saves nothing.
export function planLimitSave(text: string, saved: number | null): LimitSavePlan {
  const parsed = parseLimitText(text);
  if (parsed.kind === 'invalid') return { kind: 'invalid' };
  if (parsed.kind === 'empty') return { kind: 'same' };
  return parsed.value === saved ? { kind: 'same' } : { kind: 'save', value: parsed.value };
}

// The text line under an inheriting field: it names the real source of the value (045 D8).
export function inheritedLabel(source: 'project' | 'global', value: number): string {
  return source === 'project' ? STRINGS.sessionLimit.inheritedFromProject(value) : STRINGS.sessionLimit.inheritedFromGlobal(value);
}
