// Login-shell environment for the main process and for sessions started later.

export type ShellEnvSource = () => Promise<Readonly<Record<string, string | undefined>>>;

export const FALLBACK_LANG = 'en_US.UTF-8';

let sessionEnv: NodeJS.ProcessEnv | null = null;

function isImported(key: string): boolean {
  return key === 'PATH' || key === 'LANG' || key.startsWith('LC_');
}

export function buildSessionEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out = { ...env };
  if (!out.LANG) out.LANG = FALLBACK_LANG;
  return out;
}

// Copies PATH, LANG and LC_* from the login shell into `target`. If the shell cannot be read,
// `target` keeps its values and sessions still get the fallback LANG.
export async function importLoginShellEnv(
  source: ShellEnvSource,
  target: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  let shellEnv: Readonly<Record<string, string | undefined>> = {};
  try {
    shellEnv = await source();
  } catch (err) {
    console.warn('Login shell environment not imported:', err instanceof Error ? err.message : err);
  }
  for (const [key, value] of Object.entries(shellEnv)) {
    if (isImported(key) && value !== undefined) target[key] = value;
  }
  sessionEnv = buildSessionEnv(target);
}

export function getSessionEnv(): NodeJS.ProcessEnv {
  if (!sessionEnv) throw new Error('Login environment has not been imported yet');
  return { ...sessionEnv };
}
