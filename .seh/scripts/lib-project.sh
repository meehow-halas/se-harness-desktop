# Project selection of a project-scoped script. Sourced, not invoked, after
# lib.sh and before the script reads its arguments. SEH_TASK_POS is the position
# of the task key among the non-option arguments (0: the script takes none).
#
# Run in a project's artifacts dir, it selects that project.
# Without a workspace nothing changes. In a workspace it removes --project and
# --worktree, strips "<project>/" from the task key, and runs the script again
# in the selected checkout.

. "$(dirname "$0")/lib-workspace.sh"

# Options of the project-scoped scripts whose next argument is a value.
seh_takes_value() {
  case $1 in
    --target|--user-request|--message|--title|--body|--text|--file|--type|--done|--run|--pre-existing|--command|--source|--took|--words|--reason) return 0 ;;
  esac
  return 1
}

seh_select_scan() {
  SEH_FLAG_PROJECT=
  SEH_FLAG_WORKTREE=
  SEH_KEY=
  _pos=0
  while [ $# -gt 0 ]; do
    case $1 in
      --) break ;;
      --project|--worktree)
        if [ -z "${2-}" ]; then
          blocked "missing value for $1" "pass $1 <value>"
        fi
        if [ "$1" = "--project" ]; then
          SEH_FLAG_PROJECT=$2
        else
          SEH_FLAG_WORKTREE=$2
        fi
        shift 2
        continue
        ;;
      -*)
        if seh_takes_value "$1" && [ $# -ge 2 ]; then
          shift
        fi
        ;;
      *)
        _pos=$((_pos + 1))
        if [ "$_pos" -eq "$SEH_TASK_POS" ]; then
          SEH_KEY=$1
        fi
        ;;
    esac
    shift
  done
}

seh_select_scan "$@"

if ! SEH_WS=$(seh_find_workspace); then
  if [ -n "$SEH_FLAG_PROJECT$SEH_FLAG_WORKTREE" ]; then
    blocked "--project and --worktree need a workspace" "run the script without them in the project"
  fi
else
  seh_load_workspace "$SEH_WS"
  _here=$(seh_current_project)
  _inrepo=
  if git rev-parse --git-dir >/dev/null 2>&1; then
    _inrepo=yes
  fi
  # A workspace root with artifacts is a repo itself: acting in it, or in an
  # artifacts dir, is acting in the root, not in an unregistered project.
  if [ -n "$_inrepo" ] && [ "$(seh_common_dir .)" = "$(seh_common_dir "$SEH_WS")" ]; then
    _inrepo=
  fi
  _qualified=
  _key=$SEH_KEY
  case $SEH_KEY in
    */*)
      _qualified=${SEH_KEY%%/*}
      _key=${SEH_KEY#*/}
      case $_key in
        ''|*/*) blocked "invalid task $SEH_KEY" "pass <project>/<key>" ;;
      esac
      ;;
  esac

  # A repo below the root that is not registered behaves as a single project.
  if [ -n "$_inrepo" ] && [ -z "$_here" ]; then
    if [ -n "$SEH_FLAG_PROJECT$SEH_FLAG_WORKTREE" ]; then
      blocked "this repository is not a workspace project" "run from the workspace root or one of: $SEH_NAMES"
    fi
  else
    if [ -n "$SEH_FLAG_PROJECT" ] && [ -n "$_qualified" ] && [ "$SEH_FLAG_PROJECT" != "$_qualified" ]; then
      blocked "task $SEH_KEY is not in project $SEH_FLAG_PROJECT" "pass the task of that project"
    fi
    _want=${SEH_FLAG_PROJECT:-$_qualified}
    if [ -n "$_want" ] && ! seh_project_field "$_want" 2 >/dev/null; then
      seh_unknown_project "$_want"
    fi
    _art=
    if [ -z "$_here" ]; then
      _art=$(seh_artifacts_project)
    fi
    _acting=${_here:-$_art}
    if [ -n "$_acting" ] && [ -n "$_want" ] && [ "$_want" != "$_acting" ]; then
      blocked "acting project is $_acting, not $_want" "run from the workspace root with --project $_want"
    fi
    _name=${_acting:-$_want}
    if [ -z "$_name" ]; then
      blocked "no project selected" "pass --project <name> or run from a project directory ($SEH_NAMES)"
    fi

    _dir=
    if [ -z "$_here" ]; then
      _dir=$(seh_project_field "$_name" 2)
    fi
    if [ -n "$SEH_FLAG_WORKTREE" ]; then
      _wt=$(CDPATH= cd -- "$SEH_FLAG_WORKTREE" 2>/dev/null && pwd -P) || _wt=
      if [ -z "$_wt" ] ||
        [ "$(git -C "$_wt" rev-parse --show-toplevel 2>/dev/null)" != "$_wt" ] ||
        [ "$(seh_common_dir "$_wt")" != "$(seh_project_field "$_name" 3)" ]; then
        blocked "$SEH_FLAG_WORKTREE is not a worktree of project $_name" "pass the worktree: path start-task printed"
      fi
      _dir=$_wt
    fi

    if [ -n "$_dir$SEH_FLAG_PROJECT$_qualified" ]; then
      # Rebuild the arguments in place: rotate through "$@" once.
      _n=$#
      _pos=0
      _rest=
      while [ "$_n" -gt 0 ]; do
        _a=$1
        shift
        _n=$((_n - 1))
        if [ -z "$_rest" ]; then
          case $_a in
            --) _rest=yes ;;
            --project|--worktree)
              shift
              _n=$((_n - 1))
              continue
              ;;
            -*)
              if seh_takes_value "$_a" && [ "$_n" -gt 0 ]; then
                set -- "$@" "$_a"
                _a=$1
                shift
                _n=$((_n - 1))
              fi
              ;;
            *)
              _pos=$((_pos + 1))
              if [ "$_pos" -eq "$SEH_TASK_POS" ]; then
                _a=$_key
              fi
              ;;
          esac
        fi
        set -- "$@" "$_a"
      done
      if [ -n "$_dir" ]; then
        CDPATH= cd -- "$_dir" || blocked "could not enter $_dir" "check the project directory"
      fi
      exec sh "$SEH_SCRIPTS/$(basename "$0")" "$@"
    fi
  fi
fi
