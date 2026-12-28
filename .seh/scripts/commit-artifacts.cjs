"use strict";

// Helper of .seh/scripts/commit-artifacts: path checks and NUL-separated lists.
// CommonJS on purpose: it may run inside a project with "type": "module".
// Runs in the workspace root. <x> arguments name list files.
//   paths <root> <artifacts dir> <project> <hosts.json> <out> <path>...
//                                      check the listed paths, write them relative
//   present <paths> <tracked> <out>    keep what exists or is tracked; print the rest
//   secrets <files>                    refuse credentials
//   untracked <files> <tracked> <out>  existing files the index does not know
//   displaced <new> <stages> <out>     index entries that adding <new> pushes out
//   committable <files> <out>          drop files replaced by a directory of others
//   collisions <moves> <deleted>       print what an update of the checkout would
//                                      overwrite or restore

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

class Refused extends Error {}

const readList = (file) => fs.readFileSync(file, "utf8").split("\0").filter(Boolean);
const writeList = (file, items) => fs.writeFileSync(file, items.map((i) => `${i}\0`).join(""));

function lstat(file) {
  try {
    return fs.lstatSync(file);
  } catch {
    return null;
  }
}

const SECRET_NAMES = new Set([".envrc", ".netrc", ".npmrc", ".pgpass", "credentials.json", "service-account.json"]);

function isSecret(file) {
  const name = path.posix.basename(file).toLowerCase();
  if (/^\.env(\..+)?$/.test(name)) return !/\.(example|sample|template)$/.test(name);
  if (SECRET_NAMES.has(name)) return true;
  return name.startsWith("harness.credentials") || /\.(pem|key|p12|pfx)$/.test(name) || /^id_(rsa|dsa|ecdsa|ed25519)$/.test(name);
}

const LOCAL_CONFIG = new Set(["harness.config.local.json", "harness.config.project.local.json"]);

function refuseSecrets(files) {
  const local = files.filter((f) => LOCAL_CONFIG.has(path.posix.basename(f).toLowerCase()));
  if (local.length) throw new Refused(`a local config is never committed: ${local.join(", ")}`);
  const found = files.filter(isSecret);
  if (found.length) throw new Refused(`credentials are never committed: ${found.join(", ")}`);
}

// Physical path. The last part is not followed: git adds a link itself, not what
// it points at. Parents may be gone already.
function physical(file) {
  const tail = [path.basename(file)];
  let dir = path.dirname(file);
  while (!fs.existsSync(dir)) {
    tail.unshift(path.basename(dir));
    dir = path.dirname(dir);
  }
  return path.join(fs.realpathSync(dir), ...tail);
}

// Root files lessons-render writes for this project or for all of them, and the
// mirrored rules of any project: the root AGENTS.md lists those of all.
function isRuleOutput(rel, project, hosts) {
  if (rel === "AGENTS.md" || rel === ".opencode/opencode.json") return true;
  return hosts.some(
    (h) =>
      path.posix.dirname(rel) === h.rulesDir.replace(/\/+$/, "") &&
      [`lesson-${project}-`, "mirror-"].some((p) => path.posix.basename(rel).startsWith(p)) &&
      rel.endsWith(h.rulesExt)
  );
}

