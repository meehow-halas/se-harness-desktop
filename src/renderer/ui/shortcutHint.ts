// A control's tooltip with its shortcut (020 D4): "<label> (<chord>)". The chord comes from the shared table
// (primaryChord); a control whose action has no chord keeps the plain label.
export function withChord(label: string, chord: string | undefined): string {
  return chord ? `${label} (${chord})` : label;
}
