import type { Job, StockLot } from './types';

type LotProduct = Pick<StockLot, 'kind' | 'label' | 'species' | 'size'>;

export function sameLotProduct(first: LotProduct, second: LotProduct): boolean {
  return (
    first.kind === second.kind &&
    first.label.trim() === second.label.trim() &&
    first.species.trim() === second.species.trim() &&
    first.size.trim() === second.size.trim()
  );
}

export function quantitiesBySku(
  lines: readonly { sku: string; quantity: number }[],
): Map<string, number> {
  const quantities = new Map<string, number>();
  for (const line of lines) {
    const total = (quantities.get(line.sku) ?? 0) + line.quantity;
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new Error('Некорректное общее количество по артикулу.');
    }
    quantities.set(line.sku, total);
  }
  return quantities;
}

export function pickedQuantitiesBySku(job: Job): Map<string, number> {
  return quantitiesBySku(
    job.lines.map(({ sku, picked }) => ({ sku, quantity: picked })),
  );
}

export type LotAllocation = { lot: StockLot; quantity: number };

export function allocateFinishedLots(
  stock: readonly StockLot[],
  demand: ReadonlyMap<string, number>,
): Map<string, LotAllocation[]> {
  const allocations = new Map(
    [...demand.keys()].map(sku => [sku, [] as LotAllocation[]]),
  );
  const remaining = new Map(demand);
  for (const lot of stock) {
    if (lot.kind !== 'finished') continue;
    const needed = remaining.get(lot.sku) ?? 0;
    const quantity = Math.min(lot.quantity, needed);
    if (quantity <= 0) continue;
    allocations.get(lot.sku)!.push({ lot, quantity });
    remaining.set(lot.sku, needed - quantity);
  }
  return allocations;
}
