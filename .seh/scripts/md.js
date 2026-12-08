"use strict";

// Markdown <-> Jira ADF and Azure DevOps HTML for jira-json.js / ado-json.js.
// Spec and prompt travel as native structure; anything not recognised stays
// as text. Markdown, ADF and HTML all pass through one block list:
//   {type: "paragraph"|"heading", inline}   {type: "code", lang, text}
//   {type: "list", ordered, start, items: [{checked, blocks}]}
//   {type: "table", rows: [[inline]]}   {type: "quote", blocks}   {type: "rule"}
// inline: runs {text, strong?, em?, code?, href?}; a line break is "\n".

const FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*))?$/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(?:\s+(.*))?$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;
const FRONTMATTER = /^---\n(?:[\s\S]*\n)?---$/;
const BOXES = { "☐": false, "☑": true, "☒": true };

function splitLines(text) {
  return String(text).replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
}

function openFence(line) {
  const m = FENCE.exec(line);
  if (!m || (m[2][0] === "`" && m[3].includes("`"))) {
    return null;
  }
  return { indent: m[1].length, mark: m[2], info: m[3].trim() };
}

function closesFence(line, fence) {
  const t = line.trim();
  return t.length >= fence.mark.length && t === fence.mark[0].repeat(t.length);
}

function isSeparator(line) {
  const t = line.replace(/^(\s*>)+/, "").trim();
  return t.includes("|") && SEPARATOR.test(t);
}

// A markdown table: a separator line outside code fences.
function hasTable(text) {
  let fence = null;
  for (const line of splitLines(text)) {
    if (fence) {
      if (closesFence(line, fence)) {
        fence = null;
      }
      continue;
    }
    fence = openFence(line);
    if (!fence && isSeparator(line)) {
      return true;
    }
  }
  return false;
}

// ---------- markdown -> blocks ----------

function codeSpanEnd(s, i) {
  const open = /^`+/.exec(s.slice(i))[0];
  const re = /`+/g;
  re.lastIndex = i + open.length;
  let m;
  while ((m = re.exec(s))) {
    if (m[0].length === open.length) {
      return { open: open.length, close: m.index };
    }
  }
  return { open: open.length, close: -1 };
}

function closingDelimiter(s, from, delim) {
  const c = delim[0];
  const n = delim.length;
  const double = delim === "**";
  for (let j = from; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "`") {
      const span = codeSpanEnd(s, j);
      j = (span.close === -1 ? j : span.close) + span.open - 1;
      continue;
    }
    if (s[j] !== c) {
      continue;
    }
    let length = 1;
    while (s[j + length] === c) {
      length++;
    }
    // In "**a *b***" the run closes the inner pair first.
    const nested = length === 3 && n < 3 && s.slice(from, j).includes(c.repeat(3 - n));
    const at = nested ? j + 3 - n : j;
    const before = s[j - 1];
    const after = s[j + length] || "";
    const fits = (length === n || nested) && j > from && !/\s/.test(before);
    // Bold may end inside a word; "/**" belongs to a glob.
    if (fits && (double ? before !== "/" : !/[\p{L}\p{N}]/u.test(after))) {
      return at;
    }
    j += length - 1;
  }
  return -1;
}

