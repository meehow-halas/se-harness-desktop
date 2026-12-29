# Shared helpers for seh git/gh allowlist scripts. Sourced, not invoked.
# Reads harness.config.json at the consuming project's git root, not inside the seh package.
# Keys a user may override locally are read through config.cjs. In a workspace
# with artifacts every value comes from config.cjs, composed once per run.

set -eu

SEH_LIB_DIR=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
SEH_CONFIG_TAB=$(printf '\t')
# The composed config of this run. unset, not an empty assignment: a value from
# the environment would stay exported to git, other scripts and the tests.
unset SEH_CONFIG_JSON SEH_CONFIG_LOADED

blocked() {
  printf 'BLOCKED: %s — %s\n' "$1" "$2"
  exit 1
}

ok() {
  printf 'OK\n'
  for _line in "$@"; do
    printf '%s\n' "$_line"
  done
  exit 0
}

unchanged() {
  printf 'UNCHANGED\n'
  for _line in "$@"; do
    printf '%s\n' "$_line"
  done
  exit 0
}

require_git() {
  if ! command -v git >/dev/null 2>&1; then
    blocked "git is not available" "install git and retry this script"
  fi
  if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1 || ! has_own_repo; then
    blocked "this directory is not a git repository" "run the script from the project repository; a project without git has an empty agents.baseBranch"
  fi
}

repo_root() {
  git rev-parse --show-toplevel
}

