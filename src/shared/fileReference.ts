import { quotePathForShell } from './shellQuote';

// The form of a path inserted into Claude Code and omp (105): an `@` file reference, which the harness resolves against
// its own current directory. The formatter and the parser of a leading reference live here together, so that naming a
// session from its prompt cannot drift from what is inserted.

// Text both harnesses read as one unquoted reference. Measured with Claude Code 2.1.357 and omp 19.8.9: Claude Code ends
// it at the last ASCII word character and drops everything from a `#` on, also in quotes; omp strips brackets and quotes
// at the start and punctuation at the end and stops at a further `@`.
const PLAIN = /^(?![`"'([{<])[^\s@#\u0000-\u001f\u007f]*[A-Za-z0-9_]$/;
// Text a quoted reference carries: no quote, no `#`, and no line break or other control character.
const QUOTABLE = /^[^"#\u0000-\u001f\u007f]+$/;
// `~` is the home directory and `agent-` an agent, not a file.
const NOT_RELATIVE = /^(?:~|agent-)/;

function referenceTo(text: string): string | null {
  if (PLAIN.test(text)) return `@${text}`;
  return QUOTABLE.test(text) ? `@"${text}"` : null;
}

// One path as a reference. `relative`: the path inside the harness's current directory, or null when it is outside it,
// is that directory itself, or the directory is not known. A path that no reference carries keeps the shell form.
export function fileReference(absolutePath: string, relative: string | null): string {
  const short = relative === null || relative === '' || NOT_RELATIVE.test(relative) ? null : referenceTo(relative);
  return short ?? referenceTo(absolutePath) ?? quotePathForShell(absolutePath);
}

// Several inserted paths: separated by single spaces, one trailing space, never Enter.
export function joinInserted(parts: readonly string[]): string {
  return `${parts.join(' ')} `;
}

// The path of the reference a line starts with, relative or absolute as written, when it is followed by whitespace or the
// end of the line. null when the line does not start with one.
export function leadingReference(line: string): string | null {
  const match = /^@(?:"([^"]+)"|([^\s@"][^\s@]*))(?=\s|$)/.exec(line);
  return match === null ? null : (match[1] ?? match[2]);
}

// The absolute path a leading reference names for a harness in `directory`. null for a relative one without a directory.
// `.` and `..` segments stay as typed: a caller that compares paths takes the real path first.
export function resolveReference(reference: string, directory: string | null): string | null {
  if (reference.startsWith('/')) return reference;
  return directory === null ? null : `${directory.replace(/\/+$/, '')}/${reference}`;
}

