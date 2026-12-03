import path from 'node:path';
import type { IpcMain } from 'electron';
import { IPC, type CursorHooksOfferDto } from '../../shared/api';
import type { KeyValueStore } from '../db/keyValueStore';
import { applyCursorHooks, applyCursorRemoval, offerCursorHooks, offerCursorRemoval } from './cursorHooksFile';

// Settings key: directories where the user declined Cursor status tracking (010 D5, asked once per directory).
export const DECLINED_KEY = 'cursorHooks.declined';

function declinedList(store: KeyValueStore): string[] {
  const value = store.get(DECLINED_KEY, []);
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

// True when the user declined Cursor status tracking for this folder (010 D5): its sessions show Status off.
// Both sides go through path.resolve, so a trailing slash or a relative form still matches.
export function cursorDeclined(store: KeyValueStore, directory: string): boolean {
  const wanted = path.resolve(directory);
  return declinedList(store).some((d) => path.resolve(d) === wanted);
}

// 010 D5 "Set up…": drops the folder from the declined list (same path.resolve match as cursorDeclined).
export function removeDeclined(store: KeyValueStore, directory: string): void {
  const wanted = path.resolve(directory);
  store.set(DECLINED_KEY, declinedList(store).filter((d) => path.resolve(d) !== wanted));
}

function asDirectory(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error('A project folder is required.');
  return value;
}

export function registerCursorHooksIpc(ipc: IpcMain, settings: KeyValueStore): void {
  ipc.handle(IPC.cursorHooksOffer, (_e, directory: unknown): CursorHooksOfferDto => {
    const dir = asDirectory(directory);
    if (cursorDeclined(settings, dir)) return { kind: 'declined' };
    const offer = offerCursorHooks(dir);
    if (offer.kind === 'unchanged') return { kind: 'unchanged' };
    if (offer.kind === 'error') return { kind: 'error', path: offer.path, reason: offer.reason, line: offer.line };
    return {
      kind: 'plan',
      path: offer.path,
      created: offer.plan.kind === 'create',
      lines: offer.plan.diff,
      truncated: offer.plan.truncated,
      totalLines: offer.plan.totalLines,
      changedEvents: offer.plan.changedEvents,
    };
  });
  ipc.handle(IPC.cursorHooksApply, (_e, directory: unknown) => applyCursorHooks(asDirectory(directory)));
  ipc.handle(IPC.cursorHooksOfferRemoval, (_e, directory: unknown) => {
    const offer = offerCursorRemoval(asDirectory(directory));
    if (offer.kind !== 'plan') return offer;
    const { plan, path } = offer;
    return {
      kind: 'plan',
      path,
      diff: plan.diff,
      truncated: plan.truncated,
      totalLines: plan.totalLines,
    };
  });
  ipc.handle(IPC.cursorHooksApplyRemoval, (_e, directory: unknown) => applyCursorRemoval(asDirectory(directory)));
  ipc.handle(IPC.cursorHooksDecline, (_e, directory: unknown) => {
    const dir = asDirectory(directory);
    if (!cursorDeclined(settings, dir)) settings.set(DECLINED_KEY, [...declinedList(settings), dir]);
    return null;
  });
  ipc.handle(IPC.cursorHooksDeclined, (_e, directory: unknown): boolean => cursorDeclined(settings, asDirectory(directory)));
  ipc.handle(IPC.cursorHooksUndecline, (_e, directory: unknown) => {
    removeDeclined(settings, asDirectory(directory));
    return null;
  });
}
