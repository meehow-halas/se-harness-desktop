// The note field (058): a small popover at the selection in the Changes pane. Enter adds the note, Cmd/Ctrl+Enter adds it
// and inserts the list, Shift+Enter is a newline, Esc cancels. An empty note adds the reference only.
import type { KeyboardEvent, CSSProperties } from 'react';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { NoteTextArea } from '../ui/Forms';

export interface ComposerProps {
  // The references, shown as "path:range" (display form).
  references: string[];
  // Where the popover sits inside the pane, in pixels.
  position: { left: number; top: number };
  value: string;
  shortcutHint: string;
  onChange(value: string): void;
  onAdd(insert: boolean): void;
  onCancel(): void;
  // 'fixed': the position is in viewport pixels (the Files preview); default: inside the pane (Changes).
  placement?: 'absolute' | 'fixed';
}

export function NoteComposer(props: ComposerProps) {
  const { references, position, value, shortcutHint, onChange, onAdd, onCancel, placement = 'absolute' } = props;
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // An IME composition's Enter confirms the composition, it does not add the note.
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onAdd(true);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onAdd(false);
    }
  }

  const style: CSSProperties = { left: position.left, top: position.top, ...(placement === 'fixed' ? { position: 'fixed' } : {}) };
  return (
    <div className="review-composer" role="dialog" aria-label={STRINGS.review.popoverLabel} style={style}>
      <ul className="review-composer__refs">
        {references.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <NoteTextArea
        label={STRINGS.review.textareaLabel}
        rows={3}
        value={value}
        onChange={onChange}
        autoFocus
        onKeyDown={onKey}
        className="review-composer__text"
      />
      <p className="review-composer__hint">
        {shortcutHint}
        {value.trim() === '' ? ` · ${STRINGS.review.emptyHint}` : ''}
      </p>
      <div className="review-composer__actions">
        <Button compact className="ghost" onPress={onCancel}>
          {STRINGS.changes.cancel}
        </Button>
      </div>
    </div>
  );
}
