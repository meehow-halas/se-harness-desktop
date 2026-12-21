// Usage: npm run check:deb -- <file.deb> <amd64|arm64>
// Reads the control fields, the file list and the desktop entry of a real deb with dpkg-deb and applies the rules in
// scripts/lib/deb-checks.mjs. Exits 0 when every rule passes, 1 when one fails, 2 on usage errors.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkDeb, DESKTOP_ENTRY_PATH, EXPECTED_ARCHITECTURES, normaliseFileList, parseControl } from './lib/deb-checks.mjs';

const [debFile, expectedArchitecture] = process.argv.slice(2);
if (!debFile || !EXPECTED_ARCHITECTURES.includes(expectedArchitecture)) {
  console.error(`usage: check-deb.mjs <file.deb> <${EXPECTED_ARCHITECTURES.join('|')}>`);
  process.exit(2);
}
if (!fs.existsSync(debFile)) {
  console.error(`check:deb: ${debFile} does not exist`);
  process.exit(2);
}

const control = parseControl(execFileSync('dpkg-deb', ['-f', debFile, 'Depends', 'Architecture'], { encoding: 'utf8' }));

// The data member is written to a temp file (it is hundreds of MB for this app), listed, and the desktop entry is read
// from it by its exact member name.
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-deb-'));
try {
  const dataTar = path.join(workDir, 'data.tar');
  fs.writeFileSync(dataTar, execFileSync('dpkg-deb', ['--fsys-tarfile', debFile], { maxBuffer: 1024 * 1024 * 1024 }));
  const members = execFileSync('tar', ['-tf', dataTar], { encoding: 'utf8' }).split('\n');
  const files = normaliseFileList(members);
  const entryMember = members.find((name) => normaliseFileList([name])[0] === DESKTOP_ENTRY_PATH);
  const desktopEntry =
    entryMember === undefined ? undefined : execFileSync('tar', ['-xOf', dataTar, entryMember], { encoding: 'utf8' });

  const result = checkDeb({ ...control, files, desktopEntry }, expectedArchitecture);
  if (result.ok) {
    console.log(`check:deb ok: ${debFile} (${expectedArchitecture})`);
    process.exitCode = 0;
  } else {
    for (const failure of result.failures) console.log(`FAIL ${failure}`);
    process.exitCode = 1;
  }
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}
