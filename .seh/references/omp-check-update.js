import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// OMP (oh-my-pi) extension: .omp/extensions/seh-check-update.js. OMP loads
// project extensions without a build step or a trust prompt. The default export
// receives the extension API (pi). The notice is shown once per session start.

// Nearest directory at or above `start` that holds .seh/scripts/check-update, or null.
export function projectRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, ".seh", "scripts", "check-update"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

// Runs check-update for OMP. Resolves to the trimmed notice, or "" for empty
// output, a missing script, a non-zero exit or a timeout. Never rejects.
export function updateNotice(root) {
  const script = path.join(root, ".seh", "scripts", "check-update");
  if (!existsSync(script)) {
    return Promise.resolve("");
  }
  return new Promise((resolve) => {
    try {
      const child = execFile(
        "sh",
        [script, "--host", "omp"],
        {
          cwd: root,
          encoding: "utf8",
          timeout: 15000,
          env: { ...process.env, SEH_CHECK_ROOT: root },
        },
        (error, stdout) => resolve(error ? "" : String(stdout || "").trim())
      );
      // check-update drains a piped stdin (hook payload); close it so it does not wait.
      if (child.stdin) child.stdin.end();
    } catch {
      resolve("");
    }
  });
}

export default function sehCheckUpdate(pi) {
  pi.on("session_start", async (_event, ctx) => {
    try {
      const root = projectRoot((ctx && ctx.cwd) || process.cwd());
      if (!root) {
        return;
      }
      const notice = await updateNotice(root);
      if (notice) {
        ctx.ui.notify(notice, "info");
      }
    } catch {
      // fail-open: a broken update check must never block the session
    }
  });
}