# Project root: the directory of a workspace project without a repo, else the git
# toplevel when there is a repo, else the current directory. Lets the scripts read harness.config.json when git is disabled.
# In a workspace with artifacts whose root is no repo, a directory outside the
# project repos belongs to that root, also when a repo around it holds both.
project_root() {
  _pr=$(git rev-parse --show-toplevel 2>/dev/null) || _pr=
  if _pws=$(seh_find_workspace); then
    _pp=$(seh_plain_project "$_pws" "$_pr")
    if [ -n "$_pp" ]; then
      printf '%s\n' "$_pp"
      return 0
    fi
  fi
  _pw=$(pwd -P)
  while [ -n "$_pw" ] && [ "$_pw" != "$_pr" ]; do
    if [ -f "$_pw/seh.workspace.json" ] && [ ! -e "$_pw/.git" ] && seh_has_artifacts "$_pw"; then
      printf '%s\n' "$_pw"
      return 0
    fi
    _pw=${_pw%/*}
  done
  if [ -n "$_pr" ]; then
    printf '%s\n' "$_pr"
    return 0
  fi
  pwd
}

# Directory of the registered project without a repo of its own that holds the
# current directory, or nothing. $1: workspace root, $2: git toplevel or empty.
# A repo below the root answers for itself, without asking the registry.
seh_plain_project() {
  case $2 in
    "$1"/*) return 0 ;;
  esac
  _pd=$(pwd -P)
  if [ "$_pd" = "$1" ] || ! command -v node >/dev/null 2>&1; then
    return 0
  fi
  # A broken registry is reported by the scripts that select a project.
  node "$SEH_LIB_DIR/workspace.cjs" at "$1" "$_pd" 2>/dev/null || true
}

# Exit 0 when the project acted in is the top level of its own git repo: else git
# would act on a repo around it, such as the seh repo of the root.
has_own_repo() {
  _own=$(git rev-parse --show-toplevel 2>/dev/null) && [ "$_own" = "$(project_root)" ]
}

# Exit 0 when the registry in directory $1 has the artifacts key. Without node
# a text match will do: reading the registry then BLOCKs for want of node.
seh_has_artifacts() {
  if command -v node >/dev/null 2>&1; then
    node -e '
var d;
try { d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); } catch (e) { process.exit(1); }
process.exit(d && typeof d === "object" && "artifacts" in d ? 0 : 1);
' "$1/seh.workspace.json"
    return $?
  fi
  grep -q '"artifacts"[[:space:]]*:' "$1/seh.workspace.json"
}

# Print the workspace root of the current directory: the nearest directory,
# itself included, that holds seh.workspace.json and is not a git repo, or is one
# and has artifacts in that registry.
seh_find_workspace() {
  _d=$(pwd -P)
  while :; do
    if [ -f "$_d/seh.workspace.json" ] && { [ ! -e "$_d/.git" ] || seh_has_artifacts "$_d"; }; then
      printf '%s\n' "$_d"
      return 0
    fi
    if [ "$_d" = "/" ] || [ -z "$_d" ]; then
      return 1
    fi
    # No process per level: the scripts take this walk many times in one run.
    _d=${_d%/*}
    _d=${_d:-/}
  done
}

abs_git_common_dir() {
  _g=$(git rev-parse --git-common-dir)
  CDPATH= cd -- "$_g" && pwd
}

seh_worktree_path() {
  printf '%s/seh-worktrees/%s\n' "$(abs_git_common_dir)" "$1"
}

# Print the worktree directory that has $1 checked out, or empty.
worktree_path_for_branch() {
  git worktree list --porcelain | awk -v want="refs/heads/$1" '
    $1 == "worktree" {
      wt = $2
      for (i = 3; i <= NF; i++) wt = wt " " $i
    }
    $1 == "branch" && $2 == want { print wt; exit }
  '
}

is_seh_worktree() {
  _root=$(repo_root)
  _prefix="$(abs_git_common_dir)/seh-worktrees/"
  case $_root in
    "$_prefix"*)
      return 0
      ;;
  esac
  return 1
}

link_if_missing() {
  _src=$1
  _dst=$2
  if [ -e "$_dst" ] || [ -L "$_dst" ]; then
    return 0
  fi
  if [ -e "$_src" ] || [ -L "$_src" ]; then
    ln -s "$_src" "$_dst"
  fi
}

sync_launch_files() {
  _launch=$1
  _wt=$2
  _task=$3
  # With artifacts nothing of seh is copied or linked into a project worktree.
  if [ "$_launch" = "$_wt" ] || artifacts_apart; then
    return 0
  fi
  for _rel in \
    "docs/features/${_task}.feature.md" \
    "docs/prompt/${_task}.prompt.md" \
    "docs/feature-log/${_task}.log.md"; do
    if [ -f "$_launch/$_rel" ]; then
      if [ -f "$_wt/$_rel" ] && { ! git -C "$_wt" ls-files --error-unmatch -- "$_rel" >/dev/null 2>&1 ||
        [ -n "$(git -C "$_wt" status --porcelain -- "$_rel")" ]; }; then
        # The worktree already holds uncommitted work on this file (untracked,
        # ignored included, or dirty: the Implementer or Reviewer wrote it
        # there). A launch copy is stale relative to that work: leave both
        # files alone, do not overwrite.
        continue
      fi
      mkdir -p "$_wt/$(dirname "$_rel")"
      cp "$_launch/$_rel" "$_wt/$_rel"
      _st=$(git -C "$_launch" status --porcelain -- "$_rel")
      _xy=$(printf '%s\n' "$_st" | cut -c1-2)
      if [ -z "$_st" ]; then
        :
      elif [ "$_xy" = "??" ]; then
        rm -f "$_launch/$_rel"
      else
        git -C "$_launch" restore --source=HEAD --worktree --staged -- "$_rel"
      fi
    fi
  done
  link_if_missing "$_launch/.seh" "$_wt/.seh"
  link_if_missing "$_launch/harness.config.json" "$_wt/harness.config.json"
  link_if_missing "$_launch/harness.config.local.json" "$_wt/harness.config.local.json"
}

current_branch() {
  git rev-parse --abbrev-ref HEAD
}

# Print the branch that holds task $1: the branch checked out in its seh
# worktree when there is one (it may be <task>-N), else the task name.
task_branch() {
  _t=$1
  _wt=$(seh_worktree_path "$_t")
  if [ -d "$_wt" ]; then
    _b=$(git -C "$_wt" rev-parse --abbrev-ref HEAD 2>/dev/null || true)
    if [ -n "$_b" ] && [ "$_b" != "HEAD" ]; then
      printf '%s\n' "$_b"
      return 0
    fi
  fi
  printf '%s\n' "$_t"
}

# ssh as git would run it for this repository.
git_ssh() {
  _ssh=${GIT_SSH_COMMAND:-$(git config core.sshCommand 2>/dev/null || true)}
  if [ -n "$_ssh" ]; then
    sh -c "$_ssh \"\$@\"" ssh "$@"
  else
    "${GIT_SSH:-ssh}" "$@"
  fi
}

# Pick the gh account that owns the SSH key of origin (or of the only remote),
# for a machine with several gh accounts. Sets SEH_GH_TOKEN for seh_gh; empty
# leaves gh on its own account: GH_TOKEN or GITHUB_TOKEN already set, no SSH
# remote on github.com, or an owner that cannot be read (offline, deploy key).
# Exit 1 with SEH_GH_USER when the owner is known and gh has no token for it.
gh_account() {
  SEH_GH_TOKEN=
  SEH_GH_USER=
  if [ -n "${GH_TOKEN:-}" ] || [ -n "${GITHUB_TOKEN:-}" ]; then
    return 0
  fi
  _url=$(git remote get-url origin 2>/dev/null) ||
    _url=$(git remote get-url "$(git remote 2>/dev/null)" 2>/dev/null) || return 0
  _port=
  case $_url in
    ssh://*)
      _dest=${_url#ssh://}
      _dest=${_dest%%/*}
      case $_dest in
        *:*)
          _port=${_dest##*:}
          _dest=${_dest%:*}
          ;;
      esac
      ;;
    *://*) return 0 ;;
    *:*)
      _dest=${_url%%:*}
      case $_dest in
        */*) return 0 ;;
      esac
      ;;
    *) return 0 ;;
  esac
  case $_dest in
    ''|-*) return 0 ;;
  esac
  # The host may be an alias from ~/.ssh/config: ssh -G names the real one.
  _host=$(git_ssh -G ${_port:+-p "$_port"} "$_dest" </dev/null 2>/dev/null |
    awk '$1 == "hostname" { print $2; exit }') || return 0
  case $_host in
    github.com|ssh.github.com) ;;
    *) return 0 ;;
  esac
  # GitHub greets the owner of the key and exits non-zero.
  _hello=$(git_ssh -T -o BatchMode=yes -o ConnectTimeout=10 ${_port:+-p "$_port"} "$_dest" </dev/null 2>&1) || true
  _user=$(printf '%s\n' "$_hello" |
    sed -n 's/^Hi \([A-Za-z0-9_-]*\)! You.ve successfully authenticated.*/\1/p' | head -n 1)
  if [ -z "$_user" ]; then
    return 0
  fi
  if _token=$(gh auth token --hostname github.com --user "$_user" 2>&1); then
    SEH_GH_TOKEN=$_token
    return 0
  fi
  case $_token in
    # A gh without --user holds one account per host.
    *"unknown flag"*) return 0 ;;
  esac
  SEH_GH_USER=$_user
  return 1
}

