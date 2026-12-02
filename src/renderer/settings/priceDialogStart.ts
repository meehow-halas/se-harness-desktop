import type { PriceDialogStart } from './PriceDialog';

// What the price dialog opens with for one provider and model (015 D13): the existing override for the same pair
// (Edit, Update), or none (Set price). Reads the overrides once, at the time the user asks for the dialog.
export async function priceDialogStart(provider: string, model: string): Promise<PriceDialogStart> {
  const overrides = await window.seh.prices.overrides();
  const price = overrides.find((o) => o.provider === provider && o.model === model) ?? null;
  return { provider, model, price };
}
