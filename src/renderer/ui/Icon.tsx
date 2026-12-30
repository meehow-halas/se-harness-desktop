import {
  Activity,
  ArrowUpDown,
  Braces,
  Code,
  GitBranch,
  Eye,
  FileCode,
  Table,
  File as FileIcon,
  Link2,
  RefreshCw,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleOff,
  Clock,
  CloudDownload,
  ExternalLink,
  Ellipsis,
  Hourglass,
  Info,
  Layers,
  LoaderCircle,
  Maximize,
  Package,
  FolderOpen,
  Plus,
  Search,
  Settings,
  Square,
  SquareTerminal,
  Trash2,
  PanelRightClose,
  Pencil,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';

// The app's icon set (017, 026): lucide-react glyphs at 16 px with a 1.5 px absolute stroke in currentColor. Icons are
// decorative: the control or the text next to them carries the accessible name. Call sites use `Icon` only.
// Old name → lucide icon (026 D11): plus→Plus, close→X, more→Ellipsis, back→ArrowLeft, chevron-right→ChevronRight,
// chevron-down→ChevronDown, gear→Settings, bell→BellRing (a ringing bell for needs input), bell-outline→Bell (maybe needs input), hourglass→Hourglass,
// activity→Activity, check-circle→CircleCheck, alert-circle→CircleAlert, stop→Square, question→CircleHelp,
// warning→TriangleAlert, info→Info, clock→Clock, archive→Archive, restore→ArchiveRestore (added for the archive page's Restore), search→Search, spinner→LoaderCircle, fit→Maximize,
// terminal→SquareTerminal, off→CircleOff.
export const ICONS = {
  // Previewer view switches (032): Source, Formatted, Pretty, Raw, Table.
  'view-source': Code,
  'view-formatted': Eye,
  'view-pretty': Braces,
  'view-raw': FileCode,
  'view-table': Table,
  plus: Plus,
  close: X,
  more: Ellipsis,
  back: ArrowLeft,
  'chevron-right': ChevronRight,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  gear: Settings,
  bell: BellRing,
  'bell-outline': Bell,
  hourglass: Hourglass,
  activity: Activity,
  'check-circle': CircleCheck,
  'alert-circle': CircleAlert,
  stop: Square,
  question: CircleHelp,
  warning: TriangleAlert,
  'git-branch': GitBranch,
  info: Info,
  clock: Clock,
  archive: Archive,
  check: Check,
  folder: FolderOpen,
  restore: ArchiveRestore,
  trash: Trash2,
  edit: Pencil,
  search: Search,
  spinner: LoaderCircle,
  fit: Maximize,
  terminal: SquareTerminal,
  // Hiding the side pane (126).
  'pane-hide': PanelRightClose,
  off: CircleOff,
  file: FileIcon,
  link: Link2,
  // The tracker item of a task (122).
  'external-link': ExternalLink,
  'cloud-download': CloudDownload,
  refresh: RefreshCw,
  sort: ArrowUpDown,
  // Scope icons of the Artifacts tree (084): project, workspace.
  package: Package,
  layers: Layers,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      className={className ? `icon ${className}` : 'icon'}
      data-icon={name}
      size={16}
      strokeWidth={1.5}
      absoluteStrokeWidth
      color="currentColor"
      aria-hidden="true"
      focusable="false"
    />
  );
}
