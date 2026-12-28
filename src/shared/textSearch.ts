// Plain, case-insensitive text matching of the list searches (120), for the renderer and the Files search in main.
// The Files search lists at most this many matches.
export const FILE_SEARCH_LIMIT = 500;

export function normalizeQuery(text: string): string {
  return text.trim().normalize('NFC').toLowerCase();
}

export function textMatches(text: string, query: string): boolean {
  return text.normalize('NFC').toLowerCase().includes(query);
}

// A query with `/` matches the relative path, any other the name.
export function nameMatches(name: string, path: string, query: string): boolean {
  return textMatches(query.includes('/') ? path : name, query);
}
