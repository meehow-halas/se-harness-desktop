import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Text } from 'react-aria-components';
import { UI_STRINGS } from './strings';
// React Aria 1.23.0 exports the toast components under UNSTABLE_ names (no stable export yet).
import { UNSTABLE_Toast as AriaToast, UNSTABLE_ToastQueue as ToastQueue, UNSTABLE_ToastRegion as AriaToastRegion, type QueuedToast, type ToastOptions } from 'react-aria-components/Toast';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

// The one toast region of the app (020 D6, 026 D10, requirement 13): React Aria ToastRegion + Toast over a ToastQueue,
// fixed in the top-right corner over the content. Hover and keyboard focus pause the timeout (React Aria), the text is
// announced through its live region. A toast is one of: information (timeout), a sticky message, or one with an
// action (Retry, or a named action).
export interface ToastAction {
  label: string;
  run(): void;
  icon?: IconName;
}

export interface ToastContent {
  text: string;
  // Retry runs the action and closes the toast.
  retry?: (() => void) | null;
  action?: ToastAction;
  // Sticky: no timeout; the user closes it with Dismiss.
  sticky?: boolean;
  // With `sticky`: a later toast does not take its place either.
  pinned?: boolean;
  // Label of the Retry button (the default is the app's retry text).
  retryLabel?: string;
  // Extra button (for example the lifecycle notice's Dismiss).
  dismiss?: { label: string; run(): void };
}

export const TOAST_MS = 4000;

export type ToastApi = {
  // Shows a toast in place of the current ones (the app's own toast flow, as before 026).
  show(content: ToastContent, options?: { timeoutMs?: number }): void;
  // Adds a toast beside the others (lifecycle notices); returns its key for close.
  add(content: ToastContent, options?: { timeoutMs?: number }): string;
  close(key: string): void;
  clear(): void;
};

const ToastContext = createContext<ToastApi | null>(null);

// The region is rendered once by the provider. `timeoutMs` defaults to the app's toast time; sticky toasts have none.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue] = useState(() => new ToastQueue<ToastContent>({ maxVisibleToasts: 3 }));
  const api = useMemo<ToastApi>(() => {
    const timeoutFor = (content: ToastContent, options?: { timeoutMs?: number }) => (content.sticky || content.retry ? undefined : (options?.timeoutMs ?? TOAST_MS));
    // Every shown toast that a later `show` may replace.
    const replaceable = new Set<string>();
    const push = (content: ToastContent, options?: { timeoutMs?: number }): string => {
      const key: string = queue.add(content, { timeout: timeoutFor(content, options), onClose: () => replaceable.delete(key) } satisfies ToastOptions);
      if (content.pinned !== true) replaceable.add(key);
      return key;
    };
    return {
      show(content, options) {
        for (const key of [...replaceable]) queue.close(key);
        push(content, options);
      },
      add(content, options) {
        return push(content, options);
      },
      close(key) {
        queue.close(key);
      },
      clear() {
        queue.clear();
      },
    };
  }, [queue]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <AriaToastRegion queue={queue} className="toast-region">
        {({ toast }: { toast: QueuedToast<ToastContent> }) => <ToastView toast={toast} queue={queue} />}
      </AriaToastRegion>
    </ToastContext.Provider>
  );
}

export function useToasts(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToasts outside ToastProvider');
  return api;
}

function ToastView({ toast, queue }: { toast: QueuedToast<ToastContent>; queue: ToastQueue<ToastContent> }) {
  const { content } = toast;
  const close = () => queue.close(toast.key);
  return (
    <AriaToast toast={toast} className="toast">
      <Text slot="title" className="toast__text">
        {content.text}
      </Text>
      {content.action ? (
        <Button
          onPress={() => {
            close();
            content.action?.run();
          }}
        >
          {content.action.icon ? <Icon name={content.action.icon} /> : null}
          {content.action.label}
        </Button>
      ) : null}
      {content.sticky ? (
        <Button className="ghost" onPress={close}>
          {UI_STRINGS.dismiss}
        </Button>
      ) : null}
      {content.dismiss ? (
        <Button
          onPress={() => {
            close();
            content.dismiss?.run();
          }}
        >
          {content.dismiss.label}
        </Button>
      ) : null}
      {content.retry ? (
        <Button
          onPress={() => {
            close();
            content.retry?.();
          }}
        >
          {content.retryLabel ?? UI_STRINGS.retry}
        </Button>
      ) : null}
    </AriaToast>
  );
}
