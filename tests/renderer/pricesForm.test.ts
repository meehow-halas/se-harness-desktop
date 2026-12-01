import { describe, expect, it } from 'vitest';
import { validatePriceForm, type PriceForm } from '../../src/renderer/settings/PricesView';

const ok: PriceForm = { provider: ' unknown ', model: 'composer-2.5', input: '2', cacheWrite5m: '2.5', cacheWrite1h: '4', cacheRead: '0.1', output: '10' };

describe('Settings > Prices form (013 Q5)', () => {
  it('a complete form becomes a price with trimmed names and numeric prices', () => {
    expect(validatePriceForm(ok)).toEqual({
      ok: true,
      price: { provider: 'unknown', model: 'composer-2.5', input: 2, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1, output: 10 },
    });
  });

  it('a negative, empty or non-numeric price is an error on its own field', () => {
    const r = validatePriceForm({ ...ok, input: '-1', output: '', cacheRead: 'abc' });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error('unreachable');
    expect(Object.keys(r.errors).sort()).toEqual(['cacheRead', 'input', 'output']);
  });

  it('a zero price is allowed; a blank provider or model is refused', () => {
    expect(validatePriceForm({ ...ok, cacheRead: '0' }).ok).toBe(true);
    const r = validatePriceForm({ ...ok, provider: '  ', model: '' });
    if (r.ok) throw new Error('unreachable');
    expect(r.errors).toMatchObject({ provider: 'Enter the provider.', model: 'Enter the model.' });
  });
});
