// Screen reader mode for the terminal (006 D11): on when the OS reports assistive technology, or when the toggle in
// Settings > Sessions is on as a fallback.
export const SCREEN_READER_KEY = 'terminal.screenReaderMode';

export function screenReaderModeOn(osReportsAssistiveTech: boolean, toggleOn: boolean): boolean {
  return osReportsAssistiveTech || toggleOn;
}
