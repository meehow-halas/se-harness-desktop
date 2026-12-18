// The Changes pane of a session (058). The review notes come from the owner above the side pane, so they survive a
// switch of pane kind; a save refusal is reported there.
import { ChangesPanel } from '../changes/ChangesPanel';
import type { ShellScopeDto } from '../../shared/api';
import type { NoteRef } from '../../shared/reviewNotes';
import type { ReviewNotesApi } from './useReviewNotes';

export interface SessionChangesPaneProps {
  notes: ReviewNotesApi;
  scope: ShellScopeDto;
  worktree: string | null;
  onWorktreeChange(path: string | null): void;
  vanishedNotice: boolean;
  onWorktreeVanished(): void;
  name: string;
  onReveal(absolutePath: string): void;
  inputStatus: string | undefined;
  onInsertText(text: string): void;
  onOpenArtifact?(ref: NoteRef): void;
}

export function SessionChangesPane(props: SessionChangesPaneProps) {
  const { notes, scope, worktree, onWorktreeChange, vanishedNotice, onWorktreeVanished, name, onReveal, inputStatus, onInsertText, onOpenArtifact } = props;
  return (
    <ChangesPanel
      scope={scope}
      worktree={worktree}
      onWorktreeChange={onWorktreeChange}
      vanishedNotice={vanishedNotice}
      onWorktreeVanished={onWorktreeVanished}
      name={name}
      onReveal={onReveal}
      notes={notes}
      inputStatus={inputStatus}
      onInsertText={onInsertText}
      onOpenArtifact={onOpenArtifact}
    />
  );
}
