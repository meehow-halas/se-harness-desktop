#!/usr/bin/env node
"use strict";
// Helper for merge-pr and pr-state: reads `gh pr list --json ...` output on
// stdin and prints `key: value` lines.
//   pr-json.js merge             -> state: open|merged|none, number, url, mergeable
//   pr-json.js state <task>      -> state: open|merged|none, base, url, merged_at, merge_commit, head_commit
//                                   (accepts several lists nested in one array)
//   pr-json.js cut <task> <limit> -> yes when the list is full and lacks the task
//   pr-json.js reached <branch> <base> <since>
//                                 -> yes when <branch> was merged into <base>
//                                    at <since> or later
// Exit 2 on unreadable JSON.

const fs = require("fs");

function readList() {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(0, "utf8") || "[]");
  } catch (e) {
    process.exit(2);
  }
  if (!Array.isArray(list)) process.exit(2);
  return list;
}

function newest(list) {
  return list.slice().sort((a, b) => (b.number || 0) - (a.number || 0))[0];
}

function decide(list) {
  const open = list.filter((p) => p.state === "OPEN");
  if (open.length) return { state: "open", pr: newest(open) };
  const merged = list.filter((p) => p.state === "MERGED");
  if (merged.length) return { state: "merged", pr: newest(merged) };
  return { state: "none" };
}

function headsOf(task) {
  const esc = task.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${esc}(-([2-9]|[1-9][0-9]+))?$`);
}

const mode = process.argv[2];
let lines = [];
if (mode === "merge") {
  const d = decide(readList());
  lines.push(`state: ${d.state}`);
  if (d.pr) {
    lines.push(`number: ${d.pr.number}`);
    lines.push(`url: ${d.pr.url}`);
    lines.push(`mergeable: ${d.pr.mergeable || ""}`);
  }
} else if (mode === "state") {
  const task = process.argv[3] || "";
  const re = headsOf(task);
  const d = decide(readList().flat().filter((p) => re.test(p.headRefName || "")));
  lines.push(`state: ${d.state}`);
  if (d.pr) {
    lines.push(`base: ${d.pr.baseRefName || ""}`);
    lines.push(`url: ${d.pr.url}`);
    if (d.state === "merged") {
      lines.push(`merged_at: ${d.pr.mergedAt || ""}`);
      lines.push(`merge_commit: ${(d.pr.mergeCommit && d.pr.mergeCommit.oid) || ""}`);
      lines.push(`head_commit: ${d.pr.headRefOid || ""}`);
    }
  }
} else if (mode === "cut") {
  const [task, limit] = process.argv.slice(3);
  const all = readList();
  const re = headsOf(task);
  lines.push(all.length >= Number(limit) && !all.some((p) => re.test(p.headRefName || "")) ? "yes" : "no");
} else if (mode === "reached") {
  const [branch, base, since] = process.argv.slice(3);
  const hit = readList().some(
    (p) => p.state === "MERGED" && p.headRefName === branch && p.baseRefName === base && (p.mergedAt || "") >= since
  );
  lines.push(hit ? "yes" : "no");
} else {
  process.exit(64);
}
process.stdout.write(lines.join("\n") + "\n");