# BLOCKED for a failed gh_account, naming script $1.
blocked_gh_account() {
  blocked "gh has no token for $SEH_GH_USER, the owner of the remote's SSH key" "run gh auth login as $SEH_GH_USER (or set GH_TOKEN), then retry $1"
}

# gh_account, or BLOCKED naming script $1.
require_gh_account() {
  gh_account || blocked_gh_account "$1"
}

# gh as the account gh_account picked. The token reaches only this process.
seh_gh() {
  if [ -n "${SEH_GH_TOKEN:-}" ]; then
    GH_TOKEN=$SEH_GH_TOKEN gh "$@"
  else
    gh "$@"
  fi
}

# Exit 0 when branch $1 has a pull request that is closed or merged and no
# open one: its history belongs to an old PR, so new work must not add to it.
# Without gh (or without an answer) the branch is not treated as historical.
branch_is_historical() {
  command -v gh >/dev/null 2>&1 || return 1
  gh_account || return 1
  _states=$(seh_gh pr list --head "$1" --state all --json state --jq '[.[].state] | join(" ")' 2>/dev/null) || return 1
  case " $_states " in
    *" OPEN "*) return 1 ;;
  esac
  case " $_states " in
    *" MERGED "*|*" CLOSED "*) return 0 ;;
  esac
  return 1
}

# Print the first free name <task>-N (N >= 2) with no local or remote branch.
next_task_branch() {
  _n=2
  while :; do
    _cand="$1-$_n"
    if ! local_branch_exists "$_cand" && ! remote_branch_exists "$_cand"; then
      printf '%s\n' "$_cand"
      return 0
    fi
    _n=$((_n + 1))
  done
}

