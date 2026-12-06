import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { PriceOverrideDto, UnpricedPairDto } from '../../shared/api';
import { PriceDialog, type PriceDialogStart } from './PriceDialog';
import { priceDialogStart } from './priceDialogStart';
import { saveToastText } from './priceForm';
import { RowMenu } from '../ui/RowMenu';
import { Banner } from '../ui/Banner';
import { EmptyState } from '../ui/EmptyState';
import { SkeletonRows } from '../ui/Skeleton';

// Settings > Prices (015 D12, D14; 013 Q5, Q7). Two lists: the models that have records without a price, and the
// user's prices. Shipped prices are not listed here. A save reprices in one operation (013), then a toast says how many.

interface Loaded {
  overrides: PriceOverrideDto[];
  unpriced: UnpricedPairDto[];
}

type LoadState = { state: 'loading' } | { state: 'ready'; data: Loaded } | { state: 'error'; reason: string };

function errorReason(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Remove confirmation (D14): Cancel has the focus, and the text says priced records keep their cost.
function RemoveConfirm({ price, busy, onCancel, onRemove }: { price: PriceOverrideDto; busy: boolean; onCancel(): void; onRemove(): void }) {
  return (
    <div role="group" aria-label={`Remove price for ${price.model}`} className="remove-confirm">
      <p>{`Remove your price for ${price.model}?`}</p>
      <p>Records already priced keep their cost. New records without a shipped price will show &apos;No price&apos;.</p>
      <button type="button" autoFocus onClick={onCancel} disabled={busy}>
        Cancel
      </button>{' '}
      <button type="button" className="destructive" onClick={onRemove} disabled={busy} aria-busy={busy}>
        {busy ? 'Removing…' : 'Remove price'}
      </button>
    </div>
  );
}

export function PricesView() {
  const [load, setLoad] = useState<LoadState>({ state: 'loading' });
  const [dialog, setDialog] = useState<PriceDialogStart | null>(null);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  // A price dialog that could not be prepared: it stays until Retry succeeds or another price is opened.
  const [openError, setOpenError] = useState<{ provider: string; model: string; reason: string } | null>(null);
  const [removing, setRemoving] = useState<PriceOverrideDto | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  // A ref, so a second click before the next render cannot start a second remove.
  const removeInFlight = useRef(false);
  // Overlapping refreshes (after a save or a remove) can resolve out of order: only the newest may write.
  const latest = useRef(0);

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refresh = useCallback(() => {
    const seq = ++latest.current;
    setLoad((prev) => (prev.state === 'ready' ? prev : { state: 'loading' }));
    Promise.all([window.seh.prices.overrides(), window.seh.prices.unpriced()]).then(
      ([overrides, unpriced]) => {
        if (seq === latest.current) setLoad({ state: 'ready', data: { overrides, unpriced } });
      },
      (err: unknown) => {
        if (seq === latest.current) setLoad({ state: 'error', reason: errorReason(err) });
      },
    );
  }, []);

  useEffect(() => refresh(), [refresh]);

  // The shipped table version, for the note. Without it the note still says the shipped prices are read-only.
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    window.seh.prices.shippedVersion().then(
      (v) => {
        if (live) setVersion(v);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  async function openDialog(provider: string, model: string) {
    setOpenError(null);
    try {
      setDialog(await priceDialogStart(provider, model));
    } catch (err) {
      setOpenError({ provider, model, reason: errorReason(err) });
    }
  }

  async function remove(price: PriceOverrideDto) {
    if (removeInFlight.current) return;
    removeInFlight.current = true;
    setRemoveBusy(true);
    try {
      await window.seh.prices.remove(price.provider, price.model);
      setRemoving(null);
      setRemoveError(null);
      refresh();
    } catch (err) {
      setRemoveError(`Could not remove the price. ${errorReason(err)}`);
    } finally {
      removeInFlight.current = false;
      setRemoveBusy(false);
    }
  }

  const data = load.state === 'ready' ? load.data : null;
  const suggestions = data ? [...data.unpriced, ...data.overrides] : [];

  return (
    <section aria-label="Prices" aria-busy={load.state === 'loading'}>
      <h2>Prices</h2>
      <p>{`Prices are API price equivalents per million tokens. Shipped prices are read-only${version === null ? '' : ` (version ${version})`}. Your prices override them.`}</p>

      {load.state === 'error' ? (
        <Banner tone="error" role="alert">
          <p>{`Could not load prices. ${load.reason}`}</p>
          <button type="button" onClick={refresh}>
            Retry
          </button>
        </Banner>
      ) : null}

      <div className="card">
        <h3>Needs a price</h3>
        {load.state === 'loading' ? (
          <SkeletonRows count={1} label="Loading models" status="Loading models…" />
        ) : null}
        {data !== null && data.unpriced.length === 0 ? <EmptyState icon="check-circle" text="Every model in your history has a price." /> : null}
        {data !== null && data.unpriced.length > 0 ? (
          <ul className="price-rows">
            {data.unpriced.map((p) => (
              <li key={`${p.provider}/${p.model}`}>
                <span>{`${p.provider} · ${p.model}: ${p.records} ${p.records === 1 ? 'record' : 'records'}`}</span>{' '}
                <button type="button" onClick={() => void openDialog(p.provider, p.model)}>
                  Set price…<span className="visually-hidden"> for {p.model}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="card card--wide">
        <h3>Your prices</h3>
        {load.state === 'loading' ? (
          <SkeletonRows count={1} label="Loading your prices" status="Loading your prices…" />
        ) : null}
        {data !== null && data.overrides.length === 0 ? <EmptyState icon="info" text="No custom prices yet." /> : null}
        {data !== null && data.overrides.length > 0 ? (
          <div className="cost-table-wrap">
          <table className="price-table">
            <caption className="visually-hidden">Your prices, USD per million tokens</caption>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Model</th>
                <th scope="col">Input</th>
                <th scope="col">Cache write 5m</th>
                <th scope="col">Cache write 1h</th>
                <th scope="col">Cache read</th>
                <th scope="col">Output</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.overrides.map((o) => {
                const key = `${o.provider}/${o.model}`;
                return (
                  <Fragment key={key}>
                    <tr>
                      <td>{o.provider}</td>
                      <td>{o.model}</td>
                      <td>{o.input ?? '—'}</td>
                      <td>{o.cacheWrite5m ?? '—'}</td>
                      <td>{o.cacheWrite1h ?? '—'}</td>
                      <td>{o.cacheRead ?? '—'}</td>
                      <td>{o.output ?? '—'}</td>
                      <td>
                        <RowMenu
                          label={`Actions for ${o.model}`}
                          items={[
                            { key: 'edit', label: 'Edit', ariaLabel: `Edit price for ${o.model}`, onSelect: () => void openDialog(o.provider, o.model) },
                            {
                              key: 'remove',
                              label: 'Remove…',
                              ariaLabel: `Remove… price for ${o.model}`,
                              danger: true,
                              separatorBefore: true,
                              onSelect: () => {
                                setRemoving(o);
                                setRemoveError(null);
                              },
                            },
                          ]}
                        />
                      </td>
                    </tr>
                    {removing !== null && removing.provider === o.provider && removing.model === o.model ? (
                      <tr>
                        <td colSpan={8}>
                          <RemoveConfirm price={o} busy={removeBusy} onCancel={() => setRemoving(null)} onRemove={() => void remove(o)} />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          </div>
        ) : null}
        {openError !== null ? (
          <Banner tone="error" role="alert">
            <p>{`Could not open the price. ${openError.reason}`}</p>
            <button type="button" onClick={() => void openDialog(openError.provider, openError.model)}>
              Retry
            </button>
          </Banner>
        ) : null}
        {removeError !== null ? (
          <Banner tone="error" role="alert">
            <p>{removeError}</p>
          </Banner>
        ) : null}
      </div>

      {dialog !== null ? (
        <PriceDialog
          start={dialog}
          suggestions={suggestions}
          onClose={() => setDialog(null)}
          onSaved={(repriced) => {
            setDialog(null);
            setToast({ text: saveToastText(repriced), n: Date.now() });
            refresh();
          }}
        />
      ) : null}
      {toast !== null ? (
        <p key={toast.n} role="status" className="help">
          {toast.text}
        </p>
      ) : null}
    </section>
  );
}