// May a run of * or _ at i open emphasis? Globs and identifiers stay text.
function opensAt(s, i, delim) {
  const before = s[i - 1] || "";
  const after = s[i + delim.length] || "";
  if (delim.length > 3 || !after || /\s/.test(after)) {
    return false;
  }
  if (delim === "**") {
    return before !== "/" && after !== "/" && !(/\d/.test(before) && /\d/.test(after));
  }
  return !before || /[\s([{"'\u2014\u2013\u201e\u201c\u2018\u00ab:,;)\]-]/.test(before);
}

function parseInline(s, marks = {}) {
  const runs = [];
  let plain = "";
  const flush = () => {
    if (plain) {
      runs.push({ ...marks, text: plain });
      plain = "";
    }
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length) {
      plain += s.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (c === "`") {
      const span = codeSpanEnd(s, i);
      if (span.close === -1 || s.slice(i, span.close).includes("\n")) {
        plain += s.slice(i, i + span.open);
        i += span.open;
        continue;
      }
      let code = s.slice(i + span.open, span.close);
      if (/^ .*[^ ].* $/.test(code)) {
        code = code.slice(1, -1);
      }
      flush();
      runs.push({ ...marks, code: true, text: code });
      i = span.close + span.open;
      continue;
    }
    if (c === "[" && s[i - 1] !== "!") {
      const m = /^\[((?:[^[\]]|\[[^\]]*\])+)\]\(((?:https?:\/\/|mailto:)(?:[^()\s]|\([^()\s]*\))*)\)/i.exec(s.slice(i));
      if (m) {
        flush();
        runs.push(...parseInline(m[1], { ...marks, href: m[2] }));
        i += m[0].length;
        continue;
      }
    }
    if (c === "*" || c === "_") {
      let n = 1;
      while (s[i + n] === c) {
        n++;
      }
      const delim = s.slice(i, i + n);
      const j = opensAt(s, i, delim) ? closingDelimiter(s, i + n, delim) : -1;
      const inner = j === -1 ? "" : s.slice(i + n, j);
      // __init__ is a name, not bold.
      if (j !== -1 && !(c === "_" && n > 1 && !/\s/.test(inner))) {
        flush();
        const next = { ...marks };
        if (n >= 2) {
          next.strong = true;
        }
        if (n % 2 === 1) {
          next.em = true;
        }
        runs.push(...parseInline(inner, next));
        i = j + n;
        continue;
      }
      plain += delim;
      i += n;
      continue;
    }
    plain += c;
    i++;
  }
  flush();
  return runs;
}

// Emphasis may span the lines of a paragraph; each break is its own run.
function inlineLines(lines) {
  return parseInline(lines.join("\n")).flatMap((run) =>
    run.text
      .split("\n")
      .flatMap((text, i) => (i ? [{ text: "\n" }, { ...run, text }] : [{ ...run, text }]))
      .filter((r) => r.text)
  );
}

function splitCells(line) {
  const cells = [];
  let cell = "";
  let tick = 0;
  const t = line.trim();
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "\\" && t[i + 1] === "|") {
      cell += "|";
      i++;
    } else if (t[i] === "`") {
      const run = /^`+/.exec(t.slice(i))[0];
      if (!tick && codeSpanEnd(t, i).close !== -1) {
        tick = run.length;
      } else if (tick === run.length) {
        tick = 0;
      }
      cell += run;
      i += run.length - 1;
    } else if (t[i] === "|" && !tick) {
      cells.push(cell);
      cell = "";
    } else {
      cell += t[i];
    }
  }
  cells.push(cell);
  if (t.startsWith("|")) {
    cells.shift();
  }
  if (cells.length && !cells[cells.length - 1].trim() && t.endsWith("|")) {
    cells.pop();
  }
  return cells.map((c) => c.trim());
}

function startsTable(lines, i) {
  return lines[i].includes("|") && !isSeparator(lines[i]) && i + 1 < lines.length && isSeparator(lines[i + 1]);
}

function listItem(line) {
  return RULE.test(line) ? null : ITEM.exec(line);
}

function interrupts(lines, i) {
  const line = lines[i];
  const item = listItem(line);
  return (
    !line.trim() ||
    Boolean(openFence(line)) ||
    HEADING.test(line) ||
    startsTable(lines, i) ||
    // As in CommonMark, only "1." may start a list in the middle of text.
    Boolean(item && (!/\d/.test(item[2]) || parseInt(item[2], 10) === 1))
  );
}

function indentOf(line) {
  return line.length - line.trimStart().length;
}

function parseList(lines, start) {
  const first = listItem(lines[start]);
  const base = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items = [];
  let i = start;
  while (i < lines.length) {
    let next = i;
    while (next < lines.length && !lines[next].trim()) {
      next++;
    }
    const m = next < lines.length ? listItem(lines[next]) : null;
    if (!m || m[1].length > base + 1 || m[1].length < base || /\d/.test(m[2]) !== ordered) {
      break;
    }
    i = next + 1;
    let text = m[3] || "";
    let checked = null;
    const box = /^\[([ xX])\](?:\s+|$)/.exec(text);
    if (box) {
      checked = box[1] !== " ";
      text = text.slice(box[0].length);
    }
    const head = [];
    const rest = [];
    let fence = openFence(text);
    if (fence) {
      // "- ```": the item starts with a code block.
      rest.push(" ".repeat(lines[next].length - text.length) + text);
    } else {
      head.push(text);
      while (i < lines.length && indentOf(lines[i]) > base && !interrupts(lines, i) && !listItem(lines[i])) {
        head.push(lines[i].trim());
        i++;
      }
    }
    while (i < lines.length) {
      const line = lines[i];
      if (fence) {
        if (line.trim() && indentOf(line) <= base) {
          break;
        }
        if (closesFence(line, fence)) {
          fence = null;
        }
      } else if (!line.trim()) {
        let k = i;
        while (k < lines.length && !lines[k].trim()) {
          k++;
        }
        if (k === lines.length || indentOf(lines[k]) <= base + 1) {
          break;
        }
      } else if (indentOf(line) <= base + (listItem(line) ? 1 : 0) || startsTable(lines, i)) {
        break;
      } else {
        fence = openFence(line);
      }
      rest.push(line);
      i++;
    }
    const cut = Math.min(...rest.filter((l) => l.trim()).map(indentOf));
    items.push({
      checked,
      blocks: [
        { type: "paragraph", inline: inlineLines(head) },
        ...parseBlocks(rest.map((l) => l.slice(cut)), true),
      ],
    });
  }
  const list = { type: "list", ordered, start: ordered ? parseInt(first[2], 10) : 1, items };
  return { list, end: i };
}

function parseBlocks(lines, inItem = false) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = openFence(line);
    if (fence) {
      const body = [];
      const strip = new RegExp(`^\\s{0,${fence.indent}}`);
      for (i++; i < lines.length && !closesFence(lines[i], fence); i++) {
        body.push(lines[i].replace(strip, ""));
      }
      i++;
      blocks.push({ type: "code", lang: fence.info, text: body.join("\n") });
      continue;
    }
    // Headings and tables are not allowed inside a list item.
    const heading = !inItem && HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, inline: parseInline((heading[2] || "").trim()) });
      i++;
      continue;
    }
    if (!inItem && startsTable(lines, i)) {
      const rows = [splitCells(line)];
      for (i += 2; i < lines.length && lines[i].includes("|") && !openFence(lines[i]); i++) {
        rows.push(splitCells(lines[i]));
      }
      const width = Math.max(1, ...rows.map((r) => r.length));
      blocks.push({
        type: "table",
        rows: rows.map((r) => Array.from({ length: width }, (_, k) => parseInline(r[k] || ""))),
      });
      continue;
    }
    if (listItem(line)) {
      const { list, end } = parseList(lines, i);
      blocks.push(list);
      i = end;
      continue;
    }
    const para = [line];
    for (i++; i < lines.length && !interrupts(lines, i); i++) {
      para.push(lines[i]);
    }
    blocks.push({ type: "paragraph", inline: inlineLines(para) });
  }
  return blocks;
}