# Directory of the seh files (config, task files, changelog) of the project acted
# in: project_root, except in a workspace with artifacts.
artifacts_dir() {
  _ad=$(project_root)
  if command -v node >/dev/null 2>&1 && _aws=$(seh_find_workspace) && seh_has_artifacts "$_aws" &&
    _ahome=$(node "$SEH_LIB_DIR/config.cjs" home "$_ad"); then
    _ad=$_ahome
  fi
  printf '%s\n' "$_ad"
}

# Exit 0 when the seh files are not in the project repo.
artifacts_apart() {
  [ "$(artifacts_dir)" != "$(project_root)" ]
}

# The config file of the project acted in. With artifacts it is only one of the
# layers: check that it exists and name it, do not read values from it.
config_path() {
  _cpd=$(artifacts_dir)
  if [ "$_cpd" = "$(project_root)" ]; then
    printf '%s/harness.config.json\n' "$_cpd"
  else
    printf '%s/harness.config.project.json\n' "$_cpd"
  fi
}

# BLOCKED when a config file is invalid, or cannot be read for want of node. In a
# workspace with artifacts it keeps the composed config in SEH_CONFIG_JSON, also
# when a layer is missing: BLOCKED. Must not be called from command substitution.
require_local_config() {
  if [ -n "${SEH_CONFIG_LOADED-}" ]; then
    return 0
  fi
  if ! command -v node >/dev/null 2>&1; then
    if [ ! -f "$(config_path)" ]; then
      return 0
    fi
    if [ -f "$(project_root)/harness.config.local.json" ] ||
      { _ws=$(seh_find_workspace) && [ -f "$_ws/harness.config.local.json" ]; }; then
      blocked "node is required to read harness.config.local.json" "install node, then retry"
    fi
    return 0
  fi
  _lrc=0
  _lout=$(node "$SEH_LIB_DIR/config.cjs" check "$(project_root)") || _lrc=$?
  case $_lrc in
    0)
      SEH_CONFIG_JSON=$_lout
      SEH_CONFIG_LOADED=1
      return 0
      ;;
    2) blocked "${_lout%%"$SEH_CONFIG_TAB"*}" "${_lout#*"$SEH_CONFIG_TAB"}" ;;
    *) blocked "could not read the config" "check the node error above" ;;
  esac
}

# Print the composed config of a workspace with artifacts, nothing elsewhere.
# Composes when require_local_config has not: the same answer, only slower.
seh_composed() {
  if [ -z "${SEH_CONFIG_LOADED-}" ] && command -v node >/dev/null 2>&1; then
    _scj=$(node "$SEH_LIB_DIR/config.cjs" check "$(project_root)") || return 1
    printf '%s' "$_scj"
    return 0
  fi
  printf '%s' "${SEH_CONFIG_JSON-}"
}

# Print agents.commitTrailer (one trailer line, e.g. "Co-Authored-By: Name <mail>")
# when it is set in the merged config; print nothing when it is absent or empty.
read_commit_trailer() {
  _cfg=$(config_path)
  if [ ! -f "$_cfg" ]; then
    return 0
  fi
  if command -v node >/dev/null 2>&1; then
    _json=$(seh_composed) || return 0
    SEH_CONFIG_JSON="$_json" node -e '
var j = process.env.SEH_CONFIG_JSON;
var c = j ? JSON.parse(j) : require(process.argv[1]).load(process.argv[2]).config;
var t = c && c.agents && c.agents.commitTrailer;
if (typeof t === "string" && t.trim()) process.stdout.write(t.trim());
' "$SEH_LIB_DIR/config.cjs" "$(project_root)" || true
    return 0
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json, sys
c = json.load(open(sys.argv[1], encoding="utf-8"))
t = (c.get("agents") or {}).get("commitTrailer")
if isinstance(t, str) and t.strip():
    sys.stdout.write(t.strip())
' "$_cfg" || true
  fi
}