// Every mirrored rule the repo has or could add, removed ones included: the
// pointers of AGENTS.md and the files of all hosts travel together.
function mirrorRules(root, project, hosts) {
  const dirs = [...new Set(hosts.map((h) => h.rulesDir.replace(/\/+$/, "")))];
  const r = spawnSync("git", ["-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...dirs], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Refused("git cannot list the rule directories");
  return r.stdout
    .split("\0")
    .filter((rel) => rel && path.posix.basename(rel).startsWith("mirror-") && isRuleOutput(rel, project, hosts));
}

function paths(root, artifacts, project, hostsFile, out, ...listed) {
  const { hosts } = JSON.parse(fs.readFileSync(hostsFile, "utf8"));
  const result = listed.map((given) => {
    if (given === "" || /[\n\r]/.test(given)) throw new Refused("a listed path is empty or has a line break");
    const full = physical(path.resolve(root, given));
    const rel = path.relative(root, full).split(path.sep).join("/");
    const own = full === artifacts || full.startsWith(artifacts + path.sep);
    // The shared team config goes with any project.
    if (!own && rel !== "harness.config.json" && !isRuleOutput(rel, project, hosts)) {
      throw new Refused(`path ${given} is not in the artifacts dir of project ${project}`);
    }
    return rel;
  });
  if (result.includes("AGENTS.md")) result.push(...mirrorRules(root, project, hosts));
  refuseSecrets(result);
  writeList(out, result);
}

function present(listFile, trackedFile, out) {
  const tracked = readList(trackedFile);
  const known = new Set(tracked);
  const keep = (p) => lstat(p) || known.has(p) || tracked.some((t) => t.startsWith(`${p}/`));
  const all = readList(listFile);
  writeList(out, all.filter(keep));
  process.stdout.write(all.filter((p) => !keep(p)).map((p) => `missing: ${p}`).join("\n"));
}

function untracked(listFile, trackedFile, out) {
  const known = new Set(readList(trackedFile));
  writeList(out, readList(listFile).filter((p) => !known.has(p) && lstat(p)));
}

// "<mode> <object> <stage>\t<path>" entries whose path is a parent directory of a
// new file, or lies under one.
function displaced(newFile, stagesFile, out) {
  const added = readList(newFile);
  const pathOf = (entry) => entry.slice(entry.indexOf("\t") + 1);
  const hit = (p) => added.some((n) => n.startsWith(`${p}/`) || p.startsWith(`${n}/`));
  writeList(out, readList(stagesFile).filter((entry) => hit(pathOf(entry))));
}

// git commit --only cannot take a path that is now a directory. The files in that
// directory replace its entry by themselves.
function committable(listFile, out) {
  const all = readList(listFile);
  const isDir = (p) => Boolean(lstat(p)) && lstat(p).isDirectory();
  writeList(out, all.filter((p) => !(isDir(p) && all.some((q) => q.startsWith(`${p}/`)))));
}

const fold = (p) => p.normalize("NFC").toLowerCase();

// <moves>: git diff --name-status -z of the update. <deleted>: files gone from the
// checkout but not from the index.
function collisions(movesFile, deletedFile) {
  const added = [];
  const kept = new Set();
  const leaving = new Map(); // tracked files the update removes, by folded name
  const moves = readList(movesFile);
  for (let i = 0; i < moves.length; i += 2) {
    const [status, file] = [moves[i], moves[i + 1]];
    if (status === "D") leaving.set(fold(file), [...(leaving.get(fold(file)) || []), file]);
    else kept.add(file);
    if (status === "A") added.push(file);
  }
  // The update would bring these back.
  const found = new Set(readList(deletedFile).filter((p) => kept.has(p)));

  // The file at <p> is one the update removes, maybe under a name that differs
  // only in case. Whether it was edited is for git read-tree to say.
  const leaves = (p, at) =>
    (leaving.get(fold(p)) || []).some((f) => {
      const own = lstat(f);
      return own && own.ino === at.ino && own.dev === at.dev;
    });
  const check = (p) => {
    const at = lstat(p);
    if (!at) return;
    if (at.isDirectory()) fs.readdirSync(p).forEach((name) => check(`${p}/${name}`));
    else if (!leaves(p, at)) found.add(p);
  };
  for (const file of added) {
    check(file);
    for (let dir = path.posix.dirname(file); dir !== "."; dir = path.posix.dirname(dir)) {
      const at = lstat(dir);
      if (at && !at.isDirectory()) check(dir);
    }
  }
  process.stdout.write([...found].join(", "));
}

const commands = { paths, present, secrets: (file) => refuseSecrets(readList(file)), untracked, displaced, committable, collisions };

const [command, ...args] = process.argv.slice(2);
try {
  commands[command](...args);
} catch (err) {
  if (!(err instanceof Refused)) throw err;
  process.stdout.write(err.message);
  process.exitCode = 2;
}