function parseMarkdown(text) {
  const lines = splitLines(text);
  const blocks = [];
  let from = 0;
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    if (end !== -1) {
      blocks.push({ type: "code", lang: "yaml", text: lines.slice(0, end + 1).join("\n") });
      from = end + 1;
    }
  }
  blocks.push(...parseBlocks(lines.slice(from)));
  return blocks;
}

// ---------- blocks -> markdown ----------

function codeSpan(text) {
  const runs = text.match(/`+/g) || [];
  let mark = "`";
  while (runs.includes(mark)) {
    mark += "`";
  }
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${mark}${pad}${text.replace(/\n/g, " ")}${pad}${mark}`;
}

function wrapLines(text, before, after) {
  return text
    .split("\n")
    .map((line) => {
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
      return core ? `${lead}${before}${core}${after}${trail}` : line;
    })
    .join("\n");
}

function inlineMd(runs, marks = ["href", "strong", "em", "code"]) {
  const [mark, ...rest] = marks;
  if (!mark) {
    return runs.map((r) => r.text).join("");
  }
  let out = "";
  for (let i = 0; i < runs.length; ) {
    const value = runs[i][mark];
    let j = i + 1;
    while (j < runs.length && runs[j][mark] === value) {
      j++;
    }
    const group = runs.slice(i, j);
    const inner = inlineMd(group, rest);
    if (!value) {
      out += inner;
    } else if (mark === "code") {
      out += codeSpan(inner);
    } else if (mark === "href") {
      // A bare URL stays bare.
      out += inner === value ? inner : wrapLines(inner, "[", `](${value})`);
    } else {
      const delim = mark === "strong" ? "**" : "*";
      out += wrapLines(inner, delim, delim);
    }
    i = j;
  }
  return out;
}

function indent(text, width) {
  const pad = " ".repeat(width);
  return text
    .split("\n")
    .map((l) => (l ? pad + l : l))
    .join("\n");
}

function listMd(block) {
  return block.items
    .map((item, n) => {
      const marker = block.ordered ? `${block.start + n}. ` : "- ";
      const box = item.checked === null ? "" : item.checked ? "[x] " : "[ ] ";
      let blocks = item.blocks;
      if (blocks[1] && blocks[1].type === "code" && blocks[0].type === "paragraph" && !blocks[0].inline.length) {
        blocks = blocks.slice(1);
      }
      const [head, ...rest] = blocks;
      const onMarker = head && (head.type === "paragraph" || (head.type === "code" && !box));
      const first = onMarker ? blockMd(head) : "";
      let out = `${marker}${box}${indent(first, marker.length).trimStart()}`.trimEnd();
      for (const b of head && !onMarker ? blocks : rest) {
        const md = blockMd(b);
        if (md) {
          out += `${b.type === "list" ? "\n" : "\n\n"}${indent(md, marker.length)}`;
        }
      }
      return out;
    })
    .join("\n");
}

function blockMd(b) {
  if (b.type === "paragraph") {
    return inlineMd(b.inline);
  }
  if (b.type === "heading") {
    return `${"#".repeat(b.level)} ${inlineMd(b.inline).replace(/\n/g, " ")}`.trimEnd();
  }
  if (b.type === "code") {
    const runs = b.text.match(/^\s*`{3,}/gm) || [];
    const mark = "`".repeat(Math.max(3, ...runs.map((r) => r.trim().length + 1)));
    return `${mark}${b.lang}\n${b.text ? `${b.text}\n` : ""}${mark}`;
  }
  if (b.type === "list") {
    return listMd(b);
  }
  if (b.type === "table") {
    const width = Math.max(1, ...b.rows.map((r) => r.length));
    const row = (cells) =>
      `| ${Array.from({ length: width }, (_, k) =>
        inlineMd(cells[k] || [])
          .replace(/\n/g, " ")
          .replace(/\|/g, "\\|")
      ).join(" | ")} |`;
    const [head = [], ...body] = b.rows;
    return [row(head), `|${"---|".repeat(width)}`, ...body.map(row)].join("\n");
  }
  if (b.type === "quote") {
    return joinBlocks(b.blocks)
      .split("\n")
      .map((l) => `> ${l}`.trimEnd())
      .join("\n");
  }
  return "---";
}

