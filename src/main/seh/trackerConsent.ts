import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { KeyValueStore } from '../db/keyValueStore';

// Consent to run a project's tracker scripts, and the keys opened by key (101), per seh directory, in the settings store.

export type ConsentState = 'allowed' | 'needed' | 'changed';

const hash = (text: string): string => createHash('sha256').update(text).digest('hex');

// Every file of `.seh/scripts` by name and content, and the tracker address. null: the scripts cannot be read.
export async function scriptsSignature(root: string, address: readonly string[]): Promise<string> {
  const base = path.join(root, '.seh', 'scripts');
  const parts: string[] = [...address];
  const walk = async (dir: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(file);
      else parts.push(path.relative(base, file), await readFile(file).then((b) => createHash('sha256').update(b).digest('hex'), () => 'unreadable'));
    }
  };
  await walk(base);
  return hash(JSON.stringify(parts));
}

export class TrackerSettings {
  constructor(private readonly store: Pick<KeyValueStore, 'get' | 'set' | 'delete'>) {}

  private consentKey(root: string): string {
    return `seh.trackerConsent.${hash(root)}`;
  }

  private keysKey(root: string): string {
    return `seh.trackerKeys.${hash(root)}`;
  }

  consent(root: string, signature: string): ConsentState {
    const stored = this.store.get(this.consentKey(root));
    if (stored === undefined) return 'needed';
    return stored === signature ? 'allowed' : 'changed';
  }

  allow(root: string, signature: string): void {
    this.store.set(this.consentKey(root), signature);
  }

  withdraw(root: string): void {
    this.store.delete(this.consentKey(root));
  }

  keys(root: string): string[] {
    const stored = this.store.get(this.keysKey(root), []);
    return Array.isArray(stored) ? stored.filter((k): k is string => typeof k === 'string') : [];
  }

  addKey(root: string, key: string): void {
    const keys = this.keys(root);
    if (!keys.includes(key)) this.store.set(this.keysKey(root), [...keys, key]);
  }

  removeKey(root: string, key: string): void {
    this.store.set(this.keysKey(root), this.keys(root).filter((k) => k !== key));
  }
}
