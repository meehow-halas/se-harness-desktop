import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { PriceOverrideDto, UnpricedPairDto } from '../../shared/api';
import { Field } from '../projects/dialogs';

// Settings > Prices (013 Q5, Q7): the user's price overrides, and the models whose records have no price yet.

export interface PriceForm {
  provider: string;
  model: string;
  input: string;
  cacheWrite5m: string;
  cacheWrite1h: string;
  cacheRead: string;
  output: string;
}

export type PriceFormErrors = Partial<Record<keyof PriceForm, string>>;

const PRICE_FIELDS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'] as const;

// Checks the form. A price must be a non-negative number; provider and model must be filled in.
export function validatePriceForm(form: PriceForm): { ok: true; price: PriceOverrideDto } | { ok: false; errors: PriceFormErrors } {
  const errors: PriceFormErrors = {};
  if (form.provider.trim() === '') errors.provider = 'Enter the provider.';
  if (form.model.trim() === '') errors.model = 'Enter the model.';
  const values: Partial<Record<(typeof PRICE_FIELDS)[number], number>> = {};
  for (const key of PRICE_FIELDS) {
    const raw = form[key].trim();
    const n = Number(raw);
    if (raw === '' || !Number.isFinite(n) || n < 0) {
      errors[key] = 'Enter a price of 0 or more, in USD per million tokens.';
    } else {
      values[key] = n;
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    price: {
      provider: form.provider.trim(),
      model: form.model.trim(),
      input: values.input as number,
      cacheWrite5m: values.cacheWrite5m as number,
      cacheWrite1h: values.cacheWrite1h as number,
      cacheRead: values.cacheRead as number,
      output: values.output as number,
    },
  };
}

const EMPTY: PriceForm = { provider: '', model: '', input: '', cacheWrite5m: '', cacheWrite1h: '', cacheRead: '', output: '' };

export function PricesView() {
  const [overrides, setOverrides] = useState<PriceOverrideDto[] | null>(null);
  const [unpriced, setUnpriced] = useState<UnpricedPairDto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<PriceForm>(EMPTY);
  const [errors, setErrors] = useState<PriceFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [o, u] = await Promise.all([window.seh.prices.overrides(), window.seh.prices.unpriced()]);
      setOverrides(o);
      setUnpriced(u);
      setLoadError(null);
    } catch (err) {
      setLoadError(`Could not load prices. ${err instanceof Error ? err.message : String(err)}`);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function setField(key: keyof PriceForm, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function useUnpriced(pair: UnpricedPairDto) {
    setForm({ ...EMPTY, provider: pair.provider, model: pair.model });
    setErrors({});
    setSaveError(null);
    setNotice(null);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const checked = validatePriceForm(form);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    setSaveError(null);
    try {
      const { repriced } = await window.seh.prices.save(checked.price);
      setNotice(`Price saved. ${repriced} record${repriced === 1 ? '' : 's'} repriced.`);
      setForm(EMPTY);
      await refresh();
    } catch (err) {
      setSaveError(`Could not save the price. ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove(o: PriceOverrideDto) {
    try {
      await window.seh.prices.remove(o.provider, o.model);
      setConfirmRemove(null);
      setNotice(`Price removed for ${o.model}. Records already priced keep their cost.`);
      await refresh();
    } catch (err) {
      setSaveError(`Could not remove the price. ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <section aria-label="Prices" aria-busy={overrides === null && loadError === null}>
      <h2>Prices</h2>
      <p>Costs are API price equivalents in USD per million tokens. A record without a price shows no cost.</p>
      {loadError !== null ? (
        <div role="alert" className="banner">
          <p>{loadError}</p>
        </div>
      ) : null}

      <h3>Models without a price</h3>
      {unpriced === null ? null : unpriced.length === 0 ? (
        <p>Every record has a price.</p>
      ) : (
        <ul>
          {unpriced.map((p) => (
            <li key={`${p.provider}/${p.model}`}>
              {`${p.provider} · ${p.model}: ${p.records} record${p.records === 1 ? '' : 's'}`}{' '}
              <button type="button" onClick={() => useUnpriced(p)} aria-label={`Set price for ${p.model}`}>
                Set price
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3>Your prices</h3>
      {overrides === null ? null : overrides.length === 0 ? (
        <p>No prices set yet.</p>
      ) : (
        <table>
          <caption className="visually-hidden">Prices you set, USD per million tokens</caption>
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
            {overrides.map((o) => {
              const key = `${o.provider}/${o.model}`;
              return (
                <tr key={key}>
                  <td>{o.provider}</td>
                  <td>{o.model}</td>
                  <td>{o.input}</td>
                  <td>{o.cacheWrite5m}</td>
                  <td>{o.cacheWrite1h}</td>
                  <td>{o.cacheRead}</td>
                  <td>{o.output}</td>
                  <td>
                    {confirmRemove === key ? (
                      <>
                        <span>{`Remove the price for ${o.model}? Records already priced keep their cost. `}</span>
                        <button type="button" onClick={() => void remove(o)}>
                          Remove price
                        </button>{' '}
                        <button type="button" onClick={() => setConfirmRemove(null)}>
                          Keep price
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmRemove(key)} aria-label={`Remove price for ${o.model}`}>
                        Remove…
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h3>Set a price</h3>
      <form onSubmit={(e) => void save(e)} noValidate>
        <Field id="price-provider" label="Provider" error={errors.provider ?? null}>
          <input id="price-provider" value={form.provider} onChange={(e) => setField('provider', e.target.value)} />
        </Field>
        <Field id="price-model" label="Model" error={errors.model ?? null}>
          <input id="price-model" value={form.model} onChange={(e) => setField('model', e.target.value)} />
        </Field>
        <Field id="price-input" label="Input (USD per million tokens)" error={errors.input ?? null}>
          <input id="price-input" inputMode="decimal" value={form.input} onChange={(e) => setField('input', e.target.value)} />
        </Field>
        <Field id="price-cw5m" label="Cache write 5 min (USD per million tokens)" error={errors.cacheWrite5m ?? null}>
          <input id="price-cw5m" inputMode="decimal" value={form.cacheWrite5m} onChange={(e) => setField('cacheWrite5m', e.target.value)} />
        </Field>
        <Field id="price-cw1h" label="Cache write 1 hour (USD per million tokens)" error={errors.cacheWrite1h ?? null}>
          <input id="price-cw1h" inputMode="decimal" value={form.cacheWrite1h} onChange={(e) => setField('cacheWrite1h', e.target.value)} />
        </Field>
        <Field id="price-cr" label="Cache read (USD per million tokens)" error={errors.cacheRead ?? null}>
          <input id="price-cr" inputMode="decimal" value={form.cacheRead} onChange={(e) => setField('cacheRead', e.target.value)} />
        </Field>
        <Field id="price-output" label="Output (USD per million tokens)" error={errors.output ?? null}>
          <input id="price-output" inputMode="decimal" value={form.output} onChange={(e) => setField('output', e.target.value)} />
        </Field>
        {saveError !== null ? (
          <div role="alert" className="banner">
            <p>{saveError}</p>
          </div>
        ) : null}
        {notice !== null ? <p role="status">{notice}</p> : null}
        <button type="submit" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save price and reprice'}
        </button>
      </form>
    </section>
  );
}
