import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import type { PriceOverrideDto, ShippedPriceDto } from '../../shared/api';
import { Modal } from '../ui/Dialog';
import { ComboBox, TextField } from '../ui/Forms';
import {
  formForModel,
  formFromPrice,
  PRICE_FIELDS,
  shippedText,
  validatePriceForm,
  type PriceField,
  type PriceForm,
  type PriceFormErrors,
} from './priceForm';
import { Banner } from '../ui/Banner';
import { SkeletonRows } from '../ui/Skeleton';
import { Button } from '../ui/Button';

// The price dialog (015 D13, D14): Set price, or Edit (Update) when an override exists for the same provider and model.
// Saving reprices the records that had no price, in one operation with the override (013 save action).

export interface PriceDialogStart {
  provider: string;
  model: string;
  // The existing override for the same provider and model, or null for a new price.
  price: PriceOverrideDto | null;
}

export interface PriceDialogProps {
  start: PriceDialogStart;
  // Providers and models seen in the usage records (suggestions only; any text is allowed).
  suggestions: ReadonlyArray<{ provider: string; model: string }>;
  onClose(): void;
  onSaved(repriced: number): void;
}

const PRICE_LABELS: Record<PriceField, string> = {
  input: 'Input (USD per million tokens)',
  cacheWrite5m: 'Cache write 5 min (USD per million tokens)',
  cacheWrite1h: 'Cache write 1 hour (USD per million tokens)',
  cacheRead: 'Cache read (USD per million tokens)',
  output: 'Output (USD per million tokens)',
};

export type ShipState = { state: 'idle' } | { state: 'loading' } | { state: 'ready'; dto: ShippedPriceDto } | { state: 'error'; reason: string };

// The shipped price under the fields, in each of its states (017).
export function ShippedLine({ state, onRetry }: { state: ShipState; onRetry(): void }) {
  if (state.state === 'loading') return <SkeletonRows count={1} label="Shipped price" status="Loading shipped price…" />;
  if (state.state === 'error') {
    return (
      <Banner tone="error" role="alert">
        <p>{`Could not load the shipped price. ${state.reason}`}</p>
        <Button type="button" onPress={onRetry}>
          Retry
        </Button>
      </Banner>
    );
  }
  return <p className="field-hint">{state.state === 'idle' ? 'Enter a provider and model to see the shipped price.' : shippedText(state.dto)}</p>;
}

const CACHE_5M_HINT ="Also used for cache writes whose duration is unknown, such as Cursor's.";
const FIXED_NOTE = 'Applies to all dates, any context size, standard mode.';

export function PriceDialog({ start, suggestions, onClose, onSaved }: PriceDialogProps) {
  const ids = useId();
  const [form, setForm] = useState<PriceForm>(() => (start.price ? formFromPrice(start.price) : formForModel(start.provider, start.model)));
  // Save stays disabled until the form is valid, so an error shows for a field the user has left or typed into (D13:
  // each error under its field). An empty field the user has not visited shows no error yet.
  const [touched, setTouched] = useState<Set<keyof PriceForm>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const isEdit = start.price !== null;

  // The shipped price for the provider and model typed in the form (read-only, 015 D13). Follows the fields, since a new
  // price can name another model.
  const [shipped, setShipped] = useState<ShipState>({ state: 'idle' });
  const [shipAttempt, setShipAttempt] = useState(0);
  const shipProvider = form.provider.trim();
  const shipModel = form.model.trim();
  useEffect(() => {
    if (shipProvider === '' || shipModel === '') {
      setShipped({ state: 'idle' });
      return;
    }
    let live = true;
    setShipped({ state: 'loading' });
    window.seh.prices.shipped(shipProvider, shipModel).then(
      (dto) => {
        if (live) setShipped({ state: 'ready', dto });
      },
      (err: unknown) => {
        if (live) setShipped({ state: 'error', reason: err instanceof Error ? err.message : String(err) });
      },
    );
    return () => {
      live = false;
    };
  }, [shipProvider, shipModel, shipAttempt]);

  const checked = useMemo(() => validatePriceForm(form), [form]);
  const errors: PriceFormErrors = checked.ok ? {} : checked.errors;
  const shownError = (key: keyof PriceForm): string | null => {
    const error = errors[key];
    const visible = touched.has(key) || form[key].trim() !== '';
    return visible && error !== undefined ? error : null;
  };

  function setField(key: keyof PriceForm, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function blur(key: keyof PriceForm) {
    setTouched((t) => new Set(t).add(key));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving || !checked.ok) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { repriced } = await window.seh.prices.save(checked.price);
      onSaved(repriced);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  const providers = [...new Set(suggestions.map((s) => s.provider))];
  const models = [...new Set(suggestions.map((s) => s.model))];

  return (
    <Modal title={isEdit ? 'Edit price' : 'Set price'} onClose={onClose} busy={saving} wide>
      <form onSubmit={(e) => void save(e)} noValidate>
        {/* 024 A18: two columns, read left to right and top to bottom, so the dialog fits 1000 x 640 without scrolling. */}
        <div className="price-form-grid">
          <ComboBox
            id={`${ids}-provider`}
            label="Provider"
            inputValue={form.provider}
            onInputChange={(value) => setField('provider', value)}
            onBlur={() => blur('provider')}
            options={providers.map((p) => ({ id: p, label: p }))}
            error={shownError('provider')}
            readOnly={isEdit}
            autoFocus
          />
          <ComboBox
            id={`${ids}-model`}
            label="Model"
            inputValue={form.model}
            onInputChange={(value) => setField('model', value)}
            onBlur={() => blur('model')}
            options={models.map((m) => ({ id: m, label: m }))}
            error={shownError('model')}
            readOnly={isEdit}
          />
          {PRICE_FIELDS.map((key) => (
            <TextField
              key={key}
              id={`${ids}-${key}`}
              label={PRICE_LABELS[key]}
              value={form[key]}
              inputMode="decimal"
              onChange={(value) => setField(key, value)}
              onBlur={() => blur(key)}
              error={shownError(key)}
              hint={key === 'cacheWrite5m' ? CACHE_5M_HINT : undefined}
            />
          ))}
        </div>
        <ShippedLine state={shipped} onRetry={() => setShipAttempt((n) => n + 1)} />
        <p className="field-hint">{FIXED_NOTE}</p>
        {saveError !== null ? (
          <Banner tone="error" role="alert">
            <p>{`Could not save the price. ${saveError}. Nothing was changed.`}</p>
            <Button type="submit" className="primary" isDisabled={saving}>
              Try again
            </Button>
          </Banner>
        ) : null}
        <div className="modal-actions">
          <Button className="dialog-cancel" type="button" onPress={onClose} isDisabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="primary" isDisabled={!checked.ok || saving} aria-busy={saving}>
            {saving ? 'Saving…' : isEdit ? 'Update' : 'Save price'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
