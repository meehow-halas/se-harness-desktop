#!/bin/sh
# Claude Code statusline (013). Claude Code runs this with the statusline JSON on stdin.
#   $1: the user's own statusline command from ~/.claude/settings.json (empty when they have none).
# The JSON is first sent to the status endpoint through sehd-hook (harness claude, event statusline) so the app can
# record usage. Then the user's command runs with the same JSON on stdin, so the user's statusline still shows.
# Nothing is written to ~/.claude. The sehd-hook output is discarded: it must not appear in the statusline.
json=$(cat)
if [ -n "$SEHD_HOOK" ]; then
  printf '%s' "$json" | "$SEHD_HOOK" claude statusline >/dev/null 2>&1
fi
if [ -n "$1" ]; then
  printf '%s' "$json" | sh -c "$1"
fi
exit 0
