import type { Warehouse } from '../../domain/types';
import type { SubjectKind } from './register';

export type RegisterScanMatch = { kind: SubjectKind; key: string };

export type RegisterScanResult =
  | { type: 'found'; subject: RegisterScanMatch }
  | { type: 'unavailable'; kind: SubjectKind }
  | { type: 'unknown' }
  | { type: 'ambiguous' };

export interface RegisterScanActions {
  lookup: (code: string) => RegisterScanResult;
  open: (subject: RegisterScanMatch) => void;
}

export function lookupRegisterScan(
  { jobs, stock }: Pick<Warehouse, 'jobs' | 'stock'>,
  code: string,
): RegisterScanResult {
  const query = code.toLowerCase();
  const matches = (value: string) => value.toLowerCase() === query;
  const orders = jobs.filter(job => matches(job.reference));
  const lotKeys = stock.filter(lot => matches(lot.key));
  const lots = lotKeys.length ? lotKeys : stock.filter(lot => matches(lot.sku));
  const count = orders.length + lots.length;

  if (count > 1) return { type: 'ambiguous' };

  const [order] = orders;
  if (order) {
    return order.stage === 'dispatched'
      ? { type: 'unavailable', kind: 'job' }
      : { type: 'found', subject: { kind: 'job', key: order.key } };
  }

  const [lot] = lots;
  if (lot) {
    return lot.quantity > 0
      ? { type: 'found', subject: { kind: 'lot', key: lot.key } }
      : { type: 'unavailable', kind: 'lot' };
  }

  return { type: 'unknown' };
}
