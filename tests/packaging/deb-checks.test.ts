import { describe, expect, it } from 'vitest';
import {
  APPARMOR_PROFILE_PATH,
  checkDeb,
  DESKTOP_ENTRY_PATH,
  iconPath,
  normaliseFileList,
  parseControl,
} from '../../scripts/lib/deb-checks.mjs';

// A deb that passes every rule. Each test changes one field to break exactly one rule.
const GOOD_DEPENDS =
  'libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0, libuuid1, libsecret-1-0, tmux (>= 3.4), netcat-openbsd';
const GOOD_ENTRY = [
  '[Desktop Entry]',
  'Name=SE Harness',
  'Exec=/opt/SE\\ Harness/se-harness %U',
  'Icon=se-harness',
  'StartupWMClass=se-harness',
  'Categories=Development;',
  '',
].join('\n');
const GOOD_FILES = [
  './usr/share/applications/se-harness.desktop',
  './opt/SE Harness/se-harness',
  './opt/SE Harness/resources/apparmor-profile',
  // Sizes are written out, not imported from ICON_SIZES: the test stays an independent oracle.
  ...[16, 24, 32, 48, 64, 128, 256, 512].map((n) => `./usr/share/icons/hicolor/${n}x${n}/apps/se-harness.png`),
];

interface Deb {
  depends: string;
  architecture: string;
  files: string[];
  desktopEntry: string | undefined;
}

function goodDeb(): Deb {
  return { depends: GOOD_DEPENDS, architecture: 'arm64', files: [...GOOD_FILES], desktopEntry: GOOD_ENTRY };
}

describe('checkDeb: the good package', () => {
  it('passes for the expected architecture with every rule satisfied', () => {
    expect(checkDeb(goodDeb(), 'arm64')).toEqual({ ok: true, failures: [] });
  });

  it('passes an amd64 package when amd64 is expected', () => {
    expect(checkDeb({ ...goodDeb(), architecture: 'amd64' }, 'amd64')).toEqual({ ok: true, failures: [] });
  });
});

describe('checkDeb: one failing fixture per rule', () => {
  it('fails when Depends lacks tmux (>= 3.4)', () => {
    const deb = { ...goodDeb(), depends: GOOD_DEPENDS.replace('tmux (>= 3.4), ', '') };
    const result = checkDeb(deb, 'arm64');
    expect(result.ok).toBe(false);
    expect(result.failures).toEqual(['Depends lacks tmux (>= 3.4)']);
  });

  it('fails when Depends lacks netcat-openbsd', () => {
    const deb = { ...goodDeb(), depends: GOOD_DEPENDS.replace(', netcat-openbsd', '') };
    expect(checkDeb(deb, 'arm64').failures).toEqual(['Depends lacks netcat-openbsd']);
  });

  it('accepts tmux written without the spaces of the same bound', () => {
    const deb = { ...goodDeb(), depends: GOOD_DEPENDS.replace('tmux (>= 3.4)', 'tmux(>=3.4)') };
    expect(checkDeb(deb, 'arm64')).toEqual({ ok: true, failures: [] });
  });

  it('fails when tmux is declared without the >= 3.4 bound', () => {
    const deb = { ...goodDeb(), depends: GOOD_DEPENDS.replace('tmux (>= 3.4)', 'tmux') };
    expect(checkDeb(deb, 'arm64').failures).toEqual(['Depends lacks tmux (>= 3.4)']);
  });

  it('fails when the architecture is not the expected one', () => {
    const result = checkDeb(goodDeb(), 'amd64');
    expect(result.failures).toEqual(['Architecture is arm64, expected amd64']);
  });

  it('fails when the desktop entry is not in the package', () => {
    const files = GOOD_FILES.filter((name) => !name.endsWith('se-harness.desktop'));
    const deb = { ...goodDeb(), files, desktopEntry: undefined };
    const result = checkDeb(deb, 'arm64');
    expect(result.failures).toEqual([`${DESKTOP_ENTRY_PATH} is missing`]);
  });

  it('fails when StartupWMClass is not se-harness', () => {
    const deb = { ...goodDeb(), desktopEntry: GOOD_ENTRY.replace('StartupWMClass=se-harness', 'StartupWMClass=SE Harness') };
    expect(checkDeb(deb, 'arm64').failures).toEqual(['desktop entry lacks StartupWMClass=se-harness']);
  });

  it('fails when Exec contains --no-sandbox', () => {
    const deb = { ...goodDeb(), desktopEntry: GOOD_ENTRY.replace('%U', '--no-sandbox %U') };
    expect(checkDeb(deb, 'arm64').failures).toEqual(['Exec= in the desktop entry contains --no-sandbox']);
  });

  it('fails when the desktop entry has no Exec line at all', () => {
    const deb = { ...goodDeb(), desktopEntry: GOOD_ENTRY.replace(/^Exec=.*$/m, '') };
    expect(checkDeb(deb, 'arm64').failures).toEqual(['desktop entry has no Exec= line']);
  });

  it('fails when the AppArmor profile is not in the package', () => {
    const files = GOOD_FILES.filter((name) => !name.endsWith('apparmor-profile'));
    const result = checkDeb({ ...goodDeb(), files }, 'arm64');
    expect(result.failures).toEqual([`${APPARMOR_PROFILE_PATH} is missing`]);
  });
});

describe('checkDeb: launcher icon', () => {
  it.each([16, 24, 32, 48, 64, 128, 256, 512])('fails when the %i px icon is not in the package', (size) => {
    const files = GOOD_FILES.filter((name) => name !== `./${iconPath(size)}`);
    expect(checkDeb({ ...goodDeb(), files }, 'arm64').failures).toEqual([`missing icons: ${iconPath(size)}`]);
  });

  it('names every missing size of a package that only has the 1024 px icon', () => {
    const files = [
      ...GOOD_FILES.filter((name) => !name.includes('/icons/')),
      './usr/share/icons/hicolor/1024x1024/apps/se-harness.png',
    ];
    const [failure] = checkDeb({ ...goodDeb(), files }, 'arm64').failures;
    for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
      expect(failure).toContain(`usr/share/icons/hicolor/${size}x${size}/apps/se-harness.png`);
    }
  });

  it.each([
    ['no Icon line', GOOD_ENTRY.replace('Icon=se-harness\n', '')],
    ['another icon name', GOOD_ENTRY.replace('Icon=se-harness', 'Icon=electron')],
  ])('fails when the desktop entry has %s', (_label, desktopEntry) => {
    expect(checkDeb({ ...goodDeb(), desktopEntry }, 'arm64').failures).toEqual(['desktop entry lacks Icon=se-harness']);
  });
});

describe('parseControl and normaliseFileList', () => {
  it('reads Depends and Architecture from dpkg-deb -f output, whatever the order of fields', () => {
    const text = 'Architecture: amd64\nDepends: tmux (>= 3.4), netcat-openbsd\n';
    expect(parseControl(text)).toEqual({ depends: 'tmux (>= 3.4), netcat-openbsd', architecture: 'amd64' });
  });

  it('strips ./ and a trailing slash from tar member names', () => {
    expect(normaliseFileList(['./usr/share/applications/', './opt/SE Harness/'])).toEqual([
      'usr/share/applications',
      'opt/SE Harness',
    ]);
  });
});