function joinBlocks(blocks) {
  return blocks.map(blockMd).filter(Boolean).join("\n\n");
}

// The frontmatter travels as a leading code block and comes back bare.
function documentMd(blocks) {
  const head = blocks[0];
  return head && head.type === "code" && FRONTMATTER.test(head.text)
    ? [head.text, ...blocks.slice(1).map(blockMd)]
    : blocks.map(blockMd);
}

// ---------- ADF ----------

function textParagraph(text) {
  return { type: "paragraph", content: text ? [{ type: "text", text }] : [] };
}

// Plain text -> one paragraph per line (log entries and comments).
function plainAdf(text) {
  return { type: "doc", version: 1, content: splitLines(text).map(textParagraph) };
}

function adfInline(runs) {
  const out = [];
  for (const r of runs) {
    if (r.text === "\n") {
      out.push({ type: "hardBreak" });
      continue;
    }
    if (!r.text) {
      continue;
    }
    // ADF allows the code mark together with a link only.
    const marks = [];
    if (r.code) {
      marks.push({ type: "code" });
    } else {
      if (r.strong) {
        marks.push({ type: "strong" });
      }
      if (r.em) {
        marks.push({ type: "em" });
      }
    }
    if (r.href) {
      marks.push({ type: "link", attrs: { href: r.href } });
    }
    out.push(marks.length ? { type: "text", text: r.text, marks } : { type: "text", text: r.text });
  }
  return out;
}

