#!/bin/sh
# Claude Code statusline (013). Claude Code runs this with the statusline JSON on stdin.
#   $1: the user's own statusline command from ~/.claude/settings.json (empty when they have none).
# The JSON is first sent to the status endpoint through sehd-hook (harness claude, event statusline) so the app can
# record usage. Then the user's command runs with the same JSON on stdin, so the user's statusline still shows.
# Nothing is written to ~/.claude. The sehd-hook output is discarded: it must not appear in the statusline.
# 037: with no user command, the statusline shows the git branch of workspace.current_dir (`⑂ <name>` or
# `⑂ detached <sha7>`), dim (SGR 2, reset after it); outside a repository it shows nothing. Read without jq; at most two git calls per refresh.
json=$(cat)
if [ -n "$SEHD_HOOK" ]; then
  printf '%s' "$json" | "$SEHD_HOOK" claude statusline >/dev/null 2>&1
fi
if [ -n "$1" ]; then
  printf '%s' "$json" | sh -c "$1"
else
  # The value is read up to its closing quote, skipping escaped characters (sed), then decoded (awk, POSIX only): \" \\ \/
  # \b \f \n \r \t and \uXXXX (surrogate pairs too) become octal escapes of UTF-8 bytes, which printf %b turns into the text.
  dir=$(printf '%s' "$json" | sed -n -E 's/.*"current_dir"[[:space:]]*:[[:space:]]*"((\\.|[^"\\])*)".*/\1/p' | awk '
function hexval(h,  v, j) { v = 0; for (j = 1; j <= 4; j++) v = v * 16 + index("0123456789abcdef", tolower(substr(h, j, 1))) - 1; return v }
function oct(b) { return sprintf("\\%03o", b) }
function utf8(cp) {
  if (cp < 128) return oct(cp)
  if (cp < 2048) return oct(192 + int(cp / 64)) oct(128 + cp % 64)
  if (cp < 65536) return oct(224 + int(cp / 4096)) oct(128 + int(cp / 64) % 64) oct(128 + cp % 64)
  return oct(240 + int(cp / 262144)) oct(128 + int(cp / 4096) % 64) oct(128 + int(cp / 64) % 64) oct(128 + cp % 64)
}
{
  s = $0; n = length(s); out = ""; i = 1
  while (i <= n) {
    c = substr(s, i, 1)
    if (c != "\\") { out = out c; i++; continue }
    d = substr(s, i + 1, 1)
    if (d == "u") {
      cp = hexval(substr(s, i + 2, 4)); i += 6
      if (cp >= 55296 && cp <= 56319 && substr(s, i, 2) == "\\u") { lo = hexval(substr(s, i + 2, 4)); cp = 65536 + (cp - 55296) * 1024 + (lo - 56320); i += 6 }
      out = out utf8(cp)
    } else {
      if (d == "b") v = 8; else if (d == "f") v = 12; else if (d == "n") v = 10; else if (d == "r") v = 13; else if (d == "t") v = 9
      else if (d == "\"") v = 34; else if (d == "\\") v = 92; else v = 47
      out = out oct(v); i += 2
    }
  }
  printf "%s", out
}
')
  dir=$(printf '%b' "$dir")
  [ -n "$dir" ] || dir=$(pwd)
  branch=$(git -C "$dir" symbolic-ref -q --short HEAD 2>/dev/null)
  if [ -n "$branch" ]; then
    printf '\033[2m\342\221\202 %s\033[0m\n' "$branch"
  else
    sha=$(git -C "$dir" rev-parse --verify -q HEAD 2>/dev/null)
    [ -n "$sha" ] && printf '\033[2m\342\221\202 detached %s\033[0m\n' "$(printf '%s' "$sha" | cut -c1-7)"
  fi
fi
exit 0
