// seh-managed: run-gate (seh install writes this file; do not edit)
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// OpenCode V2 server plugin: .opencode/plugins/seh-run-gate.js. A thin adapter
// for .seh/scripts/run-gate (prompt and check); it holds no rules. The prompt
// hook arms a run and adds the run's context to the session; the idle hook asks
// run-gate whether the turn may end and, when not, continues the session with
// the reason. A failure here lets the turn end. The hook names are the ones of
// OpenCode 2.3.0 (`experimental.idle` is experimental).

function projectRoot(start) {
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
        [path.join(root, ".seh", "scripts", "run-gate"), command, "--host", "opencode"],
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

function startDirectory(ctx) {
  const location = ctx && ctx.location;
  return (location && (location.directory || (location.project && location.project.directory))) || process.cwd();
}

export default {
  id: "seh-run-gate",
  async setup(ctx) {
    const root = projectRoot(startDirectory(ctx));
    if (!root) {
      return;
    }
    await ctx.session.hook("prompt", async (input) => {
      try {
        const text = input && input.prompt && input.prompt.text;
        if (!input || !input.sessionID || typeof text !== "string") {
          return;
        }
        const answer = await runGate(root, "prompt", { session_id: input.sessionID, prompt: text, cwd: root });
        const context = answer && answer.hookSpecificOutput && answer.hookSpecificOutput.additionalContext;
        if (context) {
          await ctx.session.instructions.entry.put({ sessionID: input.sessionID, key: "seh-run-gate", value: context });
        }
      } catch {
        // fail-open
      }
    });
    await ctx.session.hook("experimental.idle", async (input) => {
      try {
        if (!input || !input.sessionID) {
          return;
        }
        const busy = Array.isArray(input.background) && input.background.length > 0;
        const answer = await runGate(root, "check", { session_id: input.sessionID, cwd: root, busy });
        if (answer && answer.decision === "block" && answer.reason) {
          await ctx.session.synthetic({
            sessionID: input.sessionID,
            text: answer.reason,
            metadata: { source: "seh-run-gate" },
          });
        }
      } catch {
        // fail-open
      }
    });
  },
};
