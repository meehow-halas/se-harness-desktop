import { useState } from 'react';
import type { CursorHooksApplyDto, CursorHooksOfferDto } from '../../shared/api';
import { Modal } from '../ui/Dialog';
import { HooksDiff } from './HooksDiff';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

// App name used in the consent text (010 D13). One constant, no i18n library.
export const APP_NAME = 'SE Harness';

type PlanOffer = Extract<CursorHooksOfferDto, { kind: 'plan' }>;
type ErrorOffer = Extract<CursorHooksOfferDto, { kind: 'error' }>;

export interface CursorHooksConsentDialogProps {
  projectName: string;
  directory: string;
  offer: PlanOffer | ErrorOffer;
  // Called once the user has chosen: `added` after a write, `declined` for "Don't set up" or Esc.
  onDone(outcome: 'added' | 'declined'): void;
  onToast(text: string): void;
  // Asks the main process for a fresh offer (used by "Try again" after an error).
  onRetry(): Promise<CursorHooksOfferDto>;
}

// Consent for the project's `.cursor/hooks.json` (010 D1–D6). Nothing is written until "Add hooks" is chosen.
export function CursorHooksConsentDialog(props: CursorHooksConsentDialogProps) {
  const { projectName, directory, onDone, onToast, onRetry } = props;
  const [offer, setOffer] = useState<PlanOffer | ErrorOffer>(props.offer);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const name = offer.kind === 'plan' || offer.kind === 'error' ? offer.path : directory;
  const shownName = relativeName(name, directory);

  async function decline(): Promise<void> {
    setBusy(true);
    try {
      await window.seh.cursorHooks.decline(directory);
    } finally {
      setBusy(false);
    }
    onToast(`Cursor status tracking is off for ${projectName}. You can turn it on in the project settings.`);
    onDone('declined');
  }

  async function add(): Promise<void> {
    setBusy(true);
    setFailure(null);
    let result: CursorHooksApplyDto;
    try {
      result = await window.seh.cursorHooks.apply(directory);
    } catch (err) {
      result = { ok: false, message: (err as Error).message };
    }
    if (!result.ok) {
      setBusy(false);
      setFailure(result.message);
      return;
    }
    onToast(`Cursor status tracking is on for ${projectName}`);
    onDone('added');
  }

  async function retry(): Promise<void> {
    setBusy(true);
    setFailure(null);
    try {
      const next = await onRetry();
      if (next.kind === 'plan' || next.kind === 'error') setOffer(next);
    } finally {
      setBusy(false);
    }
  }

  const busyLabel = busy && offer.kind === 'plan' ? 'Adding hooks…' : null;
  return (
    <Modal title="Set up Cursor status tracking?" onClose={() => void decline()} busy={busy}>
      <div aria-busy={busy || undefined}>
        {offer.kind === 'error' ? (
          <Banner tone="error" role="alert">
            <p>
              Could not read {offer.path}. {offer.reason}
              {offer.line !== null ? ` (line ${offer.line})` : ''} The file was not changed. Fix the file and try again, or
              continue without status tracking.
            </p>
          </Banner>
        ) : (
          <>
            <p id="cursor-hooks-consent-body">
              {APP_NAME} can show what Cursor is doing (working, idle, needs input). To do this it adds hook entries to{' '}
              {shownName}. The entries run only in sessions started by {APP_NAME}; Cursor started anywhere else sends
              nothing. Your other entries are not changed.
            </p>
            <p>Sessions started by {APP_NAME} also skip Cursor&apos;s workspace trust prompt for this folder.</p>
            <p>Whether to commit this file is up to you; {APP_NAME} does not change git.</p>
            <HooksDiff offer={offer} name={shownName} />
          </>
        )}
        {failure && (
          <Banner tone="error" role="alert">
            <p>{failure}</p>
          </Banner>
        )}
        <div className="dialog-actions">
          <Button type="button" onPress={() => void decline()} isDisabled={busy}>
            Don&apos;t set up
          </Button>
          {offer.kind === 'plan' ? (
            <Button type="button" className="primary" autoFocus onPress={() => void add()} isDisabled={busy} aria-describedby="cursor-hooks-consent-body">
              {busyLabel ?? 'Add hooks'}
            </Button>
          ) : (
            <Button type="button" className="primary" onPress={() => void retry()} isDisabled={busy}>
              Try again
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

// The file path shown as `<project folder>/.cursor/hooks.json` (the full path is in the error text).
function relativeName(file: string, directory: string): string {
  const prefix = `${directory.replace(/\/$/, '')}/`;
  return file.startsWith(prefix) ? file.slice(prefix.length) : file;
}
