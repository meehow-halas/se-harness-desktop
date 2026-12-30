// A title is one line (128): line breaks and control characters become spaces. Both processes compare titles with it.
export function normalizeTitle(text: string): string {
  return text.replace(/\r\n|[\u0000-\u0008\u000a-\u001f\u007f\u0085\u2028\u2029]/g, ' ').trim();
}
