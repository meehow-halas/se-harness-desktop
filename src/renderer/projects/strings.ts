// UI text for the projects view, in one place (no i18n library in this project). Short, plain English.
export const STRINGS = {
  canvasLabel: 'Workspace canvas',
  newSessionSoon: 'Sessions arrive with the terminal feature',
  layoutNotSaved: 'Layout was not saved',
  directoryMissing: 'Directory not found. Edit to choose another folder.',
  frameLabel: (name: string, sessions: number): string => `${name}, ${sessions} sessions`,
  overlaps: (name: string): string => `Overlaps ${name}`,
  refusedMove: (name: string, other: string): string =>
    other ? `${name} cannot move there: overlaps ${other}.` : `${name} cannot move there.`,
  refusedResize: (name: string, other?: string): string =>
    other ? `${name} cannot resize there: overlaps ${other}.` : `${name} cannot resize there: it would overlap a neighbour.`,
  refusedSmaller: (name: string): string => `${name} cannot be smaller than its content.`,
  resized: (name: string, columns: number, height: number): string =>
    `${name} resized to ${columns} ${columns === 1 ? 'column' : 'columns'}, height ${height}`,
  noProjects: 'No projects yet',
  newProject: 'New project',
  noWorkspaces: 'No workspaces in this project',
  newWorkspace: 'New workspace',
  loadError: 'Projects could not be loaded.',
  sessionGone: 'That session is no longer available.',
  retry: 'Retry',
  loading: 'Loading projects…',
  noHarness: 'Add a harness profile in Settings > Harnesses before creating a project.',
  harnessSoon: 'Applies to new workspaces and sessions only. Existing ones keep their harness.',
} as const;
