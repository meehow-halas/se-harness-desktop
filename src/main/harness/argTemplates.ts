// Argument templates: `--model {model}` and `{prompt}`. Splits the template on whitespace (the template is
// fixed text from the profile), then replaces each placeholder with the value. The value becomes exactly one
// argument and is never interpreted by a shell: no quoting, no splitting, no expansion.

export const MODEL_PLACEHOLDER = '{model}';
export const PROMPT_PLACEHOLDER = '{prompt}';

export function expandTemplate(template: string, placeholder: string, value: string): string[] {
  if (template.trim() === '') {
    throw new Error(`This harness cannot take a ${placeholder.slice(1, -1)} (its argument template is empty)`);
  }
  if (!template.includes(placeholder)) {
    throw new Error(`Argument template "${template}" has no ${placeholder} placeholder`);
  }
  return template
    .trim()
    .split(/\s+/)
    .map((token) => token.split(placeholder).join(value));
}

// Arguments for the model and the initial prompt, appended after the profile's own arguments.
export function templateArgs(
  templates: { model: string; prompt: string },
  values: { model?: string; prompt?: string },
): string[] {
  const out: string[] = [];
  if (values.model !== undefined) out.push(...expandTemplate(templates.model, MODEL_PLACEHOLDER, values.model));
  if (values.prompt !== undefined) out.push(...expandTemplate(templates.prompt, PROMPT_PLACEHOLDER, values.prompt));
  return out;
}
