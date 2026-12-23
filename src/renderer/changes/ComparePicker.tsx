import { useEffect, useRef, useState } from 'react';
import { baseInUse, branchName, type ChangesSnapshotDto, type CommitDto, type ComparisonDto } from '../../shared/changes';
import type { ShellScopeDto } from '../../shared/api';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { PickerList, PickerMenu, PickerPopover, type PickerItem, type PickerRow, type PickerRows } from '../ui/Picker';

const TEXT = STRINGS.changes.compare;

type Level = 'menu' | 'branches' | 'commits';

// The choices of the first level. `snap`: the last read, null before it; `counted`: that read was for this base, so its
// commit count is too. What is not known is not shown as zero.
function menuItems(comparison: ComparisonDto, snap: ChangesSnapshotDto | null, counted: boolean): PickerItem[] {
  const known = snap !== null && snap.state === 'ok' ? snap : null;
  const base = baseInUse(comparison, known?.defaultBase ?? null);
  const name = base === null ? null : branchName(base);
  const unknown = snap === null ? TEXT.loading : TEXT.couldNotRead;
  const unborn = known !== null && !known.hasCommits;
  const blocked = unborn ? TEXT.noCommitsYet : known !== null && base === null ? TEXT.noBase : undefined;
  const count = counted ? (known?.commitCount ?? null) : null;
  const noneSince = blocked === undefined && count === 0 && name !== null ? TEXT.noCommitsSince(name) : undefined;
  return [
    { key: 'uncommitted', label: TEXT.uncommitted, detail: TEXT.uncommittedDetail(known?.uncommitted ?? null) },
    { key: 'all', label: TEXT.all, detail: blocked ?? (name === null ? unknown : TEXT.vs(name)), disabled: blocked !== undefined },
    { key: 'branches', label: TEXT.against, detail: unborn ? TEXT.noCommitsYet : (name ?? (known === null ? unknown : TEXT.notSet)), disabled: unborn, opens: true, separatorBefore: true },
    {
      key: 'commits',
      label: TEXT.commits,
      detail: blocked ?? noneSince ?? (known === null ? unknown : counted ? undefined : TEXT.loading),
      end: count !== null && count > 0 ? String(count) : undefined,
      disabled: blocked !== undefined || noneSince !== undefined,
      opens: true,
    },
  ];
}

// The comparison trigger and its popover (104): what the changes are compared with.
export function ComparePicker({
  scope,
  worktree,
  comparison,
  value,
  snap,
  counted,
  triggerRef,
  onChoose,
}: {
  scope: ShellScopeDto;
  worktree: string | null;
  comparison: ComparisonDto;
  // The comparison in words.
  value: string;
  // The last read, also of the previous comparison while the next one loads.
  snap: ChangesSnapshotDto | null;
  // Whether that read was for the base of `comparison`.
  counted: boolean;
  triggerRef: { current: HTMLButtonElement | null };
  onChoose(next: ComparisonDto): void;
}) {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<Level>('menu');
  // The item that gets focus when the first level shows.
  const [focusKey, setFocusKey] = useState('uncommitted');
  const returnFocus = useRef(false);
  const items = menuItems(comparison, snap, counted);
  const checkedKey = comparison.view === 'commit' ? 'commits' : comparison.view;

  function show(): void {
    const enabled = items.some((item) => item.key === checkedKey && !item.disabled);
    setFocusKey(enabled ? checkedKey : 'uncommitted');
    setLevel('menu');
    setOpen(true);
  }

  function close(): void {
    returnFocus.current = true;
    setOpen(false);
  }

  // The open popover holds focus inside, so the trigger takes it back after the popover is gone.
  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    triggerRef.current?.focus();
  }, [open, triggerRef]);

  function choose(next: ComparisonDto): void {
    close();
    onChoose(next);
  }

  function back(): void {
    setFocusKey(level);
    setLevel('menu');
  }

  const base = baseInUse(comparison, snap?.defaultBase ?? null);
  return (
    <>
      <Button
        ref={(el) => {
          triggerRef.current = el;
          el?.setAttribute('aria-haspopup', 'dialog');
        }}
        className="select__trigger changes-compare"
        aria-label={TEXT.triggerLabel(value)}
        aria-expanded={open}
        title={value}
        isDisabled={snap === null}
        onPress={() => (open ? close() : show())}
      >
        <span className="select__value">{value}</span>
        <Icon name="chevron-down" className="select__chevron" />
      </Button>
      <PickerPopover label={TEXT.dialog} triggerRef={triggerRef} isOpen={open} onClose={() => setOpen(false)}>
        {level === 'menu' ? (
          <PickerMenu
            label={TEXT.dialog}
            items={items}
            checkedKey={checkedKey}
            focusKey={focusKey}
            onEscape={close}
            onChoose={(key) => {
              if (key === 'branches' || key === 'commits') setLevel(key);
              else choose({ view: key === 'all' ? 'all' : 'uncommitted', base: comparison.base, commit: null });
            }}
          />
        ) : null}
        {level === 'branches' ? (
          <BranchLevel scope={scope} worktree={worktree} base={base} onBack={back} onPick={(ref) => choose({ view: 'all', base: ref, commit: null })} />
        ) : null}
        {level === 'commits' ? (
          <CommitLevel
            scope={scope}
            worktree={worktree}
            base={comparison.base}
            shown={comparison.commit?.id ?? null}
            onBack={back}
            onPick={(commit) => choose({ view: 'commit', base: comparison.base, commit })}
          />
        ) : null}
      </PickerPopover>
    </>
  );
}

