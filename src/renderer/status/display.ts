// One label and icon map for every status (011 D8). Badge, tile header, open-view bar, frame header and tree use it.
// Text and icon always go together: a status is never shown by colour alone.

export type DisplayStatus =
  | 'starting'
  | 'working'
  | 'needs_input'
  | 'maybe_needs_input'
  | 'idle'
  | 'error'
  | 'exited'
  | 'unknown'
  | 'off';

export interface StatusDisplay {
  label: string;
  // Short form for narrow slots (011 D8): "Input" and "Input?" only.
  short: string;
  // Name of the static icon; the icon is decorative (the label carries the meaning).
  icon: 'hourglass' | 'activity' | 'bell' | 'bell-outline' | 'check-circle' | 'alert-circle' | 'stop' | 'question' | 'off';
  tooltip: string;
}

const MAP: Record<DisplayStatus, StatusDisplay> = {
  starting: { label: 'Starting', short: 'Starting', icon: 'hourglass', tooltip: 'The session is starting.' },
  working: { label: 'Working', short: 'Working', icon: 'activity', tooltip: 'The agent is working.' },
  needs_input: {
    label: 'Needs input',
    short: 'Input',
    icon: 'bell',
    tooltip: 'The agent is waiting for your approval.',
  },
  maybe_needs_input: {
    label: 'Maybe needs input',
    short: 'Input?',
    icon: 'bell-outline',
    tooltip: 'The agent may be waiting for you. The app could not read the prompt.',
  },
  idle: { label: 'Idle', short: 'Idle', icon: 'check-circle', tooltip: 'The agent is idle.' },
  error: { label: 'Error', short: 'Error', icon: 'alert-circle', tooltip: 'The agent reported an error.' },
  exited: { label: 'Exited', short: 'Exited', icon: 'stop', tooltip: 'The session has ended.' },
  unknown: {
    label: 'Unknown',
    short: 'Unknown',
    icon: 'question',
    tooltip: 'Waiting for the first status update',
  },
  off: {
    label: 'Status off',
    short: 'Off',
    icon: 'off',
    tooltip: 'Cursor status tracking is not set up for this folder.',
  },
};

export function statusDisplay(status: DisplayStatus): StatusDisplay {
  return MAP[status];
}

// True for the statuses the map knows (an aggregate top may also be null: no children).
export function isDisplayStatus(value: string | null): value is DisplayStatus {
  return value !== null && Object.prototype.hasOwnProperty.call(MAP, value);
}
