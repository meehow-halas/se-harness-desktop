import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { lastLines, parseAnsi, type AnsiSpan } from '../../shared/ansiRender';
import type { CostAggregateDto, OrchestrationViewDto, SessionDto, SessionStatusDto } from '../../shared/api';
import { CostValue, costDescId } from '../cost/CostValue';
import { isDisplayStatus, statusDisplay } from '../status/display';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { isMenuKey } from '../ui/menuKeys';
import { readableColour } from './previewContrast';
import { menuActionsFor, sessionMenuItems, type SessionTileAction } from './sessionMenu';
import { useTermRead, type ReadToken } from './useTermRead';
import { accessibleNameParts, childrenText, orchestratorBadgeText, pendingText, SEND_NOW_LABEL } from './orchestrationView';
import { StatusBadge, UnreadDot, badgeTooltip } from '../status/StatusBadge';
import '../styles/sessions.css';

// Tooltip suffix for an idle status that may be out of date (011 D4, same text as 009/010).
export const STALE_NOTE = 'May be out of date';

// The bottom lines of the screen that fit the 96 px preview at a legible size (006 D3).
const PREVIEW_LINES = 6;

// Footer text (006 D2): lifecycle only. The live status badge (011) is not part of this step.
export function lifecycleText(session: SessionDto): string {
  switch (session.status) {
    case 'running':
      return 'Running';
    case 'exited':
      return `exited (${session.exitCode ?? '?'})`;
    case 'killed':
      return 'killed';
    case 'lost':
      return 'lost';
  }
}

export { menuActionsFor, type SessionTileAction } from './sessionMenu';
export { nextMenuIndex } from '../ui/menuKeys';

// ANSI colour names map to the terminal tokens (tokens.css); hex values from the 256-colour cube pass through.
function colourOf(name: string | null): string | undefined {
  if (name === null) return undefined;
  return name.startsWith('#') ? name : `var(--term-${name})`;
}

// With `read` (the theme's tokens) the foreground keeps the minimum contrast against what it is drawn on (023).
export function styleOf(span: AnsiSpan, read?: ReadToken): CSSProperties {
  const fg = span.inverse ? span.bg : span.fg;
  const bg = span.inverse ? span.fg : span.bg;
  const hex = (name: string | null, fallback: string): string => {
    if (name?.startsWith('#')) return name;
    return read ? read(`--term-${name ?? fallback}`) : '';
  };
  const front = hex(fg, 'fg');
  const back = hex(bg, 'bg');
  const resolved = read !== undefined && front !== '' && back !== '';
  const readable = resolved ? readableColour(front, back, span.dim) : null;
  return {
    color: readable ?? colourOf(fg),
    backgroundColor: colourOf(bg),
    fontWeight: span.bold ? 700 : undefined,
    fontStyle: span.italic ? 'italic' : undefined,
    textDecoration: span.underline ? 'underline' : undefined,
    // A resolved dim span already carries its dimness in the colour.
    opacity: span.dim && readable === null ? 0.6 : undefined,
  };
}

// Banner under the bar of an ended session (006 D14). Null for a running or lost session.
export function endedBannerText(session: SessionDto): string | null {
  if (session.status === 'exited') return `This session ended with exit code ${session.exitCode ?? '?'}. The output is read-only.`;
  if (session.status === 'killed') return 'This session was ended. The output is read-only.';
  return null;
}

// Inside a button, so only phrasing content: lines are spans styled as blocks.
export function Preview({ text, lines: lineCount = PREVIEW_LINES }: { text: string; lines?: number }) {
  const read = useTermRead();
  let nodes: ReactNode[];
  try {
    const lines = lastLines(parseAnsi(text), lineCount);
    nodes = lines.map((line, i) => (
      <span key={i} className="session-tile__line">
        {line.map((span, j) => (
          <span key={j} style={styleOf(span, read)}>
            {span.text}
          </span>
        ))}
        {line.length === 0 ? ' ' : null}
      </span>
    ));
  } catch {
    return <span className="session-tile__preview-error">Preview unavailable</span>;
  }
  return (
    <span className="session-tile__preview" aria-hidden="true">
      {nodes}
    </span>
  );
}

export interface SessionTileProps {
  session: SessionDto;
  // Last thumbnail (live or stored); null when the session has none yet.
  preview: string | null;
  // The live status (011): a display status, or 'unknown' before the first update. Omitted: no badge.
  liveStatus?: string | null;
  // Unread marker (011): shown as a dot, and named in the accessible name.
  unread?: boolean;
  // The idle status may be out of date (011 D4): named in the Badge tooltip and the accessible name.
  stale?: boolean;
  // Cost of the session (015): its 56 px footer slot. undefined while loading.
  cost?: CostAggregateDto;
  costError?: boolean;
  // Orchestration facts (016): the orchestrator badge, the child count and the pending events.
  orchestration?: OrchestrationViewDto;
  onAction(session: SessionDto, action: SessionTileAction): void;
}

