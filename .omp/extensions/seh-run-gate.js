// seh-managed: run-gate (seh install writes this file; do not edit)
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// OMP extension: .omp/extensions/seh-run-gate.js. A thin adapter for
// .seh/scripts/run-gate (prompt and check); it holds no rules. before_agent_start
// arms a run and adds its context; agent_end asks run-gate whether the turn may
// end and, when not, sends the reason as the next user message (interactive
// mode only: print mode drops it). A failure here lets the turn end.

export function projectRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, ".seh", "scripts", "run-gate"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

// Runs run-gate <command> with the hook JSON on stdin. Resolves to the parsed
// answer, or null for no answer, a failure or a timeout. Never rejects.
export function runGate(root, command, input) {
  return new Promise((resolve) => {
    try {
      const child = execFile(
        "sh",
        [path.join(root, ".seh", "scripts", "run-gate"), command, "--host", "omp"],
        { cwd: root, encoding: "utf8", timeout: 15000 },
        (error, stdout) => {
          try {
            resolve(error || !String(stdout).trim() ? null : JSON.parse(stdout));
          } catch {
            resolve(null);
          }
        }
      );
      child.stdin.on("error", () => {});
      child.stdin.end(JSON.stringify(input));
    } catch {
      resolve(null);
    }
  });
}

const sessionId = (ctx) => ctx && ctx.sessionManager && ctx.sessionManager.getSessionId();

// The turn did not end by itself: an interrupt ends it with stopReason "aborted".
function endedByItself(event) {
  const last = [...((event && event.messages) || [])].reverse().find((m) => m && m.role === "assistant");
  return Boolean(last) && last.stopReason === "stop";
}

export default function sehRunGate(pi) {
  pi.on("before_agent_start", async (event, ctx) => {
    try {
      const root = projectRoot((ctx && ctx.cwd) || process.cwd());
      const session = sessionId(ctx);
      if (!root || !session || typeof event.prompt !== "string") {
        return undefined;
      }
      const answer = await runGate(root, "prompt", { session_id: session, prompt: event.prompt, cwd: root });
      const context = answer && answer.hookSpecificOutput && answer.hookSpecificOutput.additionalContext;
      return context ? { message: { customType: "seh-run-gate", content: context, display: false } } : undefined;
    } catch {
      return undefined;
    }
  });
  pi.on("agent_end", async (event, ctx) => {
    try {
      const root = projectRoot((ctx && ctx.cwd) || process.cwd());
      const session = sessionId(ctx);
      if (!root || !session) {
        return;
      }
      const jobs = ctx.getAsyncJobSnapshot ? ctx.getAsyncJobSnapshot() : null;
      const busy = !endedByItself(event) || Boolean(jobs && jobs.running && jobs.running.length > 0);
      const answer = await runGate(root, "check", { session_id: session, cwd: root, busy });
      if (answer && answer.decision === "block" && answer.reason) {
        pi.sendUserMessage(answer.reason);
      }
    } catch {
      // fail-open
    }
  });
}
