import { randomUUID } from 'node:crypto';
import { IPC, type HarnessBuiltIn, type HarnessProfileDto, type HarnessProfileInput } from '../../shared/api';
import type { IpcHandleTarget } from '../ipc';
import type { HarnessProfile, ProfileInput } from './profiles';
import type { HarnessService, ProfileWithStatus } from './service';

export function toDto({ profile, status }: ProfileWithStatus): HarnessProfileDto {
  return {
    id: profile.id,
    name: profile.name,
    builtIn: profile.builtIn,
    command: profile.command,
    args: profile.args,
    env: profile.env,
    icon: profile.icon,
    defaultModel: profile.defaultModel,
    modelTemplate: profile.modelTemplate,
    promptTemplate: profile.promptTemplate,
    usageAdapter: profile.usageAdapter,
    provider: profile.provider,
    resolvedPath: profile.resolvedPath,
    detectedVersion: profile.detectedVersion,
    isDefault: profile.isDefault,
    status,
  };
}

function toProfileInput(input: HarnessProfileInput, existing: HarnessProfile | null): ProfileInput {
  return {
    id: input.id ?? randomUUID(),
    name: input.name,
    builtIn: (input.builtIn as HarnessBuiltIn | null) ?? existing?.builtIn ?? null,
    command: input.command,
    args: input.args,
    env: input.env,
    icon: input.icon,
    defaultModel: input.defaultModel,
    modelTemplate: input.modelTemplate,
    promptTemplate: input.promptTemplate,
    statusAdapter: 'hooks',
    usageAdapter: input.usageAdapter,
    provider: input.provider,
  };
}

export function registerHarnessIpc(ipc: IpcHandleTarget, harness: HarnessService): void {
  ipc.handle(IPC.harnessList, () => harness.list().map(toDto));
  ipc.handle(IPC.harnessSave, async (_e, input) => {
    const data = input as HarnessProfileInput;
    const existing = data.id ? harness.get(data.id) : null;
    return toDto(await harness.resolveAndStore(toProfileInput(data, existing)));
  });
  ipc.handle(IPC.harnessRemove, (_e, id, replacementId) => {
    harness.remove(String(id), typeof replacementId === 'string' ? replacementId : undefined);
  });
  ipc.handle(IPC.harnessRestore, async () => (await harness.restoreBuiltIns()).map(toDto));
  ipc.handle(IPC.harnessSetDefault, (_e, id) => {
    harness.setDefault(String(id));
  });
  ipc.handle(IPC.harnessTmux, () => harness.tmuxGuard());
}
