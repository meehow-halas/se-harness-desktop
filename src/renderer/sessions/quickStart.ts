import type { HarnessProfileDto, SessionStartDto, WorkspaceDto } from '../../shared/api';
import { defaultNewSessionHarness } from '../harnessChoices';

// "+" on a frame and "New session" on an empty frame (017): a session with the workspace's default harness, generated
// name and workspace directory, without a dialog. When it cannot start, the dialog opens and shows why.
export type QuickStart = { kind: 'start'; input: SessionStartDto } | { kind: 'dialog' };

export function quickStartFor(
  workspace: WorkspaceDto,
  profiles: HarnessProfileDto[],
  size: { cols: number; rows: number },
): QuickStart {
  const harnessProfileId = defaultNewSessionHarness(profiles, workspace.harnessProfileId);
  const profile = profiles.find((p) => p.id === harnessProfileId);
  if (!profile || profile.resolvedPath === null || workspace.directoryMissing) return { kind: 'dialog' };
  return { kind: 'start', input: { workspaceId: workspace.id, harnessProfileId, directory: null, name: null, ...size } };
}
