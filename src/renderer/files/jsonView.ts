// JSON for the Files previewer (032): Pretty re-indents with two spaces; a file that does not parse has no Pretty view.
// A pure function: built-in JSON parsing only, no dependency.

export type JsonPretty = { ok: true; pretty: string } | { ok: false; message: string };

export function prettyJson(text: string): JsonPretty {
  try {
    return { ok: true, pretty: JSON.stringify(JSON.parse(text), null, 2) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
