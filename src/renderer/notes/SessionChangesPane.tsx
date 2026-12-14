// The Changes pane of a session (058). The review notes come from the owner above the side pane, so they survive a
// switch of pane kind; a save refusal is reported there.
import { ChangesPanel } from '../changes/ChangesPanel';
import type { ShellScopeDto } from '../../shared/api';
import type { ReviewNotesApi } from './useReviewNotes';

export interface SessionChangesPaneProps {
  notes: ReviewNotesApi;
  scope: ShellScopeDto;
  name: string;
  onReveal(absolutePath: string): void;
  inputStatus: string | undefined;
  onInsertText(text: string): void;
}

export function SessionChangesPane(props: SessionChangesPaneProps) {
  const { notes, scope, name, onReveal, inputStatus, onInsertText } = props;
  return (
    <ChangesPanel
      scope={scope}
      name={name}
      onReveal={onReveal}
      notes={notes}
      inputStatus={inputStatus}
      onInsertText={onInsertText}
    />
  );
}