# Print agents.baseBranch. Exit 0 with the (trimmed) value; empty output with
# exit 0 means the key is present but empty or null (git disabled). Exit 3
# means the key is absent or not a string; exit 2 means unreadable JSON.
_extract_base_branch() {
  _cfg=$1
  if command -v node >/dev/null 2>&1; then
    _json=$(seh_composed) || return 2
    SEH_CONFIG_JSON="$_json" node -e '
var fs = require("fs");
var c;
try { c = JSON.parse(process.env.SEH_CONFIG_JSON || fs.readFileSync(process.argv[1], "utf8")); } catch (e) { process.exit(2); }
var a = c && c.agents;
if (!a || typeof a !== "object" || !("baseBranch" in a)) process.exit(3);
var b = a.baseBranch;
if (b === null) process.exit(0);
if (typeof b !== "string") process.exit(3);
process.stdout.write(b.trim());
' "$_cfg"
    return $?
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json, sys
try:
    c = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    sys.exit(2)
a = c.get("agents") if isinstance(c, dict) else None
if not isinstance(a, dict) or "baseBranch" not in a:
    sys.exit(3)
b = a["baseBranch"]
if b is None:
    sys.exit(0)
if not isinstance(b, str):
    sys.exit(3)
sys.stdout.write(b.strip())
' "$_cfg"
    return $?
  fi
  _flat=$(tr -d '\n' < "$_cfg")
  case $_flat in
    *'"baseBranch"'*) ;;
    *) return 3 ;;
  esac
  printf '%s' "$_flat" | sed -n 's/.*"baseBranch"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'
}

# Print agents.reportChange as "true" or "false". Missing config file or missing
# key = true. Exit 2 when harness.config.json is unreadable JSON or the value is
# not a boolean.
read_report_change() {
  _cfg=$(config_path)
  if [ ! -f "$_cfg" ]; then
    printf 'true'
    return 0
  fi
  if ! command -v node >/dev/null 2>&1; then
    return 2
  fi
  _json=$(seh_composed) || return 2
  SEH_CONFIG_JSON="$_json" node -e '
var fs = require("fs");
var c;
try { c = JSON.parse(process.env.SEH_CONFIG_JSON || fs.readFileSync(process.argv[1], "utf8")); } catch (e) { process.exit(2); }
var a = c && c.agents;
if (!a || typeof a !== "object" || !("reportChange" in a)) { process.stdout.write("true"); process.exit(0); }
var v = a.reportChange;
if (v === true || v === false) { process.stdout.write(String(v)); process.exit(0); }
process.exit(2);
' "$_cfg"
}

# Git is disabled when harness.config.json exists and agents.baseBranch is
# present but empty or null. Call before require_git. Prints UNCHANGED with
# "git: disabled" plus any extra lines passed in, then exits 0. Returns
# normally when git is enabled or the config cannot decide (the usual
# BLOCKED: checks then run).
git_gate() {
  require_local_config
  _cfg=$(config_path)
  if [ ! -f "$_cfg" ]; then
    return 0
  fi
  _gb=$(_extract_base_branch "$_cfg") || return 0
  if [ -z "$_gb" ]; then
    unchanged "git: disabled" "$@"
  fi
  return 0
}

# Exit 0 when git operation $1 (worktree|commit|push|pr) is enabled in
# agents.git of the merged config, 1 when it is disabled. No agents.git (or no config) = all enabled.
# The operations form a chain: one is enabled only when it and every operation
# before it are true. Must not be called from command substitution.
git_op_enabled() {
  require_local_config
  _cfg=$(config_path)
  if [ ! -f "$_cfg" ]; then
    return 0
  fi
  _orc=0
  if command -v node >/dev/null 2>&1; then
    SEH_CONFIG_JSON="${SEH_CONFIG_JSON-}" node -e '
var j = process.env.SEH_CONFIG_JSON;
var c;
try { c = j ? JSON.parse(j) : require(process.argv[1]).load(process.argv[2]).config; } catch (e) { process.exit(0); }
var a = c && c.agents;
if (!a || typeof a !== "object" || !("git" in a)) process.exit(0);
var g = a.git || {};
var chain = ["worktree", "commit", "push", "pr"];
var need = chain.slice(0, chain.indexOf(process.argv[3]) + 1);
process.exit(need.every(function (k) { return g[k] === true; }) ? 0 : 1);
' "$SEH_LIB_DIR/config.cjs" "$(project_root)" "$1" || _orc=$?
    return "$_orc"
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json, sys
try:
    c = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    sys.exit(0)
a = c.get("agents") if isinstance(c, dict) else None
if not isinstance(a, dict) or "git" not in a:
    sys.exit(0)
g = a["git"] if isinstance(a["git"], dict) else {}
chain = ["worktree", "commit", "push", "pr"]
need = chain[:chain.index(sys.argv[2]) + 1]
sys.exit(0 if all(g.get(k) is True for k in need) else 1)
' "$_cfg" "$1" || _orc=$?
    return "$_orc"
  fi
  case $(tr -d '\n' < "$_cfg") in
    *'"git"'*) blocked "cannot read agents.git without node or python3" "install node, then retry" ;;
  esac
  return 0
}

