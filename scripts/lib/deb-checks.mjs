// Pure checks for the Linux deb package (064 R8). No dpkg-deb here: the CLI (scripts/check-deb.mjs) reads the control
// fields, the file list and the desktop entry from a real deb, and these functions judge them. Runs on any OS.

export const DESKTOP_ENTRY_PATH = 'usr/share/applications/se-harness.desktop';
export const APPARMOR_PROFILE_PATH = 'opt/SE Harness/resources/apparmor-profile';
export const REQUIRED_DEPENDS = ['tmux (>= 3.4)', 'netcat-openbsd'];
export const EXPECTED_ARCHITECTURES = ['amd64', 'arm64'];
// The hicolor sizes GNOME looks up; a deb with only a 1024x1024 icon shows the generic gear.
export const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256, 512];
export const iconPath = (size) => `usr/share/icons/hicolor/${size}x${size}/apps/se-harness.png`;

// Parses the output of `dpkg-deb -f <deb> Depends Architecture`: lines of "Field: value".
export function parseControl(text) {
  const fields = {};
  for (const line of text.split('\n')) {
    const match = /^([A-Za-z][A-Za-z0-9-]*):\s*(.*)$/.exec(line);
    if (match) fields[match[1]] = match[2].trim();
  }
  return { depends: fields.Depends ?? '', architecture: fields.Architecture ?? '' };
}

// Splits a Depends field into its alternatives-free entries, with runs of whitespace collapsed to one space.
export function splitDepends(depends) {
  return depends
    .split(',')
    .map((entry) => entry.replace(/\s+/g, ' ').trim())
    .filter((entry) => entry.length > 0);
}

// Normalises the entries of `tar -t` or `dpkg-deb -c` output: no leading "./", no trailing slash.
export function normaliseFileList(names) {
  return names.map((name) => name.trim().replace(/^\.\//, '').replace(/\/$/, '')).filter((name) => name.length > 0);
}

// Spaces are dropped on both sides, so `tmux(>=3.4)` and `tmux (>= 3.4)` compare equal.
const compact = (entry) => entry.replace(/\s+/g, '');

export function checkDepends(depends) {
  const entries = splitDepends(depends).map(compact);
  const missing = REQUIRED_DEPENDS.filter((required) => !entries.includes(compact(required)));
  return missing.length === 0 ? null : `Depends lacks ${missing.join(', ')}`;
}

export function checkArchitecture(architecture, expected) {
  if (!EXPECTED_ARCHITECTURES.includes(expected)) return `expected architecture ${expected} is not amd64 or arm64`;
  return architecture === expected ? null : `Architecture is ${architecture || '(none)'}, expected ${expected}`;
}

export function checkDesktopEntryPresent(files) {
  return normaliseFileList(files).includes(DESKTOP_ENTRY_PATH) ? null : `${DESKTOP_ENTRY_PATH} is missing`;
}

export function checkStartupWmClass(entryText) {
  const lines = entryText.split('\n').map((line) => line.trim());
  return lines.includes('StartupWMClass=se-harness') ? null : 'desktop entry lacks StartupWMClass=se-harness';
}

export function checkNoNoSandbox(entryText) {
  const execLines = entryText.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('Exec='));
  if (execLines.length === 0) return 'desktop entry has no Exec= line';
  return execLines.some((line) => line.includes('--no-sandbox')) ? 'Exec= in the desktop entry contains --no-sandbox' : null;
}

export function checkAppArmorProfile(files) {
  return normaliseFileList(files).includes(APPARMOR_PROFILE_PATH) ? null : `${APPARMOR_PROFILE_PATH} is missing`;
}

export function checkIconSet(files) {
  const present = new Set(normaliseFileList(files));
  const missing = ICON_SIZES.map(iconPath).filter((path) => !present.has(path));
  return missing.length === 0 ? null : `missing icons: ${missing.join(', ')}`;
}

export function checkDesktopIcon(entryText) {
  const lines = entryText.split('\n').map((line) => line.trim());
  return lines.includes('Icon=se-harness') ? null : 'desktop entry lacks Icon=se-harness';
}

// Applies every rule. `deb` = { depends, architecture, files, desktopEntry } where desktopEntry is the file text or
// undefined when the file is missing. Returns { ok, failures }.
export function checkDeb(deb, expectedArchitecture) {
  const failures = [
    checkDepends(deb.depends),
    checkArchitecture(deb.architecture, expectedArchitecture),
    checkDesktopEntryPresent(deb.files),
    deb.desktopEntry === undefined ? null : checkStartupWmClass(deb.desktopEntry),
    deb.desktopEntry === undefined ? null : checkNoNoSandbox(deb.desktopEntry),
    deb.desktopEntry === undefined ? null : checkDesktopIcon(deb.desktopEntry),
    checkIconSet(deb.files),
    checkAppArmorProfile(deb.files),
  ].filter((failure) => failure !== null);
  return { ok: failures.length === 0, failures };
}
