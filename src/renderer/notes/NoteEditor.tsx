// The note editor (060 D1-D10): one non-modal popover for editing a note of the footer's list. It sits above the footer
// (position fixed, computed by the bar), so the rows keep their layout. Enter or Cmd/Ctrl+Enter saves, Shift+Enter is a
// newline, Escape cancels. No save on blur, no dismiss on an outside click.
import { useId, type CSSProperties, type KeyboardEvent } from 'react';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { NoteTextArea } from '../ui/Forms';

export interface NoteEditorProps {
  id: string;
  number: number;
  references: string[];
  value: string;
  // Viewport placement from the bar: left and width, bottom edge above the footer, and the height limit.
  style: CSSProperties;
  onChange(value: string): void;
  onSave(): void;
  onCancel(): void;
}

export function NoteEditor(props: NoteEditorProps) {
  const { id, number, references, value, style, onChange, onSave, onCancel } = props;
  const hintId = useId();
  const empty = value.trim() === '';

  // Escape from any element of the dialog closes only the editor: it does not reach the grid, the panel or the splitter.
  function onDialogKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    }
  }

  function onFieldKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // An IME composition's Enter confirms the composition, it does not save.
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!empty) onSave();
    }
  }

  return (
    <div id={id} className="review-editor" role="dialog" aria-label={STRINGS.review.editorLabel(number)} style={style} onKeyDown={onDialogKey}>
      <ul className="review-composer__refs">
        {references.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <NoteTextArea label={STRINGS.review.editorField(number)} rows={3} value={value} onChange={onChange} autoFocus onKeyDown={onFieldKey} className="review-composer__text" />
      <p id={hintId} className="review-composer__hint">
        {STRINGS.review.editorHint}
        {empty ? ` · ${STRINGS.review.editorEmpty}` : ''}
      </p>
      <div className="review-composer__actions">
        <Button onPress={onCancel}>{STRINGS.changes.cancel}</Button>
        <Button variant="primary" aria-disabled={empty} aria-describedby={hintId} onPress={() => (empty ? undefined : onSave())}>
          {STRINGS.review.save}
        </Button>
      </div>
    </div>
  );
}