// One session on the canvas (006 D1, D4). The primary button opens the session and carries the accessible name. The
// "..." button (shown on hover and focus) is off the tab order (the canvas keeps one stop per frame); the menu opens by
// right-click, the ContextMenu key or Shift+F10 on the focused tile, and by that button. Focus moves into the menu on
// open and returns to the tile on Escape or after a choice. F2 on the focused tile renames.
export function SessionTile({
  session,
  preview,
  liveStatus,
  unread = false,
  stale = false,
  cost,
  costError = false,
  orchestration,
  onAction,
}: SessionTileProps) {
  const menu = useMenu();
  // The status tooltip (011): shown when the tile is focused, and named in the open button's description.
  const tip = badgeTooltip(liveStatus ?? null, stale ? STALE_NOTE : undefined);
  const tipId = `session-tile-tip-${session.id}`;
  const openButton = useRef<HTMLButtonElement>(null);
  const lifecycle = lifecycleText(session);
  // The accessible name says the live status when there is one (011 D5), else the lifecycle as before.
  const liveDisplay = liveStatus && isDisplayStatus(liveStatus) ? statusDisplay(liveStatus) : null;
  const accessibleStatus = liveDisplay ? liveDisplay.label : lifecycle;
  const items = menuActionsFor(session.status, orchestration?.pendingEvents ?? 0);
  const badge = orchestratorBadgeText(orchestration);
  const children = childrenText(orchestration?.liveChildren ?? 0);
  const pending = pendingText(orchestration?.pendingEvents ?? 0);
  const nameParts = [accessibleStatus, unread ? 'unread' : null, ...accessibleNameParts(orchestration)].filter((p): p is string => p !== null);

  function onTileKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'F2') {
      e.preventDefault();
      onAction(session, 'rename');
    } else if (isMenuKey(e)) {
      e.preventDefault();
      // The frame around the tile has its own menu on the same keys.
      e.stopPropagation();
      menu.openAtElement(e.currentTarget);
    }
  }

  return (
    <article
      className={menu.isOpen ? 'session-tile menu-open' : 'session-tile'}
      data-session-id={session.id}
      data-status={session.status}
      data-live-status={liveStatus ?? undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        menu.openAtPoint(e.clientX, e.clientY, openButton.current);
      }}
    >
      <header className="session-tile__header">
        <UnreadDot count={unread ? 1 : 0} />
        <span className="session-tile__name" title={session.name}>
          {session.name}
        </span>
        {badge !== null ? (
          <span className="badge session-tile__orchestrator" title={badge}>
            {badge}
          </span>
        ) : null}
        <StatusBadge status={liveStatus ?? null} narrow note={stale ? STALE_NOTE : undefined} />
        <button
          type="button"
          tabIndex={-1}
          className="icon-button compact session-tile__menu-button"
          aria-label={`Session actions: ${session.name}`}
          title="Session actions"
          aria-haspopup="menu"
          aria-expanded={menu.isOpen}
          onClick={(e) => menu.toggleFrom(e.currentTarget, openButton.current)}
        >
          <Icon name="more" />
        </button>
      </header>
      <button
        ref={openButton}
        type="button"
        className="session-tile__open"
        aria-label={[session.name, ...nameParts].join(', ')}
        aria-describedby={[costDescId('tile', session.id), tip !== null ? tipId : null].filter(Boolean).join(' ')}
        onClick={() => onAction(session, 'open')}
        onKeyDown={onTileKeyDown}
      >
        {preview === null ? (
          <span className="session-tile__placeholder" aria-hidden="true">
            <span>{session.name}</span>
            <span>{lifecycle}</span>
          </span>
        ) : (
          <Preview text={preview} />
        )}
      </button>
      {tip !== null ? (
        <span id={tipId} className="session-tile__tip">
          {tip}
        </span>
      ) : null}
      <footer className="session-tile__footer">
        <span className="session-tile__lifecycle">{lifecycle}</span>
        {children !== null ? <span className="session-tile__children">{`· ${children}`}</span> : null}
        {pending !== null ? (
          <span className="session-tile__pending">
            <Icon name="clock" />
            {pending}
            <button
              type="button"
              tabIndex={-1}
              className="compact session-tile__send"
              onClick={() => onAction(session, 'sendNow')}
            >
              {SEND_NOW_LABEL}
            </button>
          </span>
        ) : null}
        <CostValue className="session-tile__cost" blankWhenNone agg={cost} error={costError} descId={costDescId('tile', session.id)} />
      </footer>
      <Menu menu={menu} label="Session actions" items={sessionMenuItems(items, (action) => onAction(session, action))} />
    </article>
  );
}
