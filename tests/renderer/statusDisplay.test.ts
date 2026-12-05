import { describe, expect, it } from 'vitest';
import { isDisplayStatus, statusDisplay, type DisplayStatus } from '../../src/renderer/status/display';

const ALL: DisplayStatus[] = ['starting', 'working', 'needs_input', 'maybe_needs_input', 'idle', 'error', 'exited', 'unknown'];

describe('status label and icon map (011 D8)', () => {
  it.each(ALL)('%s has a text label, a static icon and a tooltip (never colour alone)', (status) => {
    const d = statusDisplay(status);
    expect(d.label.length).toBeGreaterThan(0);
    expect(d.icon.length).toBeGreaterThan(0);
    expect(d.tooltip.length).toBeGreaterThan(0);
  });

  it('uses the spec labels and short forms', () => {
    expect(statusDisplay('needs_input')).toMatchObject({ label: 'Needs input', short: 'Input' });
    expect(statusDisplay('maybe_needs_input')).toMatchObject({ label: 'Maybe needs input', short: 'Input?' });
    expect(statusDisplay('error')).toMatchObject({ label: 'Error', icon: 'alert-circle' });
  });

  it('unknown carries the exact first-update tooltip', () => {
    expect(statusDisplay('unknown').tooltip).toBe('Waiting for the first status update');
  });

  it('every status shown as its own state has its own icon shape (017)', () => {
    const icons = [...ALL, 'off' as const].map((s) => statusDisplay(s).icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('recognises only known statuses (null and unknown strings are not display statuses)', () => {
    expect(isDisplayStatus('working')).toBe(true);
    expect(isDisplayStatus(null)).toBe(false);
    expect(isDisplayStatus('killed')).toBe(false);
  });
});
