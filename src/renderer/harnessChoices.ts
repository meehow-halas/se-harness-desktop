import type { HarnessProfileDto } from '../shared/api';

// Harness profiles offered when the user picks one for a project, workspace or new session. Cursor Agent (WiP) is hidden
// from the choice; a profile already selected (currentId) stays listed so existing references still show.
export function selectableHarnesses(profiles: HarnessProfileDto[], currentId: string): HarnessProfileDto[] {
  return profiles.filter((p) => p.builtIn !== 'cursor-agent' || p.id === currentId);
}