// Checkboxes are drawn as characters: they fit any list and nest anywhere.
function withBox(item) {
  if (item.checked === null) {
    return item.blocks;
  }
  const [head, ...rest] = item.blocks;
  const box = item.checked ? "☑" : "☐";
  const lead = { text: head.inline.length ? `${box} ` : box };
  return [{ ...head, inline: [lead, ...head.inline] }, ...rest];
}

function adfBlock(b) {
  if (b.type === "heading") {
    return { type: "heading", attrs: { level: b.level }, content: adfInline(b.inline) };
  }
  if (b.type === "code") {
    const node = { type: "codeBlock", content: b.text ? [{ type: "text", text: b.text }] : [] };
    if (b.lang) {
      node.attrs = { language: b.lang };
    }
    return node;
  }
  if (b.type === "list") {
    const node = {
      type: b.ordered ? "orderedList" : "bulletList",
      content: b.items.map((item) => ({ type: "listItem", content: withBox(item).map(adfBlock) })),
    };
    if (b.ordered && b.start !== 1) {
      node.attrs = { order: b.start };
    }
    return node;
  }
  if (b.type === "table") {
    return {
      type: "table",
      content: b.rows.map((cells, n) => ({
        type: "tableRow",
        content: cells.map((cell) => ({
          type: n ? "tableCell" : "tableHeader",
          content: [{ type: "paragraph", content: adfInline(cell) }],
        })),
      })),
    };
  }
  return { type: "paragraph", content: adfInline(b.inline) };
}

function markdownToAdf(text) {
  const content = [];
  for (const b of parseMarkdown(text)) {
    const prev = content[content.length - 1];
    // An empty paragraph keeps the blank line between two paragraphs.
    if (b.type === "paragraph" && prev && prev.type === "paragraph") {
      content.push(textParagraph(""));
    }
    content.push(adfBlock(b));
  }
  return { type: "doc", version: 1, content: content.length ? content : [textParagraph("")] };
}

const ADF_INLINE = new Set(["text", "hardBreak", "mention", "emoji", "inlineCard", "status", "date"]);

function adfRuns(nodes) {
  const runs = [];
  for (const n of nodes || []) {
    if (!n || typeof n !== "object") {
      continue;
    }
    const attrs = n.attrs || {};
    if (n.type === "text") {
      const run = { text: n.text || "" };
      for (const m of n.marks || []) {
        if (m.type === "strong" || m.type === "em" || m.type === "code") {
          run[m.type] = true;
        } else if (m.type === "link" && m.attrs && m.attrs.href) {
          run.href = m.attrs.href;
        }
      }
      runs.push(run);
    } else if (n.type === "hardBreak") {
      runs.push({ text: "\n" });
    } else if (n.content) {
      runs.push(...adfRuns(n.content));
    } else {
      const date = n.type === "date" && new Date(Number(attrs.timestamp));
      const text =
        date && !Number.isNaN(date.getTime())
          ? date.toISOString().slice(0, 10)
          : attrs.text || attrs.shortName || attrs.url || attrs.timestamp;
      if (text) {
        runs.push({ text: String(text) });
      }
    }
  }
  return runs;
}

function cellRuns(blocks) {
  const runs = [];
  const add = (list) => {
    if (list.length) {
      if (runs.length) {
        runs.push({ text: " " });
      }
      runs.push(...list);
    }
  };
  for (const b of blocks) {
    if (b.inline) {
      add(b.inline);
    } else if (b.type === "code") {
      add([{ text: b.text, code: true }]);
    } else if (b.type === "list") {
      b.items.forEach((item) => add(cellRuns(item.blocks)));
    } else if (b.type === "table") {
      b.rows.forEach((row) => row.forEach(add));
    } else if (b.blocks) {
      add(cellRuns(b.blocks));
    }
  }
  return runs;
}

function unboxed(blocks) {
  const [head, ...rest] = blocks;
  const run = head && head.type === "paragraph" && head.inline[0];
  const m = run && /^([☐☑☒])(?:\s+|$)/.exec(run.text);
  if (!m) {
    return { checked: null, blocks };
  }
  const inline = [{ ...run, text: run.text.slice(m[0].length) }, ...head.inline.slice(1)].filter((r) => r.text);
  return { checked: BOXES[m[1]], blocks: [{ ...head, inline }, ...rest] };
}

