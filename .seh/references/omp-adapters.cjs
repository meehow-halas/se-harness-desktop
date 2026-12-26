"use strict";

// OMP format adapters for /<prefix>setit. CommonJS on purpose: the file is
// copied to .seh/references/ inside a project whose package.json may say
// "type": "module", and a .cjs file is unaffected by that.
//
//   node .seh/references/omp-adapters.cjs agent <agent.md> --model <value>
//   node .seh/references/omp-adapters.cjs settings <.omp/settings.json> --prefix <p> [--old-prefix <q>]
//   node .seh/references/omp-adapters.cjs agent-command <agent.md> [--target <command.md>]
//
// agent prints the OMP agent file. settings prints the merged
// .omp/settings.json (the caller writes it). agent-command prints the command
// file that launches that agent; with --target it refuses a file seh did not
// write. Bad input prints `BLOCKED:` on
// stderr and exits 1; nothing is written by this file.

const fs = require("fs");

// Claude-style tool names in the seh templates -> OMP built-in tool names
// (`omp --help`, "Built-in Tools", omp 19.4.0). WebFetch has no OMP tool of its
// own: `read` reads URLs, so it maps to `read` and the list is deduplicated.
const TOOL_MAP = {
  Read: "read",
  Glob: "glob",
  Grep: "grep",
  Bash: "bash",
  Write: "write",
  Edit: "edit",
  WebSearch: "web_search",
  WebFetch: "read",
};

// Skills seh generates into `.omp/skills` (names without prefix).
const SKILL_NAMES = [
  "setit",
  "planit",
  "designit",
  "doit",
  "checkit",
  "runit",
  "shipit",
  "scopeit",
  "grillit",
  "learnthelesson",
  "testit",
  "startit",
  "moveit",
];

// Aliases OMP creates for the same skill when it also reads `.claude/skills`
// and `.agents/skills`. Suppressed through `skills.ignoredSkills`.
const ALIAS_ROOTS = ["claude", "agents"];

// Earlier skill names: aliases seh wrote for them are removed on merge.
const PREVIOUS_SKILL_NAMES = ["setit-se"];

// Start of the line that marks a command file as seh's; the rest holds the prefix.
const AGENT_COMMAND_MARK = "Host: `omp` (agent command written by ";

function blocked(message) {
  const err = new Error(message);
  err.blocked = true;
  return err;
}

function splitFrontmatter(md) {
  const text = md.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) throw blocked("agent file has no YAML frontmatter");
  const fields = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim();
    if (
      v.length >= 2 &&
      ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'"))
    ) {
      v = v.slice(1, -1);
    }
    fields[kv[1]] = v;
  }
  return { fields, body: m[2] };
}

// Double-quoted YAML scalar: valid for any text, including colons and quotes.
function yamlString(value) {
  return JSON.stringify(String(value));
}

