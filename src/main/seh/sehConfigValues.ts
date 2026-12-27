import type { SehTaskTrackerDto, SehTrackerName } from '../../shared/sehTasks';
import { isObject } from './sehDirectory';

// The values the app takes from a composed seh config (099, 110).

export const STEPS = ['todo', 'in progress', 'implemented', 'in review', 'done'] as const;
// The same steps in `agents.tracker.statuses`.
const TRACKER_STEPS = ['todo', 'inProgress', 'codeReview', 'inReview', 'done'] as const;

// Each needs the ones before it.
export const GIT_OPS = ['worktree', 'commit', 'push', 'pr'] as const;
export type GitOp = (typeof GIT_OPS)[number];

export const str = (v: unknown): string => (typeof v === 'string' ? v : '');

// Objects merge deeply; anything else, arrays included, replaces (the rule of `.seh/scripts/config`).
export function merge(base: unknown, over: unknown): unknown {
  if (!isObject(base) || !isObject(over)) return over;
  const out: Record<string, unknown> = { ...base };
  for (const [name, value] of Object.entries(over)) out[name] = name in base ? merge(base[name], value) : value;
  return out;
}

export interface SehTrackerConfig {
  name: SehTrackerName;
  script: 'jira' | 'ado';
  writes: SehTaskTrackerDto['writes'];
  key: RegExp;
  url(key: string): string | null;
  // The tracker's status names in step order; '' for an unmapped step.
  statuses: string[];
  blocker: string;
  // What consent is tied to: kind, address and user.
  address: string[];
}

export interface SehConfig {
  groups: string[];
  prefix: string;
  // `agents.baseBranch`; '' when unset (git disabled for seh).
  baseBranch: string;
  designer: boolean;
  tracker: SehTrackerConfig | null;
  // `agents.git` (112): seh's operations.
  git: Record<GitOp, boolean>;
}

export const writesAny = (writes: SehTaskTrackerDto['writes']): boolean => writes.spec || writes.prompt || writes.log || writes.status;

function trackerOf(value: unknown): SehConfig['tracker'] {
  if (!isObject(value)) return null;
  const write = isObject(value.write) ? value.write : {};
  const mapped = isObject(value.statuses) ? value.statuses : {};
  const writes = { spec: write.spec === true, prompt: write.prompt === true, log: write.log === true, status: write.status === true };
  const shared = { writes, statuses: TRACKER_STEPS.map((step) => str(mapped[step])), blocker: str(mapped.blocker) };
  const slashless = (v: unknown): string => str(v).replace(/\/+$/, '');
  if (value.kind === 'ado') {
    const org = slashless(value.organizationUrl);
    const project = str(value.project);
    return {
      ...shared,
      name: 'Azure DevOps',
      script: 'ado',
      address: ['ado', org, project, str(value.user)],
      key: /^\d+$/,
      url: (key) => (/^https?:\/\//.test(org) && project !== '' ? `${org}/${encodeURIComponent(project)}/_workitems/edit/${encodeURIComponent(key)}` : null),
    };
  }
  const base = slashless(value.url);
  return {
    ...shared,
    name: 'Jira',
    script: 'jira',
    address: ['jira', base, str(value.user)],
    key: /^[A-Z][A-Z0-9_]*-\d+$/,
    url: (key) => (/^https?:\/\//.test(base) ? `${base}/browse/${encodeURIComponent(key)}` : null),
  };
}

// Without `agents.git` every operation is on, and a partial block keeps the others on.
function gitOf(value: unknown): Record<GitOp, boolean> {
  const set = isObject(value) ? value : {};
  return Object.fromEntries(GIT_OPS.map((op) => [op, !(op in set) || set[op] === true])) as Record<GitOp, boolean>;
}

export function configValues(merged: unknown): SehConfig {
  const agents = isObject(merged) && isObject(merged.agents) ? merged.agents : {};
  const statuses = isObject(agents.statuses) ? agents.statuses : {};
  const seh = isObject(merged) && isObject(merged.seh) ? merged.seh : {};
  return {
    groups: STEPS.map((step) => str(statuses[step])),
    prefix: str(seh.generatedPrefix),
    baseBranch: str(agents.baseBranch),
    designer: isObject(agents.designer) && agents.designer.enabled === true,
    tracker: trackerOf(agents.tracker),
    git: gitOf(agents.git),
  };
}
