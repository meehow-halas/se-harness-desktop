import { primaryChord, type ShortcutPlatform } from '../../shared/shortcuts';
import { STRINGS } from '../projects/strings';
import { withChord } from '../ui/shortcutHint';
import type { PaneKind } from './sessionLayout';

// Tooltips and names of the side-pane controls with their chords (038 R6, R8). Chords come from the shared table.

// The mode button (038 D5): it names the action for the displayed mode; its tooltip and accessible name are this string.
export function modeButtonLabel(split: boolean, platform: ShortcutPlatform): string {
  return withChord(split ? STRINGS.shell.toFullView : STRINGS.shell.toSplitView, primaryChord('toggleSidePaneMode', platform));
}

// The Terminal | Files switch (038 D9): the tooltip carries the chord; the accessible name stays the plain label.
export function kindLabel(kind: PaneKind): string {
  if (kind === 'tasks') return STRINGS.tasks.title;
  if (kind === 'artifacts') return STRINGS.artifacts.title;
  if (kind === 'worktrees') return STRINGS.worktrees.title;
  if (kind === 'changes') return STRINGS.changes.title;
  return kind === 'files' ? STRINGS.files.title : STRINGS.files.terminal;
}

// The tab's tooltip: the label and its chord (038 D9, 057).
export function kindTooltip(kind: PaneKind, platform: ShortcutPlatform): string {
  return withChord(kindLabel(kind), primaryChord(kindAction(kind), platform));
}

// The chord action that shows a kind (031, 050, 057): Files, Changes and Worktrees have their own chords, Terminal the shell chord.
export function kindAction(kind: PaneKind): 'toggleShell' | 'files' | 'changes' | 'worktrees' | 'artifacts' | 'tasks' {
  if (kind === 'tasks') return 'tasks';
  if (kind === 'artifacts') return 'artifacts';
  if (kind === 'worktrees') return 'worktrees';
  return kind === 'files' ? 'files' : kind === 'changes' ? 'changes' : 'toggleShell';
}

// The Open / Hide shell button in the session bar (038 D9), following whether the pane is shown.
export function shellButtonLabel(shown: boolean): string {
  return shown ? STRINGS.shell.hide : STRINGS.shell.open;
}

export function shellButtonTooltip(shown: boolean, platform: ShortcutPlatform): string {
  return withChord(shellButtonLabel(shown), primaryChord('toggleShell', platform));
}
