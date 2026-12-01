import { templateArgs } from '../harness/argTemplates';

// The tmux session command is run by the tmux server's shell. Every value that reaches it is single-quoted,
// so each one arrives as exactly one unchanged argument (no expansion, no splitting).
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface SessionCommandInput {
  command: string;
  args: readonly string[];
  env: Readonly<Record<string, string>>;
  templates: { model: string; prompt: string };
  model: string | null;
  prompt: string | null;
}

// Model and prompt are passed only when the profile has a template for them ("a value without a template is not passed").
export function effectiveValues(input: {
  templates: { model: string; prompt: string };
  model: string | null;
  prompt: string | null;
}): { model: string | null; prompt: string | null } {
  return {
    model: input.model !== null && input.templates.model.trim() !== '' ? input.model : null,
    prompt: input.prompt !== null && input.templates.prompt.trim() !== '' ? input.prompt : null,
  };
}

// `exec env K=V ... <command> <args> <model/prompt args>`: exec makes the harness the pane process, so the
// pane pid is the harness pid (End session signals it).
export function buildSessionCommand(input: SessionCommandInput): string {
  const values = effectiveValues(input);
  const extra = templateArgs(input.templates, {
    model: values.model ?? undefined,
    prompt: values.prompt ?? undefined,
  });
  const envPairs = Object.entries(input.env).map(([key, value]) => {
    if (!ENV_KEY.test(key)) throw new Error(`Invalid environment variable name: ${key}`);
    return shellQuote(`${key}=${value}`);
  });
  const parts = ['exec', 'env', ...envPairs, shellQuote(input.command), ...[...input.args, ...extra].map(shellQuote)];
  return parts.join(' ');
}
