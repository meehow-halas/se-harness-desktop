import fs from 'node:fs';
import path from 'node:path';

// The user's own statusline command from ~/.claude/settings.json (013). Read-only: the file is never written.
// Returns '' when there is no command statusline (the helper then only records usage).
export function userStatuslineCommand(settingsText: string): string {
  let raw: unknown;
  try {
    raw = JSON.parse(settingsText);
  } catch {
    return '';
  }
  if (typeof raw !== 'object' || raw === null) return '';
  const statusLine = (raw as Record<string, unknown>).statusLine;
  if (typeof statusLine !== 'object' || statusLine === null) return '';
  const { type, command } = statusLine as Record<string, unknown>;
  return type === 'command' && typeof command === 'string' ? command : '';
}

// Reads the user's settings file. A missing or unreadable file gives '' (no statusline to forward).
export function readUserStatuslineCommand(home: string): string {
  try {
    return userStatuslineCommand(fs.readFileSync(path.join(home, '.claude', 'settings.json'), 'utf8'));
  } catch {
    return '';
  }
}
