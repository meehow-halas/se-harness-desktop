// A menu item's text without its keycap (097), and the keycap's letter.
export const itemText = (item: Element): string => {
  const keycap = item.querySelector('.menu__key')?.textContent ?? '';
  const text = item.textContent ?? '';
  return text.slice(0, text.length - keycap.length);
};

export const itemKeys = (): Array<[string, string | null]> =>
  [...document.querySelectorAll('[role="menuitem"]')].map((item) => [itemText(item), item.querySelector('.menu__key')?.textContent ?? null]);
