import { useEffect, useId, useState } from 'react';
import { Modal } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { isMacPlatform } from '../terminal/chords';

// The one-time dialog on the first window close (007). The main process holds that close back and asks here.
export function CloseHintDialog({ isMac = isMacPlatform() }: { isMac?: boolean }) {
  const [open, setOpen] = useState(false);
  const textId = useId();

  useEffect(() => window.seh.app.onCloseHint(() => setOpen(true)), []);

  if (!open) return null;
  return (
    <Modal title="Sessions keep running" onClose={() => setOpen(false)} describedBy={textId}>
      <p id={textId}>
        {isMac
          ? 'Closing the window does not stop your sessions. The app stays in the dock. To stop the app, use Quit in the app menu.'
          : 'Closing the window does not stop your sessions. The app stays in the tray. To stop the app, use Quit in the tray menu.'}
      </p>
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" onPress={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="button" className="primary" autoFocus onPress={() => void window.seh.app.closeWindow()}>
          Close window
        </Button>
      </div>
    </Modal>
  );
}
