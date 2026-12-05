import { useEffect, useId, useState } from 'react';
import { Modal } from '../projects/dialogs';

// The one-time dialog on the first window close (007). The main process holds that close back and asks here.
export function CloseHintDialog() {
  const [open, setOpen] = useState(false);
  const textId = useId();

  useEffect(() => window.seh.app.onCloseHint(() => setOpen(true)), []);

  if (!open) return null;
  return (
    <Modal title="Sessions keep running" onClose={() => setOpen(false)} describedBy={textId}>
      <p id={textId}>Closing the window does not stop your sessions. The app stays in the dock. To stop the app, use Quit in the app menu.</p>
      <div className="dialog-actions">
        <button className="dialog-cancel" type="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button type="button" className="primary" data-initial-focus onClick={() => void window.seh.app.closeWindow()}>
          Close window
        </button>
      </div>
    </Modal>
  );
}
