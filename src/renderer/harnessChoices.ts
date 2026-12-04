import type { HarnessProfileDto } from '../shared/api';

// Harness profiles offered when the user picks one for a project or workspace. Cursor Agent (WiP) is hidden from the
// choice; a profile already selected (currentId) stays listed so existing references still show.
export function selectableHarnesses(profiles: HarnessProfileDto[], currentId: string): HarnessProfileDto[] {
  return profiles.filter((p) => p.builtIn !== 'cursor-agent' || p.id === currentId);
}

// The harness a new session starts with: the workspace's own when it is offered, else the first offered one. A workspace
// on Cursor Agent (WiP) therefore starts on another harness.
export function defaultNewSessionHarness(profiles: HarnessProfileDto[], workspaceProfileId: string): string {
  const offered = selectableHarnesses(profiles, '');
  if (offered.some((p) => p.id === workspaceProfileId)) return workspaceProfileId;
  return offered[0]?.id ?? workspaceProfileId;
}
