import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { shellScopeKey } from '../../shared/shellScope';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { chordFor, copyHintText, enterSequenceFor, isMacPlatform } from './chords';
import { matchShortcut, platformOf } from '../../shared/shortcuts';
import { decodeOsc52 } from './osc52';
import { harnessPathText } from '../files/harnessPaths';
import { followTheme, terminalLook, terminalTheme } from './terminalTheme';
import { Banner } from '../ui/Banner';
import { SkeletonRows } from '../ui/Skeleton';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { hasVisibleText } from './visibleText';
import type { ShellScopeDto } from '../../shared/api';

// What the terminal talks to: a session (006) or an in-app shell (029). The same view serves both.
export type TerminalEvent = { kind: 'data'; data: string } | { kind: 'exit'; exitCode: number };
export interface TerminalChannel {
  input(data: string): void;
  resize(cols: number, rows: number): void;
  open(cols: number, rows: number): Promise<unknown>;
  close(): void;
  onEvent(listener: (event: TerminalEvent) => void): () => void;
}

export function sessionChannel(sessionId: string): TerminalChannel {
  return {
    input: (data) => window.seh.sessions.input(sessionId, data),
    resize: (cols, rows) => window.seh.sessions.resize(sessionId, cols, rows),
    open: (cols, rows) => window.seh.sessions.open(sessionId, cols, rows),
    close: () => void window.seh.sessions.close(sessionId),
    onEvent: (listener) => window.seh.sessions.onEvent((event) => event.sessionId === sessionId && listener(event)),
  };
}

export function shellChannel(scope: ShellScopeDto): TerminalChannel {
  const key = shellScopeKey(scope);
  return {
    input: (data) => window.seh.openShells.input(key, data),
    resize: (cols, rows) => window.seh.openShells.resize(key, cols, rows),
    open: (cols, rows) => window.seh.openShells.open(scope, cols, rows),
    close: () => void window.seh.openShells.close(key),
    onEvent: (listener) => window.seh.openShells.onEvent((event) => event.key === key && listener(event)),
  };
}

// Typed input goes to the harness only while the session runs: not after its exit, not in a read-only (ended) view.
export function canSendInput(exited: boolean, readOnly: boolean): boolean {
  return !exited && !readOnly;
}

// The terminal takes focus once attached (006 D7), so typing works at once. Not in a read-only view, and not away from
// the history panel or a dialog, which hold focus on purpose.
export function focusOnAttach(readOnly: boolean, focused: Pick<Element, 'closest'> | null): boolean {
  return !readOnly && !focused?.closest('.history-panel, [role="dialog"]');
}

// The first-copy hint is dismissed once, for good (006 D16). Stored in the 001 ui_state table.
export const COPY_HINT_KEY = 'terminal.copyHintDismissed';
// The one-time escape chord hint (006 D10), shown on the first open until dismissed.
export const ESC_HINT_KEY = 'terminal.escHintDismissed';
const TOAST_MS = 2000;

// Message without the IPC wrapper Electron adds to a rejected invoke.
function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

// The size change after a drag or a resize is applied once it has settled for this long (ms).
const RESIZE_SETTLE_MS = 150;

export interface TerminalHandle {
  focus(): void;
  // Inserts text as pasted input (bracketed paste when the harness asked for it); never sends Enter (031).
  paste(text: string): void;
}

interface TerminalViewProps {
  sessionId: string;
  name: string;
  // Changing this reattaches the view (xterm's screen reader mode is set when the terminal is created).
  screenReaderMode: boolean;
  // An ended session (006 D14): the dead pane stays readable; typing changes nothing. Changing it does not reattach.
  readOnly: boolean;
  // Escape chord and close chord (006 D9, D10): the app moves focus or closes the view.
  onBack(): void;
  onFocusBar(): void;
  // Cmd/Ctrl+Shift+F (006 D9, D17): opens the history search panel.
  onSearch(): void;
  // A new or starting session (025): "Starting <harness name>…" shows until its first visible output.
  starting?: boolean;
  harnessName?: string;
  // The channel to talk to; default: the session with `sessionId`. `sessionId` is then only the view's key.
  channel?: TerminalChannel;
  // The process ended (shell 029, D8): the view turns read-only and tells its owner the exit code.
  onExited?: (exitCode: number) => void;
  // The harness view (041 D6): a paste takes the files on the clipboard first, as their paths, before text. Read once when
  // the terminal is created; changing it later has no effect until the view remounts.
  pastesFiles?: boolean;
  // Restart harness (087) replaces the process: the old one's exit is not shown as the end of the session.
  hideExit?: boolean;
  // The view remounted after a restart: focus stays where the restart left it (the menu opener).
  keepFocus?: boolean;
  // The view has attached and its focus decision is made: `keepFocus` has served its one mount.
  onAttached?: () => void;
  // The user sent input: keys, a paste or inserted text, never what the terminal replies by itself (135).
  onUserInput?: () => void;
}