function mapTools(list) {
  const out = [];
  for (const raw of list) {
    const name = raw.trim();
    if (name === "") continue;
    const mapped = Object.prototype.hasOwnProperty.call(TOOL_MAP, name) ? TOOL_MAP[name] : null;
    if (!mapped) throw blocked(`agent tool ${name} has no OMP tool name`);
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}

function agentToMd(md, opts = {}) {
  const model = typeof opts.model === "string" ? opts.model.trim() : "";
  if (model === "") throw blocked("agent needs --model (non-empty)");
  const { fields, body } = splitFrontmatter(md);
  if (!fields.name) throw blocked("agent frontmatter has no name");
  if (!fields.description) throw blocked("agent frontmatter has no description");
  const tools = fields.tools ? mapTools(fields.tools.split(",")) : [];
  const lines = [
    "---",
    `name: ${fields.name}`,
    `description: ${yamlString(fields.description)}`,
    `model: ${yamlString(model)}`,
  ];
  if (tools.length > 0) lines.push(`tools: ${tools.join(", ")}`);
  lines.push("---");
  let out = lines.join("\n") + "\n" + body;
  if (!out.endsWith("\n")) out += "\n";
  return out;
}

function agentCommandToMd(md) {
  const { fields } = splitFrontmatter(md);
  if (!fields.name) throw blocked("agent frontmatter has no name");
  if (!fields.description) throw blocked("agent frontmatter has no description");
  return [
    "---",
    `description: ${yamlString(fields.description)}`,
    "---",
    "",
    `Launch the agent \`${fields.name}\` with the task tool, once, and pass it the user's text below unchanged as its task. Do not do the work in this session. When it finishes, relay its report. If the text is empty, ask the user for the task and launch nothing.`,
    "",
    `${AGENT_COMMAND_MARK}/_setit).`,
    "",
    "Task from the user (may be empty): $ARGUMENTS",
    "",
  ].join("\n");
}

function aliasesFor(prefix, names = SKILL_NAMES) {
  const out = [];
  for (const root of ALIAS_ROOTS) {
    for (const name of names) out.push(`${root}/${prefix}${name}`);
  }
  return out;
}

// Returns the merged settings as JSON text (2-space indent, trailing newline).
// `current` is the file text, or null when the file does not exist.
function mergeSettings(current, prefix, oldPrefix) {
  let data = {};
  if (current !== null) {
    try {
      data = JSON.parse(current);
    } catch {
      throw blocked("invalid JSON in settings file");
    }
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw blocked("settings file must be a JSON object");
  }
  if (data.skills === undefined) data.skills = {};
  if (data.skills === null || typeof data.skills !== "object" || Array.isArray(data.skills)) {
    throw blocked("settings key skills must be an object");
  }
  if (data.skills.ignoredSkills === undefined) data.skills.ignoredSkills = [];
  const list = data.skills.ignoredSkills;
  if (!Array.isArray(list)) throw blocked("skills.ignoredSkills must be an array");

  const drop = new Set();
  if (oldPrefix !== undefined && oldPrefix !== prefix) {
    for (const alias of aliasesFor(oldPrefix)) drop.add(alias);
  }
  for (const p of [prefix, oldPrefix]) {
    if (p === undefined) continue;
    for (const alias of aliasesFor(p, PREVIOUS_SKILL_NAMES)) drop.add(alias);
  }
  const wanted = new Set(aliasesFor(prefix));
  const seen = new Set();
  const next = [];
  for (const entry of list) {
    if (drop.has(entry)) continue;
    // Our aliases appear once; user entries and other values pass through as written.
    if (wanted.has(entry)) {
      if (seen.has(entry)) continue;
      seen.add(entry);
    }
    next.push(entry);
  }
  for (const alias of wanted) {
    if (!seen.has(alias)) next.push(alias);
  }
  data.skills.ignoredSkills = next;
  return JSON.stringify(data, null, 2) + "\n";
}

function main(argv) {
  const [cmd, file, ...rest] = argv;
  if (cmd === "agent") {
    const mi = rest.indexOf("--model");
    const model = mi !== -1 ? rest[mi + 1] : undefined;
    if (!file) throw blocked("agent needs a template path");
    if (model === undefined) throw blocked("agent needs --model (non-empty)");
    process.stdout.write(agentToMd(fs.readFileSync(file, "utf8"), { model }));
    return;
  }
  if (cmd === "settings") {
    if (!file) throw blocked("settings needs a settings path");
    const pi = rest.indexOf("--prefix");
    if (pi === -1 || rest[pi + 1] === undefined) throw blocked("settings needs --prefix");
    const prefix = rest[pi + 1];
    const oi = rest.indexOf("--old-prefix");
    const oldPrefix = oi !== -1 ? rest[oi + 1] : undefined;
    const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    process.stdout.write(mergeSettings(current, prefix, oldPrefix));
    return;
  }
  if (cmd === "agent-command") {
    if (!file) throw blocked("agent-command needs a template path");
    const ti = rest.indexOf("--target");
    if (ti !== -1) {
      const target = rest[ti + 1];
      if (!target) throw blocked("agent-command --target needs a path");
      if (fs.existsSync(target)) {
        const lines = fs.readFileSync(target, "utf8").split("\n");
        if (!lines.some((line) => line.startsWith(AGENT_COMMAND_MARK))) {
          throw blocked(`${target} is not a seh agent command`);
        }
      }
    }
    process.stdout.write(agentCommandToMd(fs.readFileSync(file, "utf8")));
    return;
  }
  process.stderr.write("usage: omp-adapters.cjs agent <template.md> --model <value> | settings <file> --prefix <p> [--old-prefix <q>] | agent-command <template.md> [--target <file>]\n");
  process.exit(2);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write("BLOCKED: " + err.message + "\n");
    process.exit(1);
  }
}

module.exports = { agentToMd, agentCommandToMd, mergeSettings, aliasesFor, TOOL_MAP, SKILL_NAMES };
