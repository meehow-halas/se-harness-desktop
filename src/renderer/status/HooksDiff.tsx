import type { CursorHooksOfferDto } from '../../shared/api';

type PlanOffer = Extract<CursorHooksOfferDto, { kind: 'plan' }>;

// Read-only diff of `.cursor/hooks.json` (010 D3). Real file text; added and removed lines are marked by the sign and by
// visually hidden words, not by colour alone. A keyboard-focusable scroll area with an accessible name.
export function HooksDiff(props: { offer: PlanOffer; name: string }) {
  const { offer, name } = props;
  return (
    <div className="hooks-diff" role="region" aria-label={`Changes to ${name}`} tabIndex={0}>
      <p className="hooks-diff-heading">{offer.created ? 'New file' : 'Existing entries are kept as they are'}</p>
      <div className="hooks-diff-lines">
        {offer.lines.map((line, i) => (
          <div key={i} className={`hooks-diff-line hooks-diff-${line.mark === '+' ? 'added' : line.mark === '-' ? 'removed' : 'context'}`}>
            <span aria-hidden="true">{line.mark}</span>
            {line.mark === '+' && <span className="sr-only">added: </span>}
            {line.mark === '-' && <span className="sr-only">removed: </span>}
            <span>{line.text || ' '}</span>
          </div>
        ))}
      </div>
      {offer.truncated && <p className="hooks-diff-note">Showing the first 200 of {offer.totalLines} lines.</p>}
    </div>
  );
}