// The open view (006 D6, D8): one attached xterm over the viewport. Size comes from the fit addon; the tmux window
// follows it through the main process. WebGL is used when available; on context loss it is disposed and xterm falls
// back to the DOM renderer without blocking output or input. Copy comes from tmux (OSC 52) or the xterm selection
// (Cmd/Ctrl+C); paste is bracketed (term.paste).
export const TerminalView = forwardRef<TerminalHandle, TerminalViewProps>(function TerminalView(
  { sessionId, name, screenReaderMode, readOnly, onBack, onFocusBar, onSearch, starting = false, harnessName, channel, onExited, pastesFiles = false, hideExit = false, keepFocus = false, onAttached, onUserInput },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const onUserInputRef = useRef(onUserInput);
  onUserInputRef.current = onUserInput;
  // The process of the shown terminal ended: nothing is sent to it any more.
  const exitedRef = useRef(false);
  useImperativeHandle(
    ref,
    () => ({
      focus: () => termRef.current?.focus(),
      paste: (text: string) => {
        if (termRef.current === null) return;
        if (canSendInput(exitedRef.current, readOnlyRef.current)) onUserInputRef.current?.();
        termRef.current.paste(text);
      },
    }),
    [],
  );
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;
  const onFocusBarRef = useRef(onFocusBar);
  onFocusBarRef.current = onFocusBar;
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  // Read by the effect without being a dependency: a rename must not tear down the attached client.
  const nameRef = useRef(name);
  nameRef.current = name;
  const keepFocusRef = useRef(keepFocus);
  keepFocusRef.current = keepFocus;
  const onAttachedRef = useRef(onAttached);
  onAttachedRef.current = onAttached;
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  // The first visible character of output has arrived. Once true it stays true for this session (025).
  const [printed, setPrinted] = useState(false);
  // A new object per message, so a repeated message restarts the timer.
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [linkHint, setLinkHint] = useState<string | null>(null);
  const hintDismissed = useRef(true);

  // Load the once-only hint state; it is shown on the first copy from the pane, if it was never dismissed.
  useEffect(() => {
    let active = true;
    window.seh.uiState.get(COPY_HINT_KEY, false).then(
      (value) => {
        if (active) hintDismissed.current = value === true;
      },
      () => {
        // Unreadable: the hint stays hidden for this run, which is the safe side.
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // The toast (role status, 2 s, no focus change).
  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Set false by the cleanup: any callback still in flight (a paste, a copy) then does nothing.
    let active = true;
    setError(null);
    setConnecting(true);
    setExitCode(null);

    // On macOS, Option+drag selects in the terminal (not tmux); see selectionModifierText.
    const root = document.documentElement;
    // Tokens are read where the terminal sits, so a container may set its own (the side pane's --term-bg).
    const readToken = (token: string): string => getComputedStyle(container).getPropertyValue(token);
    const term = new Terminal({
      ...terminalLook(readToken),
      screenReaderMode,
      cursorBlink: true,
      allowProposedApi: false,
      disableStdin: readOnlyRef.current,
      macOptionClickForcesSelection: isMacPlatform(),
    });
    termRef.current = term;
    // A theme change recolours the open terminal in place: no reattach, so scroll position and focus stay.
    const offTheme = followTheme(root, () => {
      term.options.theme = terminalTheme(readToken);
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container);
    try {
      const webgl = new WebglAddon();
      webgl.onContextLoss(() => webgl.dispose());
      term.loadAddon(webgl);
    } catch {
      // No WebGL: the DOM renderer is used.
    }
    // Links: the underline comes from the addon on hover; Cmd/Ctrl+click opens an http(s) link in the system browser.
    // A plain click does nothing (006 D9, Q15).
    const modifierName = isMacPlatform() ? 'Cmd' : 'Ctrl';
    const links = new WebLinksAddon(
      (event, uri) => {
        const withModifier = isMacPlatform() ? event.metaKey : event.ctrlKey;
        if (!withModifier) return;
        window.seh.shell.openExternal(uri).catch((err: unknown) => {
          if (active) setToast({ text: `Link could not be opened. ${reasonOf(err)}` });
        });
      },
      {
        hover: () => setLinkHint(`${modifierName}+click to open`),
        leave: () => setLinkHint(null),
      },
    );
    term.loadAddon(links);
    fit.fit();

    const api = channel ?? sessionChannel(sessionId);
    const clipboard = window.seh.clipboard;

    function copyText(text: string) {
      clipboard.writeText(text).then(
        () => {
          if (active) setToast({ text: 'Copied' });
        },
        (err: unknown) => {
          if (active) setToast({ text: `Copy failed. ${reasonOf(err)}` });
        },
      );
    }

    function userInput() {
      if (canSendInput(exited, readOnlyRef.current)) onUserInputRef.current?.();
    }

    function userPaste(text: string) {
      userInput();
      term.paste(text);
    }

    // The text route, as before 041. Called only from pasteFromClipboard, which holds the read-only guard.
    // No text (an image, or an empty clipboard): Ctrl+V goes to the harness, which reads its own clipboard image (041 D6).
    function pasteClipboardText() {
      clipboard.readText().then(
        (text) => {
          if (!active) return;
          if (text !== '') userPaste(text);
          else if (canSendInput(exited, readOnlyRef.current)) {
            userInput();
            api.input('\x16');
          }
        },
        (err: unknown) => {
          if (active) setToast({ text: `Paste failed. ${reasonOf(err)}` });
        },
      );
    }

    // 041 D6: with files on the clipboard the paste is their paths, in the drop's format (no Enter); text-only pastes as before.
    function pasteFromClipboard() {
      if (readOnlyRef.current) return;
      if (!pastesFiles) {
        pasteClipboardText();
        return;
      }
      // A failed file-list read falls back to text: a text-only clipboard must still paste (041 D6, D7).
      clipboard.readFilePaths().then(
        async (paths) => {
          if (!active) return;
          if (paths.length === 0) {
            pasteClipboardText();
            return;
          }
          const text = await harnessPathText(sessionId, paths);
          // The view may have closed or moved to another session meanwhile (105).
          if (active) userPaste(text);
        },
        () => {
          if (active) pasteClipboardText();
        },
      );
    }

    // App chords are taken before the harness sees them (006 D9). Returning false keeps xterm from handling the key.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const enter = enterSequenceFor(e, isMacPlatform());
      if (enter !== null) {
        e.preventDefault();
        userInput();
        if (canSendInput(exited, readOnlyRef.current)) api.input(enter);
        return false;
      }
      const chord = chordFor(e, isMacPlatform());
      // Other app shortcuts (018) are taken too: xterm must not send them to the harness; the window handler runs them.
      if (chord === null) return matchShortcut(e, platformOf(isMacPlatform())) === null;
      e.preventDefault();
      if (chord === 'copy') {
        const selection = term.getSelection();
        if (selection !== '') copyText(selection);
      } else if (chord === 'paste') {
        pasteFromClipboard();
      } else if (chord === 'back') {
        onBackRef.current();
      } else if (chord === 'focusBar') {
        onFocusBarRef.current();
      } else if (chord === 'search') {
        onSearchRef.current();
      }
      return false;
    });

    // tmux sends OSC 52 when a drag in the pane ends (set-clipboard external, 005). The text goes to the system clipboard.
    const osc52 = term.parser.registerOscHandler(52, (data) => {
      const text = decodeOsc52(data);
      if (text !== null && text !== '') {
        copyText(text);
        if (!hintDismissed.current) setHintShown(true);
      }
      return true;
    });

    let exited = false;
    exitedRef.current = false;
    const offData = term.onData((data) => {
      if (canSendInput(exited, readOnlyRef.current)) api.input(data);
    });
    // onData also carries focus reports and replies to queries: only these are the user's (135).
    const offKey = term.onKey(userInput);
    const userEvents = ['paste', 'input', 'compositionend'] as const;
    userEvents.forEach((type) => container.addEventListener(type, userInput, true));
    const offEvent = api.onEvent((event) => {
      if (event.kind === 'data') {
        term.write(event.data);
        if (hasVisibleText(event.data)) setPrinted(true);
        return;
      }
      exited = true;
      exitedRef.current = true;
      setExitCode(event.exitCode);
      onExitedRef.current?.(event.exitCode);
    });

    // A drag of the splitter changes the size on every pointer move. Fit and the PTY resize wait until the size settles:
    // each resize redraws the harness, so one per move made the terminal flicker.
    let resizeTimer: number | undefined;
    const resizeObserver = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        fit.fit();
        api.resize(term.cols, term.rows);
      }, RESIZE_SETTLE_MS);
    });
    resizeObserver.observe(container);

    api
      .open(term.cols, term.rows)
      .then(() => {
        if (!active) return;
        setConnecting(false);
        if (!keepFocusRef.current && focusOnAttach(readOnlyRef.current, document.activeElement)) term.focus();
        onAttachedRef.current?.();
      })
      .catch((err: unknown) => {
        if (!active) return;
        setConnecting(false);
        setError(`Could not attach to ${nameRef.current}. ${reasonOf(err)}`);
      });

    return () => {
      active = false;
      termRef.current = null;
      resizeObserver.disconnect();
      window.clearTimeout(resizeTimer);
      offTheme();
      osc52.dispose();
      offData.dispose();
      offKey.dispose();
      userEvents.forEach((type) => container.removeEventListener(type, userInput, true));
      offEvent();
      api.close();
      term.dispose();
    };
  }, [sessionId, channel, screenReaderMode, attempt]);

  // Read-only follows the session status without reattaching.
  useEffect(() => {
    if (termRef.current) termRef.current.options.disableStdin = readOnly;
  }, [readOnly]);

  const [escHintShown, setEscHintShown] = useState(false);
  useEffect(() => {
    let active = true;
    window.seh.uiState.get(ESC_HINT_KEY, false).then(
      (value) => {
        if (active && value !== true) setEscHintShown(true);
      },
      () => {
        // Unreadable: the hint stays hidden for this run, which is the safe side.
      },
    );
    return () => {
      active = false;
    };
  }, []);

  function dismissEscHint() {
    setEscHintShown(false);
    window.seh.uiState.set(ESC_HINT_KEY, true).catch((err: unknown) => {
      setToast({ text: `Could not save the setting. ${reasonOf(err)}` });
    });
  }

  function dismissHint() {
    hintDismissed.current = true;
    setHintShown(false);
    window.seh.uiState.set(COPY_HINT_KEY, true).catch((err: unknown) => {
      setToast({ text: `Could not save the setting. ${reasonOf(err)}` });
    });
  }

  // The starting text (025) stays until the first visible character, the process end or an attach error.
  const showStarting = starting && !printed && exitCode === null && error === null;
  return (
    <section aria-label={`Terminal: ${name}`} aria-busy={connecting} className="terminal-view">
      {exitCode !== null && !hideExit ? (
        <p className="terminal-view__exited">{`Exited with code ${exitCode}. The output is read-only.`}</p>
      ) : null}
      <div className="terminal-view__screen">
        <div ref={containerRef} className="terminal-view__xterm" />
        {showStarting ? (
          <div role="status" className="terminal-view__starting">
            <Icon name="spinner" className="spinner" />
            <p>{`Starting ${harnessName ?? 'the agent'}…`}</p>
          </div>
        ) : connecting && error === null ? (
          <div className="terminal-view__connecting">
            <SkeletonRows count={3} label="Terminal" status={null} />
            <p>{`Connecting to ${name}…`}</p>
          </div>
        ) : null}
        {error !== null ? (
          <div role="alert" className="terminal-view__error">
            <p>{error}</p>
            <div className="terminal-view__error-actions">
              <Button type="button" onPress={() => onBack()}>
                Back to canvas
              </Button>
              <Button type="button" className="primary" onPress={() => setAttempt((n) => n + 1)}>
                Retry
              </Button>
            </div>
          </div>
        ) : null}
        {/* Hints and "Copied" lie over the bottom of the terminal, so they never resize it. */}
        <div className="terminal-view__overlays">
          {linkHint !== null ? <p className="terminal-view__link-hint">{linkHint}</p> : null}
          {toast !== null ? (
            <p role="status" className="terminal-view__toast">
              {toast.text}
            </p>
          ) : null}
          {escHintShown ? (
            <Banner className="terminal-view__hint">
              <p>{`Press ${isMacPlatform() ? 'Cmd' : 'Ctrl'}+Shift+B to reach the toolbar`}</p>
              <Button type="button" onPress={dismissEscHint}>
                Got it
              </Button>
            </Banner>
          ) : null}
          {hintShown ? (
            <Banner className="terminal-view__hint">
              <p>{copyHintText(isMacPlatform())}</p>
              <Button type="button" onPress={dismissHint}>
                Got it
              </Button>
            </Banner>
          ) : null}
        </div>
      </div>
    </section>
  );
});
