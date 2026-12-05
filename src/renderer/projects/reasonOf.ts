// The reason of a failed IPC call, without the Electron "Error invoking remote method" prefix and without a trailing
// full stop (the caller adds its own sentence after it).
export function reasonOf(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '').replace(/\.+$/, '');
}

// "1 workspace", "2 workspaces" (the count is shown as given).
export function countOf(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
