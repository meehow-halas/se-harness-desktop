import fs from 'node:fs';
import path from 'node:path';
import { parsePriceTable, type PriceTable } from './pricing';

// Loads the newest `<YYYY-MM-DD>.json` price table in `dir` (013: the file is named by its fetch date). With none
// present, the empty table is returned: every record is unpriced (null cost), never a guessed price.
export function loadNewestPriceTable(dir: string, log: (line: string) => void = () => undefined): PriceTable {
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
  } catch {
    log(`usage: no price directory at ${dir}; records stay unpriced`);
    return { version: 'none', rows: [] };
  }
  const newest = names[names.length - 1];
  if (newest === undefined) {
    log(`usage: no price table in ${dir}; records stay unpriced`);
    return { version: 'none', rows: [] };
  }
  return parsePriceTable(fs.readFileSync(path.join(dir, newest), 'utf8'));
}
