import { createHash } from 'node:crypto';

// Artifacts as agent context (076). Pure: the active set comes from the store, this builds what the agent is told.
// Start injection goes through `--append-system-prompt` only; no user config file is written (PRD).

// Rendered size of the injected artifacts, headers included.
export const CONTEXT_BUDGET_BYTES = 32 * 1024;

export interface ActiveArtifact {
  ref: string;
  content: string;
}

export interface AgentContext {
  // The injected artifacts, rendered (empty when none fits or none is active).
  body: string;
  included: ActiveArtifact[];
  // Active artifacts that did not fit in the budget, in path order.
  overflow: string[];
  // Identifies the active set and its content: the "changed since start" comparison uses it.
  digest: string;
}

function section(item: ActiveArtifact): string {
  return `<artifact ref="${item.ref}">\n${item.content}\n</artifact>\n`;
}

// Active artifacts in path order, taken while they fit. The first one that does not fit and every one after it are
// listed by reference, so the injected part is a path-order prefix (predictable).
export function buildAgentContext(active: readonly ActiveArtifact[], budget = CONTEXT_BUDGET_BYTES): AgentContext {
  const included: ActiveArtifact[] = [];
  const overflow: string[] = [];
  let body = '';
  let used = 0;
  let full = false;
  for (const item of active) {
    const text = section(item);
    const size = Buffer.byteLength(text, 'utf8');
    if (!full && used + size <= budget) {
      body += text;
      used += size;
      included.push(item);
    } else {
      full = true;
      overflow.push(item.ref);
    }
  }
  const digest = createHash('sha256').update(JSON.stringify([body, overflow])).digest('hex');
  return { body, included, overflow, digest };
}

export const ARTIFACT_INSTRUCTION = [
  'Artifacts are the shared markdown notes of this project (plans, reports, rules). Use the `sehd artifact` command:',
  '`sehd artifact list [REF]`, `find TEXT`, `read REF`, `create`, `write`, `move`, `scope`, `delete`. References look like `artifact:/<path>`.',
  'You may create a new artifact on your own when something is worth keeping for later (a decision, a plan, findings, a handoff note); keep it short and give it a clear path.',
  'Change, move, change the scope of or delete an existing artifact only when the user asks you to.',
  'Run `sehd artifact context` to get the current set of active artifacts again; the set below was fixed when this session started.',
].join('\n');

// What `sehd artifact context` prints and what the start prompt embeds.
export function renderContext(ctx: AgentContext): string {
  const parts: string[] = [];
  if (ctx.body !== '') parts.push(`Active artifacts (their content follows):\n${ctx.body}`);
  if (ctx.overflow.length > 0) {
    parts.push(`Active artifacts that did not fit in ${CONTEXT_BUDGET_BYTES / 1024} KB; read them with \`sehd artifact read REF\` before working:\n${ctx.overflow.map((r) => `- ${r}`).join('\n')}`);
  }
  if (parts.length === 0) parts.push('No artifact is active.');
  return parts.join('\n');
}

// The text after `--append-system-prompt`.
export function startPrompt(ctx: AgentContext): string {
  return `${ARTIFACT_INSTRUCTION}\n\n${renderContext(ctx)}`;
}