function adfBlocks(nodes) {
  const blocks = [];
  let loose = [];
  const flush = () => {
    if (loose.length) {
      blocks.push({ type: "paragraph", inline: adfRuns(loose) });
      loose = [];
    }
  };
  for (const n of nodes || []) {
    if (!n || typeof n !== "object") {
      continue;
    }
    if (ADF_INLINE.has(n.type)) {
      loose.push(n);
      continue;
    }
    flush();
    const attrs = n.attrs || {};
    const kids = Array.isArray(n.content) ? n.content : [];
    if (n.type === "paragraph") {
      blocks.push({ type: "paragraph", inline: adfRuns(kids) });
    } else if (n.type === "heading") {
      blocks.push({ type: "heading", level: attrs.level || 1, inline: adfRuns(kids) });
    } else if (n.type === "codeBlock") {
      const text = adfRuns(kids)
        .map((r) => r.text)
        .join("");
      blocks.push({ type: "code", lang: attrs.language || "", text });
    } else if (n.type === "bulletList" || n.type === "orderedList") {
      blocks.push({
        type: "list",
        ordered: n.type === "orderedList",
        start: attrs.order === undefined ? 1 : attrs.order,
        items: kids.map((item) => unboxed(adfBlocks(item.content))),
      });
    } else if (n.type === "taskList") {
      const items = [];
      for (const item of kids) {
        if (item.type === "taskList" && items.length) {
          items[items.length - 1].blocks.push(...adfBlocks([item]));
        } else {
          items.push({
            checked: Boolean(item.attrs && item.attrs.state === "DONE"),
            blocks: [{ type: "paragraph", inline: adfRuns(item.content) }],
          });
        }
      }
      blocks.push({ type: "list", ordered: false, start: 1, items });
    } else if (n.type === "table") {
      blocks.push({
        type: "table",
        rows: kids.map((row) => (row.content || []).map((cell) => cellRuns(adfBlocks(cell.content)))),
      });
    } else if (n.type === "blockquote") {
      blocks.push({ type: "quote", blocks: adfBlocks(kids) });
    } else if (n.type === "rule") {
      blocks.push({ type: "rule" });
    } else {
      if (attrs.title) {
        blocks.push({ type: "paragraph", inline: [{ text: attrs.title }] });
      }
      if (kids.length) {
        blocks.push(...adfBlocks(kids));
      } else if (attrs.text || attrs.url || attrs.alt) {
        blocks.push({ type: "paragraph", inline: [{ text: attrs.text || attrs.url || attrs.alt }] });
      }
    }
  }
  flush();
  return blocks;
}

// Adjacent paragraphs are lines (plain-text content reads back unchanged);
// other blocks are separated by a blank line.
function adfToMarkdown(node) {
  if (node == null || typeof node !== "object") {
    return typeof node === "string" ? node : "";
  }
  const all = adfBlocks(node.type === "doc" ? node.content : [node]);
  const empty = (b) => b.type === "paragraph" && !b.inline.length;
  const nextTo = (i, step) => {
    let k = i + step;
    while (all[k] && empty(all[k])) {
      k += step;
    }
    return all[k];
  };
  const blocks = all.filter(
    (b, i) => !empty(b) || [nextTo(i, -1), nextTo(i, 1)].every((n) => !n || n.type === "paragraph")
  );
  const parts = documentMd(blocks);
  return parts.reduce((out, part, i) => {
    if (!i) {
      return part;
    }
    const lines = blocks[i - 1].type === "paragraph" && blocks[i].type === "paragraph";
    return `${out}${lines ? "\n" : "\n\n"}${part}`;
  }, "");
}

