// Builds the app from this checkout and installs it on the current machine. External commands go through `run`, which
// throws when a command fails.
import fs from 'node:fs';
import path from 'node:path';

const APP_NAME = 'SE Harness.app';
const DEB_ARCHITECTURES = { x64: 'amd64', arm64: 'arm64' };

export function installApp({ platform, arch, version, root, appsDir = '/Applications', run }) {
  if (platform === 'darwin') return installMac({ arch, root, appsDir, run });
  if (platform === 'linux') return installLinux({ arch, version, root, run });
  throw new Error(`unsupported OS: ${platform} (macOS and Linux only)`);
}

function installMac({ arch, root, appsDir, run }) {
  if (arch !== 'arm64') throw new Error(`unsupported architecture: macOS ${arch} (arm64 only)`);
  const target = path.join(appsDir, APP_NAME);
  const built = path.join(root, 'release', 'mac-arm64', APP_NAME);
  // The build overwrites its own output, so a copy running from there counts too.
  for (const app of [target, built]) {
    if (isRunning(run, `${app}/Contents/MacOS/`)) {
      throw new Error(`SE Harness is running from ${app}. Quit it and run the command again.`);
    }
  }

  run('npm', ['run', 'dist:mac']);
  if (!fs.existsSync(built)) throw new Error(`build did not produce ${built}`);

  // Copy next to the target first, so a failed copy leaves the installed app in place.
  const staged = `${target}.new`;
  fs.rmSync(staged, { recursive: true, force: true });
  run('ditto', [built, staged]);
  fs.rmSync(target, { recursive: true, force: true });
  fs.renameSync(staged, target);
  return target;
}

function installLinux({ arch, version, root, run }) {
  const debArch = DEB_ARCHITECTURES[arch];
  if (!debArch) throw new Error(`unsupported architecture: Linux ${arch} (x64 and arm64 only)`);

  run('npm', ['run', 'dist:linux']);
  const deb = path.join(root, 'release', `se-harness-desktop_${version}_${debArch}.deb`);
  if (!fs.existsSync(deb)) throw new Error(`build did not produce ${deb}`);

  // --reinstall: apt otherwise skips a rebuild that has the version already installed.
  run('sudo', ['apt-get', 'install', '--reinstall', '-y', deb]);
  return deb;
}

// pgrep exits 1 when nothing matches, which `run` reports as a failure.
function isRunning(run, pattern) {
  try {
    run('pgrep', ['-f', pattern]);
    return true;
  } catch (error) {
    if (error.status === 1) return false;
    throw error;
  }
}