// One read per opening of a list level, and one more per Try again.
function useList<T>(read: () => Promise<T>): { state: { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; value: T }; retry(): void } {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; value: T }>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    readRef.current().then(
      (value) => {
        if (!cancelled) setState({ kind: 'ready', value });
      },
      (err: unknown) => {
        if (!cancelled) setState({ kind: 'error', message: TEXT.listError(err instanceof Error ? err.message : String(err)) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  return { state, retry: () => setAttempt((n) => n + 1) };
}

function contentOf<T>(state: ReturnType<typeof useList<T>>['state'], rows: (value: T) => PickerRow[]): PickerRows {
  if (state.kind === 'loading') return { state: 'loading' };
  if (state.kind === 'error') return { state: 'error', message: state.message };
  return { state: 'ready', rows: rows(state.value) };
}

function BranchLevel({ scope, worktree, base, onBack, onPick }: { scope: ShellScopeDto; worktree: string | null; base: string | null; onBack(): void; onPick(ref: string): void }) {
  const { state, retry } = useList(() => window.seh.changes.branches(scope, worktree));
  const content = contentOf(state, ({ branches, defaultBase }) =>
    branches.map((ref) => {
      const name = branchName(ref);
      return { id: ref, label: name, title: name, search: name.toLowerCase(), chip: ref === defaultBase ? TEXT.defaultChip : undefined, selected: ref === base };
    }),
  );
  return <PickerList title={TEXT.against} searchLabel={TEXT.searchBranches} loadingText={TEXT.loadingBranches} noMatch={TEXT.noBranches} content={content} onPick={onPick} onBack={onBack} onRetry={retry} />;
}

function CommitLevel({ scope, worktree, base, shown, onBack, onPick }: { scope: ShellScopeDto; worktree: string | null; base: string | null; shown: string | null; onBack(): void; onPick(commit: CommitDto): void }) {
  const { state, retry } = useList(() => window.seh.changes.commits(scope, base, worktree));
  const content = contentOf(state, (commits) =>
    commits.map((commit) => ({
      id: commit.id,
      label: commit.subject,
      title: `${commit.subject} (${commit.short})`,
      search: `${commit.subject}\n${commit.id}`.toLowerCase(),
      end: commit.short,
      selected: commit.id === shown,
    })),
  );
  return (
    <PickerList
      title={TEXT.commits}
      searchLabel={TEXT.searchCommits}
      loadingText={TEXT.loadingCommits}
      noMatch={TEXT.noCommitsMatch}
      content={content}
      onPick={(id) => {
        const commit = state.kind === 'ready' ? state.value.find((c) => c.id === id) : undefined;
        if (commit !== undefined) onPick(commit);
      }}
      onBack={onBack}
      onRetry={retry}
    />
  );
}
