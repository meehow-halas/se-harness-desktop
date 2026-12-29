"use strict";

// The project's own version in every known version file, for set-status.
// A dependency's or a parent's version is never read. parse() returns
// { <property>: <value> } (empty: the file states no version) and throws when
// the file cannot be parsed.

const fs = require("fs");
const path = require("path");

function json(text) {
  const data = JSON.parse(text);
  return data && typeof data.version === "string" ? { version: data.version } : {};
}

function toml(sections) {
  return (text) => {
    const out = {};
    let section = "";
    for (const line of text.split(/\r?\n/)) {
      const head = /^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(#.*)?$/.exec(line);
      if (head) {
        section = head[1];
        continue;
      }
      if (/^\[[\w."' -]+$/.test(line)) throw new Error("unterminated table header");
      const m = sections.includes(section) && /^\s*version\s*=\s*(.*)$/.exec(line);
      if (!m || !/^["']/.test(m[1])) continue; // inherited or not a literal
      const value = /^(["'])([^"']*)\1\s*(#.*)?$/.exec(m[1]);
      if (!value) throw new Error("unterminated string");
      out[`${section}.version`] = value[2];
    }
    return out;
  };
}

// Text of every element, with its path from the root.
function xmlElements(text) {
  const source = text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, c) => c.replace(/&/g, "&amp;").replace(/</g, "&lt;"))
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "");
  if (source.includes("<!--")) throw new Error("unterminated comment");
  const token = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|(<)|([^<]+)/g;
  const stack = [];
  const done = [];
  let m;
  while ((m = token.exec(source))) {
    const [, closing, name, , selfClosing, stray, chars] = m;
    if (stray) throw new Error("bad markup");
    if (chars !== undefined) {
      if (stack.length) stack[stack.length - 1].text += chars;
      else if (chars.replace(/^﻿/, "").trim()) throw new Error("text outside the root element");
      continue;
    }
    if (closing) {
      const open = stack.pop();
      if (!open || open.name !== name) throw new Error(`mismatched </${name}>`);
      done.push({ path: [...stack.map((e) => e.name), name], text: open.text.trim() });
    } else if (!selfClosing) {
      stack.push({ name, text: "" });
    }
  }
  if (stack.length || !done.length) throw new Error("unclosed element");
  return done;
}

function collect(out, name, value) {
  out[name] = name in out ? `${out[name]}, ${value}` : value;
}

const DOTNET = ["Version", "VersionPrefix", "AssemblyVersion", "FileVersion"];

function msbuild(text) {
  const out = {};
  for (const el of xmlElements(text)) {
    const [parent, name] = el.path.slice(-2);
    if (parent === "PropertyGroup" && DOTNET.includes(name)) collect(out, name, el.text);
  }
  return out;
}

function pom(text) {
  const out = {};
  for (const el of xmlElements(text)) {
    if (el.path.join("/") === "project/version") out.version = el.text;
  }
  return out;
}

// A literal `version` at the top level or in allprojects / subprojects.
function gradle(text) {
  const out = {};
  const blocks = [];
  const source = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  for (const line of source.split(/\r?\n/)) {
    if (blocks.every((b) => b === "allprojects" || b === "subprojects")) {
      const m = /^\s*(?:project\.)?version(?:\s*=\s*|\s+)(["'])([^"']*)\1\s*;?\s*$/.exec(line);
      if (m) collect(out, "version", m[2]);
    }
    const bare = line.replace(/(["'])(?:\\.|(?!\1).)*\1/g, "");
    for (const [, name, brace] of bare.matchAll(/(\w*)[^\w{}]*([{}])/g)) {
      if (brace === "{") blocks.push(name);
      else if (!blocks.length) throw new Error("unbalanced braces");
      else blocks.pop();
    }
  }
  if (blocks.length) throw new Error("unbalanced braces");
  return out;
}

function properties(text) {
  const m = /^[ \t]*version[ \t]*[=:][ \t]*(.*)$/m.exec(text);
  return m ? { version: m[1].trim() } : {};
}

function pubspec(text) {
  const m = /^version:[ \t]*(.*)$/m.exec(text);
  if (!m) return {};
  const value = /^(?:(["'])(.*?)\1|([^"'#\s]\S*))?\s*(#.*)?$/.exec(m[1].trim());
  if (!value) throw new Error("unreadable version line");
  const version = value[2] !== undefined ? value[2] : value[3];
  return version ? { version } : {};
}

function plain(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 || text.includes("\0")) throw new Error("not a single version line");
  return lines.length ? { version: lines[0] } : {};
}

// Every known version file, by file name. The one place that lists them.
const KNOWN = [
  [/^(package|composer)\.json$/, json],
  [/^pyproject\.toml$/, toml(["project", "tool.poetry"])],
  [/^Cargo\.toml$/, toml(["package", "workspace.package"])],
  [/\.(cs|fs|vb)proj$/, msbuild],
  [/^Directory\.Build\.props$/, msbuild],
  [/^pom\.xml$/, pom],
  [/^build\.gradle(\.kts)?$/, gradle],
  [/^gradle\.properties$/, properties],
  [/^pubspec\.yaml$/, pubspec],
  [/^VERSION$/, plain],
];

function parserFor(rel) {
  const name = path.posix.basename(rel);
  const hit = KNOWN.find(([pattern]) => pattern.test(name));
  return hit ? hit[1] : null;
}

// Dependencies and build output, skipped when git cannot say what is tracked.
const SKIPPED = new Set([
  ".git", ".seh", "node_modules", "vendor", "dist", "build", "out", "target", "bin", "obj",
  ".venv", "venv", "__pycache__", ".gradle", ".next", "coverage",
]);

function walk(root, rel = "", found = []) {
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const at = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name)) walk(root, at, found);
    } else if (entry.isFile()) {
      found.push(at);
    }
  }
  return found;
}

// versions: path -> properties for each file that states one.
function scan(files, read) {
  const versions = {};
  const notes = [];
  let known = 0;
  for (const rel of files) {
    const parse = parserFor(rel);
    if (!parse || rel.split("/").some((part) => part === ".seh" || part === "node_modules")) continue;
    known += 1;
    const text = read(rel);
    if (text === null) continue;
    try {
      const found = parse(text);
      if (Object.keys(found).length) versions[rel] = found;
    } catch {
      notes.push(`could not parse ${rel}; its version is not checked`);
    }
  }
  if (!known) notes.push("no known version file; the version is not checked");
  return { versions, notes };
}

module.exports = { SKIPPED, parserFor, scan, walk };
