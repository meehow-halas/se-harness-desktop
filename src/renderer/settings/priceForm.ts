import type { PriceOverrideDto, ShippedPriceDto } from '../../shared/api';

// The price dialog's form (015 D13). Pure: the checks and the mapping to and from the 013 override shape.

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

export const PRICE_FIELDS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

export const PRICE_ERROR = 'Enter a number of 0 or more, for example 3.00.';

export const EMPTY_FORM: PriceForm = { provider: '', model: '', input: '', cacheWrite5m: '', cacheWrite1h: '', cacheRead: '', output: '' };

// A form for a new price of one provider and model (a "Set price…" from a model that has records without a price).
export function formForModel(provider: string, model: string): PriceForm {
  return { ...EMPTY_FORM, provider, model };
}

// The form for an existing override (Edit, or Update when a price already exists for the same provider and model).
export function formFromPrice(p: PriceOverrideDto): PriceForm {
  const text = (v: number | null): string => (v === null ? '' : String(v));
  return {
    provider: p.provider,
    model: p.model,
    input: text(p.input),
    cacheWrite5m: text(p.cacheWrite5m),
    cacheWrite1h: text(p.cacheWrite1h),
    cacheRead: text(p.cacheRead),
    output: text(p.output),
  };
}

// A price is a plain decimal number: digits with an optional fraction ("3", "3.00"). Hex, exponents and signs are refused.
const DECIMAL = /^\d+(\.\d+)?$/;

export const AT_LEAST_ONE_PRICE = 'Enter at least one price.';

// Checks the form. Provider and model are required. Each price is optional, but at least one must be given; a given
// price is a non-negative decimal. Errors are per field, so each one is linked to its control.
export function validatePriceForm(form: PriceForm): { ok: true; price: PriceOverrideDto } | { ok: false; errors: PriceFormErrors } {
  const errors: PriceFormErrors = {};
  const provider = form.provider.trim();
  const model = form.model.trim();
  if (provider === '') errors.provider = 'Enter a provider.';
  if (model === '') errors.model = 'Enter a model.';
  const values: Record<PriceField, number | null> = { input: null, cacheWrite5m: null, cacheWrite1h: null, cacheRead: null, output: null };
  for (const key of PRICE_FIELDS) {
    const raw = form[key].trim();
    if (raw === '') continue;
    if (DECIMAL.test(raw)) {
      values[key] = Number(raw);
    } else {
      errors[key] = PRICE_ERROR;
    }
  }
  if (PRICE_FIELDS.every((key) => values[key] === null) && Object.keys(errors).length === 0) {
    errors.input = AT_LEAST_ONE_PRICE;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, price: { provider, model, ...values } };
}

// The read-only shipped price line in the dialog (015 D13): the shipped version and each price, or the no-price note.
export function shippedText(s: ShippedPriceDto): string {
  if (s.price === null) return 'No shipped price for this model.';
  const shown = (v: number | null): string => (v === null ? '—' : String(v));
  const p = s.price;
  return `Shipped price (version ${s.version}): input ${shown(p.input)}, cache write 5 min ${shown(p.cacheWrite5m)}, cache write 1 hour ${shown(p.cacheWrite1h)}, cache read ${shown(p.cacheRead)}, output ${shown(p.output)} USD per million tokens.`;
}

// The success toast (015 D14): the repriced count, or the note when no earlier record used this model.
export function saveToastText(repriced: number): string {
  return repriced === 0 ? 'Price saved. No earlier records used this model.' : `Price saved. ${repriced} records repriced.`;
}
