import type { KeyboardEvent } from 'react';

// React Aria stops a key event at its button. In a tree row the arrows go on to the tree, which moves between rows.
export function passArrowsOn(e: KeyboardEvent & { continuePropagation?(): void }): void {
  if (e.key.startsWith('Arrow')) e.continuePropagation?.();
}
