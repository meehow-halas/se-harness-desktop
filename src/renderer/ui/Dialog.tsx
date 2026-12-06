import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Dialog as AriaDialog, Heading, Modal as AriaModal, ModalOverlay } from 'react-aria-components';
import { DialogClose } from './DialogClose';

// The one dialog of the app (026 D5, D6): React Aria ModalOverlay + Modal + Dialog. Focus moves in and returns to the
// opener, Tab stays inside, Esc closes only the topmost layer. `busy`: a request is in flight; Esc, outside click and the
// close button do nothing then (the result must land in the dialog). Initial focus: a field marked `autoFocus` in a form,
// the cancel button marked `autoFocus` in a confirmation; otherwise the dialog itself.
export interface ModalProps {
  title: string;
  onClose(): void;
  busy?: boolean;
  describedBy?: string;
  wide?: boolean;
  output?: boolean;
  children: ReactNode;
}

function markModal(element: HTMLElement | null): void {
  element?.setAttribute('aria-modal', 'true');
}

export function Modal({ title, onClose, busy = false, describedBy, wide = false, output = false, children }: ModalProps) {
  const panelClass = output ? 'modal modal--output' : wide ? 'modal modal--wide' : 'modal';
  const dialogRef = useRef<HTMLElement | null>(null);
  const setDialogRef = useCallback((el: HTMLElement | null) => {
    markModal(el);
    dialogRef.current = el;
  }, []);

  // Esc closes the topmost dialog wherever focus is (025: focus may sit on the body or in the terminal behind the
  // backdrop). Capture on the window runs first; an open menu inside the dialog takes its own Escape.
  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const backdrops = document.querySelectorAll('.modal-backdrop');
      if (backdrops[backdrops.length - 1] !== dialogRef.current?.closest('.modal-backdrop')) return;
      if (document.querySelector('[role="menu"]') !== null) return;
      e.preventDefault();
      e.stopPropagation();
      if (!busy) onClose();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [busy, onClose]);

  return (
    <ModalOverlay
      className="modal-backdrop"
      isOpen
      isDismissable={!busy}
      isKeyboardDismissDisabled={busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <AriaModal className={panelClass}>
        {/* React Aria does not write aria-modal on the dialog; the modal overlay makes the rest of the page inert, so the attribute is set here. */}
        <AriaDialog ref={setDialogRef} aria-describedby={describedBy} className="modal__dialog">
          <DialogClose onClick={onClose} disabled={busy} />
          <Heading slot="title" className="modal__title">
            {title}
          </Heading>
          {children}
        </AriaDialog>
      </AriaModal>
    </ModalOverlay>
  );
}