# Guard for the script of git operation $1. $2 is the --user-request value
# (empty when the flag was not passed): the user's explicit request runs this one
# operation. Otherwise a disabled operation prints UNCHANGED with
# "git: <op> disabled" plus any extra lines passed in, then exits 0.
git_op_gate() {
  _op=$1
  _req=$2
  shift 2
  if [ -n "$_req" ] || git_op_enabled "$_op"; then
    return 0
  fi
  unchanged "git: $_op disabled" "$@"
}

# BLOCKED when a --user-request value ($1) carries no words.
require_user_request() {
  if [ -z "$(printf '%s' "${1-}" | tr -d '[:space:]')" ]; then
    blocked "empty --user-request" "pass the user's own words"
  fi
}

# Sets SEH_BASE_BRANCH and SEH_CONFIG_BASE (the configured base, kept when
# use_target replaces SEH_BASE_BRANCH). Must not be called from command substitution
# (BLOCKED: has to print on the script's stdout).
read_base_branch() {
  require_local_config
  _cfg=$(config_path)
  if [ ! -f "$_cfg" ]; then
    blocked "harness.config.json is missing" "run /_setit in this project"
  fi
  SEH_BASE_BRANCH=
  _rc=0
  SEH_BASE_BRANCH=$(_extract_base_branch "$_cfg") || _rc=$?
  if [ "$_rc" -ne 0 ]; then
    blocked "agents.baseBranch is missing from ${_cfg##*/}" "run /_setit and set the base git branch"
  fi
  if [ -z "$SEH_BASE_BRANCH" ]; then
    unchanged "git: disabled"
  fi
  SEH_CONFIG_BASE=$SEH_BASE_BRANCH
}

require_task() {
  if [ -z "${1-}" ]; then
    blocked "missing task branch name" "pass the task basename or issue key"
  fi
  case $1 in
    -*)
      blocked "invalid task branch name $1" "pass the task basename or issue key, not an option"
      ;;
  esac
}

require_not_base() {
  _task=$1
  _base=$2
  if [ "$_task" = "$_base" ]; then
    blocked "task branch $_task is the configured base branch" "use the task basename or issue key, not agents.baseBranch"
  fi
}

local_branch_exists() {
  git show-ref --verify --quiet "refs/heads/$1"
}

remote_branch_exists() {
  git show-ref --verify --quiet "refs/remotes/origin/$1"
}

# Exit 0 when $1 is a follow-up branch <task>-N (N >= 2) of task $2.
is_task_suffix_branch() {
  case $1 in
    "$2"-*) ;;
    *) return 1 ;;
  esac
  case ${1#"$2"-} in
    ''|*[!0-9]*|0*|1) return 1 ;;
  esac
  return 0
}

# Sets SEH_BRANCH to the branch of task $1: task_branch, except that with the
# worktree operation off and no seh worktree for the task, the branch checked
# out in this checkout is the task's, whatever its name, unless it is the
# configured base (SEH_CONFIG_BASE) or the PR target (SEH_BASE_BRANCH after
# use_target), or HEAD is detached. Must not be called from command substitution.
resolve_task_branch() {
  SEH_BRANCH=$(task_branch "$1")
  if ! git_op_enabled worktree && [ ! -d "$(seh_worktree_path "$1")" ]; then
    _here=$(current_branch)
    if [ "$_here" != HEAD ] && [ "$_here" != "$SEH_CONFIG_BASE" ] && [ "$_here" != "$SEH_BASE_BRANCH" ]; then
      SEH_BRANCH=$_here
    fi
  fi
}

# Hint when the branch of task $1 does not exist yet, for script $2.
missing_branch_hint() {
  if git_op_enabled worktree; then
    printf 'run start-task %s, then retry %s\n' "$1" "$2"
  else
    printf 'commit the work with commit-task on the user request first, then retry %s\n' "$2"
  fi
}

