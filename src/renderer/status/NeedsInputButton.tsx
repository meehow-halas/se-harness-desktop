import { useState } from 'react';
import type { ProjectDto, StatusSummaryDto } from '../../shared/api';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { collectNeedsInput, needsInputCount, needsInputLabel, type NeedsInputEntry, type NeedsInputSource } from './needsInput';
import { Button } from '../ui/Button';

// The sidebar button for sessions that need input (017): hidden when there are none; with one it opens it at once; with
// more it opens a list, and choosing a row opens that session, in whatever project it is.
export function NeedsInputButton({
  chord,
  projects,
  summary,
  source,
  onOpen,
  onError,
}: {
  // The chord of "Next session needing input" (018), shown in the tooltip.
  chord?: string;
  projects: readonly ProjectDto[];
  summary: StatusSummaryDto | null;
  source: NeedsInputSource;
  onOpen(entry: NeedsInputEntry): void;
  onError(text: string): void;
}) {
  const menu = useMenu();
  const [entries, setEntries] = useState<NeedsInputEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const count = needsInputCount(summary, projects);
  if (count === 0 || summary === null) return null;

  async function activate(button: HTMLButtonElement) {
    if (menu.isOpen) {
      menu.close();
      return;
    }
    if (loading || summary === null) return;
    setLoading(true);
    try {
      const found = await collectNeedsInput(projects, summary, source);
      if (found.length === 1) onOpen(found[0]);
      else if (found.length > 1) {
        setEntries(found);
        menu.toggleFrom(button);
      } else onError('No session needs input any more.');
    } catch {
      onError('Could not read the sessions that need input.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button type="button" className="needs-input" title={chord ? `Next session needing input (${chord})` : undefined} aria-haspopup={count > 1 ? 'menu' : undefined} aria-busy={loading} onPress={(e) => void activate((e.target as HTMLButtonElement))}>
        <Icon name="bell" />
        <span>{needsInputLabel(count)}</span>
      </Button>
      <Menu
        menu={menu}
        label="Sessions that need input"
        items={entries.map((entry) => ({
          key: entry.sessionId,
          label: entry.sessionName,
          detail: `${entry.place} · ${entry.statusText}`,
          onSelect: () => onOpen(entry),
        }))}
      />
    </>
  );
}
