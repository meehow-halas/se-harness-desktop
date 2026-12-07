import { open, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FilePreviewDto } from '../../shared/api';
import { resolveReadableFile } from './fileTree';

// The Files previewer's content read (032). Only the main process reads file bytes for the renderer. A file is read
// in full only when it is within the size limit; a binary file never sends its bytes.

export const PREVIEW_SIZE_LIMIT_BYTES = 1024 * 1024;
const BINARY_SCAN_BYTES = 8 * 1024;

const IMAGE_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
};

export function imageMimeFor(fileName: string): string | null {
  return IMAGE_MIME_BY_EXTENSION[path.extname(fileName).toLowerCase()] ?? null;
}

// A NUL byte in the first 8 KB marks the file as binary (032 requirements).
function containsNul(bytes: Buffer): boolean {
  const end = Math.min(bytes.length, BINARY_SCAN_BYTES);
  for (let i = 0; i < end; i += 1) {
    if (bytes[i] === 0) return true;
  }
  return false;
}

async function readCapped(file: string, maxBytes: number): Promise<Buffer> {
  const handle = await open(file, 'r');
  try {
    const buffer = Buffer.alloc(maxBytes);
    let filled = 0;
    while (filled < maxBytes) {
      const { bytesRead } = await handle.read(buffer, filled, maxBytes - filled, filled);
      if (bytesRead === 0) break;
      filled += bytesRead;
    }
    return buffer.subarray(0, filled);
  } finally {
    await handle.close();
  }
}

// Reads one file of a scope for the previewer. Throws the same errors as the listing for a path outside the root,
// a symbolic link on the way, or a missing file.
export async function readPreview(root: string, relPath: string): Promise<FilePreviewDto> {
  const absolute = await resolveReadableFile(root, relPath);
  const st = await stat(absolute);
  const mtimeMs = st.mtimeMs;
  const size = st.size;
  const name = path.basename(absolute);
  const mime = imageMimeFor(name);

  if (size > PREVIEW_SIZE_LIMIT_BYTES) {
    return { kind: 'none', reason: 'too-large', size, mtimeMs, limit: PREVIEW_SIZE_LIMIT_BYTES };
  }

  // Read at most limit + 1 bytes: a file that grew after stat is never read in full.
  const bytes = await readCapped(absolute, PREVIEW_SIZE_LIMIT_BYTES + 1);
  if (bytes.length > PREVIEW_SIZE_LIMIT_BYTES) {
    return { kind: 'none', reason: 'too-large', size: bytes.length, mtimeMs, limit: PREVIEW_SIZE_LIMIT_BYTES };
  }

  if (mime !== null) {
    return { kind: 'image', mime, dataUrl: `data:${mime};base64,${bytes.toString('base64')}`, size: bytes.length, mtimeMs };
  }

  if (containsNul(bytes)) {
    return { kind: 'none', reason: 'binary', size: bytes.length, mtimeMs, limit: PREVIEW_SIZE_LIMIT_BYTES };
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { kind: 'none', reason: 'binary', size: bytes.length, mtimeMs, limit: PREVIEW_SIZE_LIMIT_BYTES };
  }
  return { kind: 'text', text, size: bytes.length, mtimeMs };
}
