// The right-click menu of a note chip on a line or in a preview (060): Edit and Delete for the notes the chip stands for.
import { useState, type ReactNode } from 'react';
import { STRINGS } from '../projects/strings';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';

export interface NoteChipMenuApi {
  // Opens the menu at the pointer for the notes of one chip.
  openAt(ids: string[], x: number, y: number, returnTo: HTMLElement | null): void;
  // Render once in the chip's parent.
  element: ReactNode;
}

export function useNoteChipMenu(onEdit: (ids: string[]) => void, onDelete: (ids: string[]) => void): NoteChipMenuApi {
  const menu = useMenu();
  const [ids, setIds] = useState<string[]>([]);
  const items: MenuItem[] = [
    { key: 'edit', menuKey: 'E', label: STRINGS.review.chipEdit, onSelect: () => onEdit(ids) },
    {
      key: 'delete',
      label: STRINGS.review.chipDelete,
      danger: true,
      onSelect: () => {
        onDelete(ids);
        // The chip is gone and held the focus the menu gave back: focus goes to the footer's first control.
        requestAnimationFrame(() => {
          const active = document.activeElement;
          if (active === null || active === document.body) document.querySelector<HTMLElement>('.review-bar__line button')?.focus();
        });
      },
    },
  ];
  return {
    openAt(chipIds, x, y, returnTo) {
      setIds(chipIds);
      menu.openAtPoint(x, y, returnTo);
    },
    element: <Menu menu={menu} label={STRINGS.review.chipMenu} items={items} />,
  };
}
