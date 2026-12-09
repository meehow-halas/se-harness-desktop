// Absolute paths from a clipboard "text/uri-list" payload (041): one file:// URL per line; "#" lines and other text are
// skipped. Returns [] when no line is a file URL (text-only clipboard, empty payload). Windows is out of scope.
export function filePathsFromUriList(text: string): string[] {
  const paths: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || !line.startsWith('file://')) continue;
    try {
      paths.push(decodeURIComponent(new URL(line).pathname));
    } catch {
      // a malformed URL or escape skips this line only; the other files still insert
    }
  }
  return paths;
}