// ---------- HTML ----------

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Plain text -> minimal HTML: <p> per blank-line paragraph, <br> per newline.
function plainHtml(text) {
  const t = text.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  if (!t.trim()) {
    return "";
  }
  return t
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function htmlInline(runs) {
  return runs
    .map((r) => {
      if (r.text === "\n") {
        return "<br>";
      }
      let out = escapeHtml(r.text);
      if (r.code) {
        out = `<code>${out}</code>`;
      }
      if (r.em) {
        out = `<em>${out}</em>`;
      }
      if (r.strong) {
        out = `<strong>${out}</strong>`;
      }
      if (r.href) {
        out = `<a href="${escapeHtml(r.href).replace(/"/g, "&quot;")}">${out}</a>`;
      }
      return out;
    })
    .join("");
}

function htmlBlock(b) {
  if (b.type === "heading") {
    return `<h${b.level}>${htmlInline(b.inline)}</h${b.level}>`;
  }
  if (b.type === "code") {
    const cls = b.lang ? ` class="language-${escapeHtml(b.lang).replace(/"/g, "&quot;")}"` : "";
    return `<pre><code${cls}>${escapeHtml(b.text)}</code></pre>`;
  }
  if (b.type === "list") {
    const tag = b.ordered ? "ol" : "ul";
    const start = b.ordered && b.start !== 1 ? ` start="${b.start}"` : "";
    const items = b.items.map((item) => {
      const [head, ...rest] = withBox(item);
      return `<li>${htmlInline(head.inline)}${rest.map(htmlBlock).join("")}</li>`;
    });
    return `<${tag}${start}>${items.join("")}</${tag}>`;
  }
  if (b.type === "table") {
    const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${htmlInline(c)}</${tag}>`).join("")}</tr>`;
    const [head, ...body] = b.rows;
    const rest = body.length ? `<tbody>${body.map((r) => row(r, "td")).join("")}</tbody>` : "";
    return `<table border="1"><thead>${row(head, "th")}</thead>${rest}</table>`;
  }
  return `<p>${htmlInline(b.inline)}</p>`;
}

function markdownToHtml(text) {
  return String(text).trim() ? parseMarkdown(text).map(htmlBlock).join("") : "";
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    const v = ENTITIES[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

const VOID_TAGS = new Set(["br", "hr", "img", "input", "meta", "link", "col", "wbr"]);
const TAG = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;

function attribute(attrs, name) {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(attrs);
  return m ? decode(m[1] ?? m[2] ?? m[3]) : "";
}

// Tolerant tree: stray closing tags are ignored, open ones close at the end.
function parseHtml(html) {
  const source = html.replace(/\r\n/g, "\n").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const root = { tag: "", kids: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const text = (s) => {
    if (s) {
      top().kids.push(decode(s));
    }
  };
  let last = 0;
  for (const m of source.matchAll(TAG)) {
    text(source.slice(last, m.index));
    last = m.index + m[0].length;
    if (!m[2]) {
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const at = stack.map((n) => n.tag).lastIndexOf(tag);
      if (at > 0) {
        stack.length = at;
      }
      continue;
    }
    const node = { tag, attrs: m[3], kids: [] };
    top().kids.push(node);
    if (!VOID_TAGS.has(tag) && !m[3].endsWith("/")) {
      stack.push(node);
    }
  }
  text(source.slice(last));
  return root;
}

const HTML_BLOCKS = /^(p|div|h[1-6]|ul|ol|li|pre|blockquote|table|thead|tbody|tfoot|tr|td|th|hr)$/;
const LINE_BLOCKS = /^(div|p|li)$/;
const MARK_TAGS = { strong: "strong", b: "strong", em: "em", i: "em", code: "code" };

function rawText(node) {
  if (typeof node === "string") {
    return node;
  }
  if (node.tag === "br") {
    return "\n";
  }
  const text = node.kids.map(rawText).join("");
  // The editor may keep each code line in a block of its own.
  return LINE_BLOCKS.test(node.tag) && !text.endsWith("\n") ? `${text}\n` : text;
}

function find(node, test) {
  const out = [];
  for (const k of node.kids || []) {
    if (typeof k !== "string") {
      out.push(...(test(k) ? [k] : find(k, test)));
    }
  }
  return out;
}

// Line breaks at the edges and runs of blank lines carry no content.
function tidy(runs) {
  const out = runs.map((r) => ({ ...r }));
  while (out.length && !out[0].text.replace(/^\n+/, "")) {
    out.shift();
  }
  while (out.length && !out[out.length - 1].text.replace(/\n+$/, "")) {
    out.pop();
  }
  if (!out.some((r) => r.text.trim())) {
    return [];
  }
  out[0].text = out[0].text.replace(/^\n+/, "");
  out[out.length - 1].text = out[out.length - 1].text.replace(/\n+$/, "");
  return out;
}

function htmlBlocks(nodes) {
  const blocks = [];
  let runs = [];
  const flush = () => {
    const inline = tidy(runs);
    runs = [];
    if (inline.length) {
      blocks.push({ type: "paragraph", inline });
    }
  };
  const visit = (node, marks) => {
    if (typeof node === "string") {
      runs.push({ ...marks, text: node });
      return;
    }
    const { tag } = node;
    if (!HTML_BLOCKS.test(tag)) {
      if (tag === "br") {
        runs.push({ text: "\n" });
        return;
      }
      if (tag === "img") {
        const alt = attribute(node.attrs, "alt");
        if (alt) {
          runs.push({ ...marks, text: alt });
        }
        return;
      }
      const next = { ...marks };
      if (MARK_TAGS[tag]) {
        next[MARK_TAGS[tag]] = true;
      }
      const href = tag === "a" ? attribute(node.attrs, "href") : "";
      if (/^(https?:|mailto:)/i.test(href)) {
        next.href = href;
      }
      node.kids.forEach((k) => visit(k, next));
      return;
    }
    flush();
    if (/^h[1-6]$/.test(tag)) {
      node.kids.forEach((k) => visit(k, marks));
      const inline = tidy(runs);
      runs = [];
      blocks.push({ type: "heading", level: Number(tag[1]), inline });
    } else if (tag === "pre") {
      const code = find(node, (n) => n.tag === "code")[0];
      const lang = /language-([^\s"']+)/.exec((code && code.attrs) || "");
      // As in browsers, a newline right after <pre> is markup, not code.
      const last = node.kids[node.kids.length - 1];
      let raw = rawText(node);
      if (last && LINE_BLOCKS.test(last.tag)) {
        raw = raw.slice(0, -1);
      }
      const text = typeof node.kids[0] === "string" ? raw.replace(/^\n/, "") : raw;
      blocks.push({ type: "code", lang: lang ? decode(lang[1]) : "", text });
    } else if (tag === "ul" || tag === "ol") {
      const items = [];
      for (const k of node.kids) {
        if (typeof k === "string" && !k.trim()) {
          continue;
        }
        const inner = htmlBlocks(k.tag === "li" ? k.kids : [k]);
        // Editors put a nested list next to its item instead of inside it.
        if (k.tag !== "li" && items.length) {
          items[items.length - 1].blocks.push(...inner);
        } else {
          items.push(unboxed(inner.length ? inner : [{ type: "paragraph", inline: [] }]));
        }
      }
      const start = attribute(node.attrs, "start");
      blocks.push({ type: "list", ordered: tag === "ol", start: /^\d+$/.test(start) ? Number(start) : 1, items });
    } else if (tag === "li") {
      blocks.push({ type: "list", ordered: false, start: 1, items: [unboxed(htmlBlocks(node.kids))] });
    } else if (tag === "table" || tag === "tr") {
      const rows = tag === "tr" ? [node] : find(node, (n) => n.tag === "tr");
      blocks.push({
        type: "table",
        rows: rows.map((row) =>
          find(row, (n) => n.tag === "td" || n.tag === "th").map((cell) => cellRuns(htmlBlocks(cell.kids)))
        ),
      });
    } else if (tag === "blockquote") {
      blocks.push({ type: "quote", blocks: htmlBlocks(node.kids) });
    } else if (tag === "hr") {
      blocks.push({ type: "rule" });
    } else {
      node.kids.forEach((k) => visit(k, marks));
      flush();
    }
  };
  nodes.forEach((n) => visit(n, {}));
  flush();
  return blocks;
}

// Inverse of markdownToHtml and plainHtml, tolerant of what ADO's editor stores.
function htmlToMarkdown(html) {
  if (!html) {
    return "";
  }
  const blocks = htmlBlocks(parseHtml(html).kids);
  const plain = (md, i) => (blocks[i].type === "paragraph" ? md.replace(/\n{3,}/g, "\n\n") : md);
  return documentMd(blocks).map(plain).filter(Boolean).join("\n\n").trim();
}

module.exports = {
  adfToMarkdown,
  hasTable,
  htmlToMarkdown,
  markdownToAdf,
  markdownToHtml,
  plainAdf,
  plainHtml,
};
