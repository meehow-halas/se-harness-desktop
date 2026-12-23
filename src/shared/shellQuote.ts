// The form of a path inserted into the harness (031): shell-quoted when it has a space or a shell special character.
const SAFE_PATH = /^[A-Za-z0-9_\/.,:+@%-]+$/;

export function quotePathForShell(absolutePath: string): string {
  if (SAFE_PATH.test(absolutePath)) return absolutePath;
  return `'${absolutePath.replace(/'/g, `'\\''`)}'`;
}

// The absolute path a line starts with, in the form quotePathForShell gives it, followed by whitespace or the end of the
// line. null when the line does not start with one.
export function leadingShellPath(line: string): string | null {
  const quoted = /^((?:'[^']*'|\\')+)(?=\s|$)/.exec(line);
  const path = quoted
    ? quoted[1].replace(/'([^']*)'|\\'/g, (_all, text: string | undefined) => text ?? "'")
    : (/^\S+/.exec(line)?.[0] ?? '');
  return path.startsWith('/') ? path : null;
}
