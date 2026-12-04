import { afterEach, describe, expect, it } from 'vitest';
import type { PriceOverrideDto } from '../../src/shared/api';
import { AT_LEAST_ONE_PRICE, formForModel, formFromPrice, PRICE_ERROR, saveToastText, shippedText, validatePriceForm, type PriceForm } from '../../src/renderer/settings/priceForm';
import { priceDialogStart } from '../../src/renderer/settings/priceDialogStart';

const ok: PriceForm = { provider: ' unknown ', model: 'composer-2.5', input: '2', cacheWrite5m: '2.5', cacheWrite1h: '4', cacheRead: '0.1', output: '10' };

const overrideA: PriceOverrideDto = { provider: 'unknown', model: 'composer-2.5', input: 2, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1, output: 10 };
const overrideB: PriceOverrideDto = { provider: 'cursor', model: 'composer-2.5', input: 1, cacheWrite5m: 1, cacheWrite1h: 2, cacheRead: 0.05, output: 5 };

describe('Settings > Prices form (013 Q5, 015 D13)', () => {
  it('a complete form becomes a price with trimmed names and numeric prices', () => {
    expect(validatePriceForm(ok)).toEqual({
      ok: true,
      price: { provider: 'unknown', model: 'composer-2.5', input: 2, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1, output: 10 },
    });
  });

  it('a negative, empty, non-decimal or exponent price is an error on its own field', () => {
    const r = validatePriceForm({ ...ok, input: '-1', output: '', cacheRead: 'abc', cacheWrite1h: '1e3', cacheWrite5m: '0x10' });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error('unreachable');
    // An empty price is not an error any more (015 D13: at least one is required, the others are optional).
    expect(Object.keys(r.errors).sort()).toEqual(['cacheRead', 'cacheWrite1h', 'cacheWrite5m', 'input']);
    expect(r.errors.input).toBe(PRICE_ERROR);
    expect(PRICE_ERROR).toBe('Enter a number of 0 or more, for example 3.00.');
  });

  it('a zero price is allowed; a blank provider or model is refused with the spec text', () => {
    expect(validatePriceForm({ ...ok, cacheRead: '0' }).ok).toBe(true);
    const r = validatePriceForm({ ...ok, provider: '  ', model: '' });
    if (r.ok) throw new Error('unreachable');
    expect(r.errors).toMatchObject({ provider: 'Enter a provider.', model: 'Enter a model.' });
  });

  it('an override maps to a form with every price as text, and a new model fills provider and model only', () => {
    expect(formFromPrice(overrideB)).toEqual({
      provider: 'cursor',
      model: 'composer-2.5',
      input: '1',
      cacheWrite5m: '1',
      cacheWrite1h: '2',
      cacheRead: '0.05',
      output: '5',
    });
    expect(formForModel('unknown', 'm')).toEqual({ provider: 'unknown', model: 'm', input: '', cacheWrite5m: '', cacheWrite1h: '', cacheRead: '', output: '' });
  });
});

describe('priceDialogStart: Edit for the same provider and model, Set price otherwise (015 D13)', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });

  function stubOverrides(list: PriceOverrideDto[]): void {
    Object.assign(globalThis, { window: { seh: { prices: { overrides: () => Promise.resolve(list) } } } });
  }

  it('picks the override of the same pair, not of another provider with the same model', async () => {
    stubOverrides([overrideA, overrideB]);
    expect((await priceDialogStart('cursor', 'composer-2.5')).price).toEqual(overrideB);
    expect((await priceDialogStart('unknown', 'composer-2.5')).price).toEqual(overrideA);
  });

  it('gives no override for a pair with no price yet', async () => {
    stubOverrides([overrideA]);
    expect(await priceDialogStart('unknown', 'other-model')).toEqual({ provider: 'unknown', model: 'other-model', price: null });
    expect((await priceDialogStart('cursor', 'composer-2.5')).price).toBeNull();
  });
});

describe('shipped price line (015 D13)', () => {
  it('names the version and each shipped price, with a dash for an unset one', () => {
    expect(
      shippedText({ version: '2026-12-01', price: { input: 2, cacheWrite5m: 3, cacheWrite1h: null, cacheRead: 0.5, output: 10 } }),
    ).toBe('Shipped price (version 2026-12-01): input 2, cache write 5 min 3, cache write 1 hour —, cache read 0.5, output 10 USD per million tokens.');
  });

  it('says so when the table has no price for the model', () => {
    expect(shippedText({ version: 'v1', price: null })).toBe('No shipped price for this model.');
  });
});

describe('save toast (015 D14)', () => {
  it('names the repriced count, or says no earlier records used the model', () => {
    expect(saveToastText(12)).toBe('Price saved. 12 records repriced.');
    expect(saveToastText(0)).toBe('Price saved. No earlier records used this model.');
  });
});

describe('at least one price (015 D13, 013 partial overrides)', () => {
  const none: PriceForm = { provider: 'cursor', model: 'composer-2.5', input: '', cacheWrite5m: '', cacheWrite1h: '', cacheRead: '', output: '' };

  it('one price is enough; the others stay unset', () => {
    const r = validatePriceForm({ ...none, cacheWrite5m: '2.5' });
    expect(r).toEqual({ ok: true, price: { provider: 'cursor', model: 'composer-2.5', input: null, cacheWrite5m: 2.5, cacheWrite1h: null, cacheRead: null, output: null } });
  });

  it('no price at all is refused under the input field with the spec text', () => {
    const r = validatePriceForm(none);
    if (r.ok) throw new Error('unreachable');
    expect(r.errors.input).toBe('Enter at least one price.');
    expect(AT_LEAST_ONE_PRICE).toBe('Enter at least one price.');
  });

  it('a price that is set but not a decimal is refused on its own field, not as "at least one"', () => {
    const r = validatePriceForm({ ...none, output: '1e3' });
    if (r.ok) throw new Error('unreachable');
    expect(r.errors).toEqual({ output: PRICE_ERROR });
  });

  it('an override with unset prices maps back to an empty field, not to "null"', () => {
    const f = formFromPrice({ provider: 'cursor', model: 'm', input: 1, cacheWrite5m: null, cacheWrite1h: null, cacheRead: null, output: null });
    expect(f).toEqual({ provider: 'cursor', model: 'm', input: '1', cacheWrite5m: '', cacheWrite1h: '', cacheRead: '', output: '' });
  });
});
