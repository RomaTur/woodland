import type { Warehouse } from '../../domain/types';
import type { SubjectKind } from './register';

export type RegisterScanMatch = { kind: SubjectKind; key: string };

type RegisterScanCandidate = {
  subject: RegisterScanMatch;
  label: string;
  available: boolean;
};

export type RegisterScanResult =
  | { type: 'found'; subject: RegisterScanMatch }
  | { type: 'unavailable'; kind: SubjectKind }
  | { type: 'unknown' }
  | { type: 'ambiguous'; candidates: RegisterScanCandidate[] };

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
  const orders = jobs
    .filter(job => matches(job.reference))
    .map<RegisterScanCandidate>(job => ({
      subject: { kind: 'job', key: job.key },
      label: `Заказ ${job.reference}\n${job.recipient}`,
      available: job.stage !== 'dispatched',
    }));
  const lots = stock
    .filter(lot => matches(lot.key) || matches(lot.sku))
    .map<RegisterScanCandidate>(lot => ({
      subject: { kind: 'lot', key: lot.key },
      label: `${lot.label} · ${lot.location}\nКод ${lot.key} · Артикул ${lot.sku}`,
      available: lot.quantity > 0,
    }));
  const candidates = [...orders, ...lots];

  if (candidates.length > 1) return { type: 'ambiguous', candidates };

  const [match] = candidates;
  if (!match) return { type: 'unknown' };

  return match.available
    ? { type: 'found', subject: match.subject }
    : { type: 'unavailable', kind: match.subject.kind };
}
