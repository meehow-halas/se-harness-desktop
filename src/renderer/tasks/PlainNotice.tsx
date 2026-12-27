import { useEffect, useLayoutEffect, useRef } from 'react';
import type { SehPlain } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { useToasts } from '../ui/Toasts';

// Why seh is not used (109): one static line, and after a fresh clone the command that installs it, to copy.

// The project of a seh directory the line is about (112).
export interface PlainProject {
  project: string;
  sharedMissing?: boolean;
}

function text(plain: SehPlain, seh: PlainProject | undefined): string {
  if (seh !== undefined) {
    if (plain.reason === 'not-installed') return STRINGS.tasks.sehNotInstalled(seh.project);
    if (plain.reason === 'absent') return STRINGS.tasks.sehAbsent(seh.project);
    return seh.sharedMissing ? STRINGS.tasks.sehSharedMissing(plain.setup) : STRINGS.tasks.sehNotSetUp(seh.project, plain.setup);
  }
  if (plain.reason === 'not-installed') return STRINGS.tasks.notInstalled;
  return plain.reason === 'not-set-up' ? STRINGS.tasks.notSetUp(plain.setup) : STRINGS.tasks.absent;
}

export function PlainNotice({ plain, seh }: { plain: SehPlain; seh?: PlainProject }) {
  const toasts = useToasts();
  const command = STRINGS.tasks.installCommand;
  const copy = (): void => {
    void window.seh.clipboard.writeText(command).then(
      () => toasts.show({ text: seh === undefined ? STRINGS.tasks.installCopied : STRINGS.tasks.sehInstallCopied, retry: null }),
      () => toasts.add({ text: STRINGS.tasks.installCopyFailed(command), sticky: true, pinned: true, action: { label: STRINGS.tasks.copyInstall, run: copy } }),
    );
  };
  return (
    <div className="tasks-plain">
      <p>{text(plain, seh)}</p>
      {plain.reason !== 'not-installed' ? null : (
        <Button type="button" compact title={command} onPress={copy}>
          {STRINGS.tasks.copyInstall}
        </Button>
      )}
    </div>
  );
}

// The actions, their menu, the change list and "Show log" keep focus by their own rule (107).
const OWN_RULE = '.split-button, .tasks-changes, .tasks-changes__log';

// Keeps focus in the Tasks tab when a switch between commands and prompts takes the focused control away: to the
// selected task's row, else the search field, else "Refresh". `mode` changes with such a switch.
export function useKeptInPanel(mode: string | null): void {
  const held = useRef<Element | null>(null);
  const before = useRef(mode);
  useEffect(() => {
    const track = (e: Event): void => {
      const target = e.target as Element;
      held.current = target.closest?.('.tasks-panel') ? target : null;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track);
    };
  }, []);
  useLayoutEffect(() => {
    if (mode === null) return;
    const was = before.current;
    before.current = mode;
    const last = held.current;
    if (was === null || was === mode || last === null || last.isConnected || last.closest(OWN_RULE)) return;
    if (document.activeElement !== null && document.activeElement !== document.body) return;
    const panel = document.querySelector('.tasks-panel');
    const next =
      panel?.querySelector<HTMLElement>('.tasks-list [aria-selected="true"]') ??
      panel?.querySelector<HTMLElement>('.tasks-toolbar input') ??
      panel?.querySelector<HTMLElement>('[data-action="refresh"]');
    next?.focus();
  });
}
