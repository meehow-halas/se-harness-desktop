// Which previewer view a file gets from its name (032). The content type (text, image, no preview) comes from the main
// process; this only picks the view for text-like content.

export type TextPreviewKind = 'text' | 'markdown' | 'json' | 'csv' | 'code';

const CODE_EXTENSIONS: ReadonlySet<string> = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'html', 'css', 'cs', 'py', 'go', 'rs', 'java', 'kt', 'swift', 'rb', 'php',
  'sh', 'yml', 'yaml', 'toml', 'xml', 'sql', 'c', 'h', 'cpp',
]);

export function textPreviewKindFor(fileName: string): TextPreviewKind {
  const dot = fileName.lastIndexOf('.');
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (ext === 'json') return 'json';
  if (ext === 'csv') return 'csv';
  if (CODE_EXTENSIONS.has(ext)) return 'code';
  return 'text';
}
