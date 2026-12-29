# Workspace helpers (seh.workspace.json). Sourced after lib.sh, not invoked.

SEH_SCRIPTS=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
SEH_TAB=$(printf '\t')
SEH_NL='
'

# Sets SEH_PROJECTS to the validated registry of workspace $1, one
# "name<TAB>dir<TAB>git common dir<TAB>artifacts dir" line per project, and
# SEH_NAMES to "a, b". Must not be called from command substitution.
seh_load_workspace() {
  if ! command -v node >/dev/null 2>&1; then
    blocked "node is required to read seh.workspace.json" "install node, then retry"
  fi
  _rc=0
  SEH_PROJECTS=$(node "$SEH_SCRIPTS/workspace.cjs" projects "$1") || _rc=$?
  if [ "$_rc" -ne 0 ]; then
    blocked "$SEH_PROJECTS" "run /_setit in the workspace root"
  fi
  SEH_NAMES=$(printf '%s\n' "$SEH_PROJECTS" | cut -f1 | paste -sd, - | sed 's/,/, /g')
}

# Column $2 (2 = directory, 3 = git common dir, 4 = artifacts dir) of project $1, or fail.
seh_project_field() {
  printf '%s\n' "$SEH_PROJECTS" | awk -F "$SEH_TAB" -v n="$1" -v c="$2" '$1 == n { print $c; found = 1 } END { exit !found }'
}

seh_unknown_project() {
  blocked "unknown project $1" "use one of: $SEH_NAMES"
}

# Absolute git common dir of the repo that holds directory $1, or fail.
seh_common_dir() {
  (
    CDPATH= cd -- "$1" 2>/dev/null || exit 1
    _g=$(git rev-parse --git-common-dir 2>/dev/null) || exit 1
    CDPATH= cd -- "$_g" && pwd -P
  )
}

# Name of the registered project whose repo (worktrees included) holds the
# current directory, else of the project without a repo that holds it (the
# longest directory; a repo inside it answers for itself), or empty.
seh_current_project() {
  if _c=$(seh_common_dir .); then
    _n=$(printf '%s\n' "$SEH_PROJECTS" | awk -F "$SEH_TAB" -v c="$_c" '$3 == c { print $1; exit }')
    if [ -n "$_n" ]; then
      printf '%s\n' "$_n"
      return 0
    fi
  fi
  _top=$(git rev-parse --show-toplevel 2>/dev/null) || _top=
  printf '%s\n' "$SEH_PROJECTS" | awk -F "$SEH_TAB" -v p="$(pwd -P)" -v t="$_top" '
    $3 == "" && (p == $2 || index(p, $2 "/") == 1) && !(t != "" && (t == $2 || index(t, $2 "/") == 1)) && length($2) > n {
      n = length($2)
      name = $1
    }
    END { if (name != "") print name }
  '
}

# Name of the registered project whose artifacts dir, kept apart from the project,
# holds the current directory, or empty.
seh_artifacts_project() {
  _p=$(pwd -P)
  printf '%s\n' "$SEH_PROJECTS" | awk -F "$SEH_TAB" -v p="$_p" '$4 != $2 && (p == $4 || index(p, $4 "/") == 1) { print $1; exit }'
}
