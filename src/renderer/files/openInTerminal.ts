import type { ShellScopeDto, ShellStartDto } from '../../shared/api';
import { cdCommandFor } from './terminalTarget';

// The part of window.seh.openShells that "Open in terminal" (046) uses, and what it does with the outcome. Passed in so the
// branches are testable without the view.
export interface OpenInTerminalDeps {
  shells: {
    open(scope: ShellScopeDto, cols: number, rows: number, directory: string): Promise<ShellStartDto>;
    input(key: string, data: string): void;
  };
  // The scope's terminal pane is shown and focused.
  showPane(): void;
  // The start was refused (missing folder, tmux); the caller shows the reason.
  fail(reason: unknown): void;
}

// Starts or reuses the scope's shell in `directory` (046 Q1, Q2). A running shell (`reused`) gets a `cd` typed into it, then
// the pane is shown; a new shell is started in the directory by the main process. A refused start shows the reason and
// types nothing, so a running shell is left as it was.
export async function openInTerminal(deps: OpenInTerminalDeps, scope: ShellScopeDto, directory: string): Promise<void> {
  let started: ShellStartDto;
  try {
    started = await deps.shells.open(scope, 80, 24, directory);
  } catch (reason: unknown) {
    deps.fail(reason);
    return;
  }
  if (started.reused) deps.shells.input(started.key, cdCommandFor(directory));
  deps.showPane();
}