require_on_task() {
  _task=$1
  _cur=$(current_branch)
  if [ "$_cur" = "HEAD" ]; then
    blocked "detached HEAD" "check out the task branch $_task and retry"
  fi
  if [ "$_cur" != "$_task" ]; then
    _hint="run start-task $_task, then retry"
    # With worktree off start-task makes nothing: say what to check out.
    if ! git_op_enabled worktree; then
      if local_branch_exists "$_task"; then
        _hint="check out $_task, then retry"
      else
        _hint="check out ${SEH_BASE_BRANCH:-the base branch}, then repeat the commit request"
      fi
    fi
    blocked "checkout is $_cur, not task branch $_task" "$_hint"
  fi
}

# Sets SEH_REMOTE. Must not be called from command substitution.
push_remote() {
  if git remote | grep -qx origin; then
    SEH_REMOTE=origin
    return 0
  fi
  _n=$(git remote | wc -l)
  _n=$(printf '%s' "$_n" | tr -d ' ')
  if [ "$_n" = "1" ]; then
    SEH_REMOTE=$(git remote)
    return 0
  fi
  blocked "no git remote named origin" "add a remote and retry"
}

# BLOCKED unless $1 can serve as a target branch: a valid branch name other than
# agents.baseBranch. Call after read_base_branch. Must not be called from command
# substitution.
require_target() {
  _tb=${1-}
  _norm=$(git check-ref-format --branch "$_tb" 2>/dev/null) || _norm=
  # --branch expands @{-N}: only a name that stays as typed is a name.
  if [ -z "$_tb" ] || [ "$_norm" != "$_tb" ] || [ "$_tb" = "HEAD" ]; then
    blocked "$_tb is not a valid branch name" "name another branch"
  fi
  if [ "$_tb" = "$SEH_BASE_BRANCH" ]; then
    blocked "target branch $_tb equals agents.baseBranch" "name another branch or rerun without a branch"
  fi
}

# Let the target $1 take the place of agents.baseBranch in SEH_BASE_BRANCH.
use_target() {
  require_target "$1"
  SEH_BASE_BRANCH=$1
}

blocked_missing_target() {
  blocked "target branch $1 does not exist" "run start-target $1"
}

# Exit 0 when origin itself has branch $1 (and set SEH_ORIGIN_SHA to its tip), 1
# when it does not or there is no origin. BLOCKED (naming script $2) when origin cannot be asked.
origin_has_branch() {
  git remote | grep -qx origin || return 1
  _hrc=0
  _hout=$(git ls-remote --exit-code --heads origin "refs/heads/$1" 2>&1) || _hrc=$?
  case $_hrc in
    0)
      SEH_ORIGIN_SHA=$(printf '%s\n' "$_hout" | awk -v ref="refs/heads/$1" '$2 == ref { print $1; exit }')
      return 0
      ;;
    2) return 1 ;;
  esac
  blocked "could not read origin ($_hout)" "check the remote and network, then retry $2"
}

# Sets SEH_REF to the ref to read target $1 from: the freshly fetched
# origin/<target> when origin has it, else the local branch. Exit 1 when neither
# exists. $2 names the calling script.
resolve_target_ref() {
  if origin_has_branch "$1" "$2"; then
    if ! _fout=$(git fetch --quiet origin "$1" 2>&1); then
      blocked "could not fetch origin/$1 ($_fout)" "check the remote and network, then retry $2"
    fi
    if remote_branch_exists "$1"; then
      SEH_REF="origin/$1"
      return 0
    fi
  fi
  if local_branch_exists "$1"; then
    SEH_REF=$1
    return 0
  fi
  return 1
}

# Sets SEH_REF to the ref new branches are cut from for agents.baseBranch $1:
# the remote base when there is one (a local base can be behind origin: someone
# merged a PR), else the local one. $2 names the calling script.
resolve_base_ref() {
  SEH_REF=$1
  if git remote | grep -qx origin; then
    if ! _fout=$(git fetch --quiet origin "$1" 2>&1); then
      blocked "could not fetch origin/$1 ($_fout)" "check the remote and network, then retry $2"
    fi
    if remote_branch_exists "$1"; then
      SEH_REF="origin/$1"
    fi
  fi
  if [ "$SEH_REF" = "$1" ] && ! local_branch_exists "$1"; then
    blocked "base branch $1 does not exist locally" "check out or fetch that branch, or set agents.baseBranch in /_setit"
  fi
}
