import { sameLotProduct } from '../domain/lots';
import type { StockLot, Warehouse } from '../domain/types';
import { validateInspection } from '../domain/quality/validation';
import { validateEnvelope } from './commandCodec';
import {
  integer,
  list,
  record,
  requireValue,
  text,
  timestamp,
  unique,
  validateLot,
  type RecordValue,
} from './schema';

/** Decode persisted data only after checking every field used by the application. */
export function decodeSnapshot(raw: string): Warehouse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid snapshot: unreadable JSON');
  }
  const state = record(parsed, 'root');
  requireValue(state.format === 1 || state.format === 2, 'unsupported format');
  if (state.format === 1) {
    requireValue(
      !Object.hasOwn(state, 'inspections'),
      'legacy snapshot contains quality data',
    );
    state.format = 2;
    state.inspections = [];
  }
  integer(state.revision, 'revision');
  const revision = state.revision;
  for (const field of [
    'stock',
    'jobs',
    'activity',
    'outbox',
    'applied',
    'inspections',
  ])
    list(state[field], field);
  const stock = state.stock as unknown[];
  const jobs = state.jobs as unknown[];
  const activity = state.activity as unknown[];
  const outbox = state.outbox as unknown[];
  const applied = state.applied as unknown[];
  stock.forEach((item, index) => validateLot(item, `stock[${index}]`, true));
  jobs.forEach((value, index) => {
    const item = record(value, `jobs[${index}]`);
    for (const field of ['key', 'reference', 'recipient', 'destination', 'due'])
      text(item[field], `job.${field}`);
    requireValue(
      item.priority === 'normal' || item.priority === 'urgent',
      'job.priority',
    );
    requireValue(
      ['queued', 'picking', 'packing', 'ready', 'dispatched'].includes(
        item.stage as string,
      ),
      'job.stage',
    );
    integer(item.revision, 'job.revision');
    requireValue(item.revision <= revision, 'job revision exceeds warehouse');
    list(item.lines, 'job.lines');
    requireValue(item.lines.length > 0, 'empty job');
    item.lines.forEach(lineValue => {
      const line = record(lineValue, 'line');
      for (const field of ['key', 'sku', 'label', 'location'])
        text(line[field], `line.${field}`);
      integer(line.requested, 'line.requested', 1);
      integer(line.picked, 'line.picked');
      requireValue(line.picked <= line.requested, 'picked exceeds requested');
      requireValue(typeof line.counted === 'boolean', 'line.counted');
      text(line.shortageNote, 'line.shortageNote', true);
      requireValue(
        line.counted || line.picked === 0,
        'uncounted line has picked pieces',
      );
      if (item.stage === 'queued')
        requireValue(
          !line.counted && line.picked === 0,
          'queued job contains picked lines',
        );
      if (['packing', 'ready', 'dispatched'].includes(item.stage as string)) {
        requireValue(line.counted, 'finished picking contains uncounted lines');
        if (line.picked < line.requested)
          requireValue(
            line.shortageNote.trim().length > 0,
            'shortage requires reason',
          );
      }
    });
    unique(
      item.lines.map(line => (line as RecordValue).key as string),
      'job.lines',
    );
    if (['packing', 'ready', 'dispatched'].includes(item.stage as string)) {
      requireValue(
        item.lines.some(line => ((line as RecordValue).picked as number) > 0),
        'empty shipment',
      );
    }
    if (item.stage === 'ready' || item.stage === 'dispatched') {
      const parcel = record(item.parcel, 'job.parcel');
      text(parcel.label, 'parcel.label');
      integer(parcel.massGrams, 'parcel.massGrams', 1);
    } else requireValue(item.parcel === null, 'parcel before packing');
    if (item.stage === 'dispatched')
      timestamp(item.dispatchedAt, 'job.dispatchedAt');
    else
      requireValue(item.dispatchedAt === null, 'dispatch date before dispatch');
  });
  activity.forEach(value => {
    const item = record(value, 'activity');
    text(item.key, 'activity.key');
    text(item.jobKey, 'activity.jobKey');
    text(item.description, 'activity.description');
    timestamp(item.at, 'activity.at');
  });
  outbox.forEach(validateEnvelope);
  applied.forEach(key => text(key, 'applied key'));
  const warehouse = parsed as Warehouse;
  const jobKeys = new Set(warehouse.jobs.map(job => job.key));
  const lotsByKey = new Map(warehouse.stock.map(lot => [lot.key, lot]));
  const appliedKeys = new Set(warehouse.applied);
  const activityByKey = new Map(
    warehouse.activity.map(entry => [entry.key, entry]),
  );
  const inspectionByKey = new Map<string, Warehouse['inspections'][number]>();
  warehouse.inspections.forEach(item => {
    try {
      validateInspection(item);
    } catch {
      throw new Error('Invalid snapshot: quality inspection');
    }
    inspectionByKey.set(item.key, item);
    requireValue(
      item.subjectKind === 'job'
        ? jobKeys.has(item.subjectKey)
        : lotsByKey.has(item.subjectKey),
      'inspection subject reference',
    );
    const creationKey = item.key.slice('inspection-'.length);
    requireValue(
      item.key.startsWith('inspection-') && appliedKeys.has(creationKey),
      'inspection creation command reference',
    );
    const creation = activityByKey.get(`activity-${creationKey}`);
    requireValue(
      creation?.jobKey === item.subjectKey && creation.at === item.openedAt,
      'inspection creation audit reference',
    );
  });
  unique(
    warehouse.inspections.map(item => item.key),
    'inspections',
  );
  unique(
    warehouse.inspections
      .filter(item => item.status === 'draft')
      .map(
        item =>
          `${item.subjectKind}:${item.subjectKey}:${item.subjectFingerprint}`,
      ),
    'inspection drafts',
  );
  unique(
    warehouse.stock.map(item => item.key),
    'stock',
  );
  unique(
    warehouse.jobs.map(item => item.key),
    'jobs',
  );
  unique(
    warehouse.activity.map(item => item.key),
    'activity',
  );
  unique(
    warehouse.outbox.map(item => item.key),
    'outbox',
  );
  unique(warehouse.applied, 'applied');
  requireValue(
    warehouse.applied.length === warehouse.revision,
    'applied revision count',
  );
  warehouse.outbox.forEach((item, index) => {
    if (item.command.type === 'quality.start') {
      const command = item.command;
      const inspection = inspectionByKey.get(`inspection-${item.key}`);
      requireValue(
        inspection?.subjectKind === command.subjectKind &&
          inspection.subjectKey === command.subjectKey &&
          inspection.inspector === command.inspector,
        'quality start reference',
      );
    } else if (
      item.command.type === 'quality.update' ||
      item.command.type === 'quality.sign'
    ) {
      const command = item.command;
      const inspection = inspectionByKey.get(command.inspectionKey);
      requireValue(inspection, 'quality command inspection reference');
      if (command.type === 'quality.sign')
        requireValue(
          inspection.status === command.decision &&
            inspection.signedAt === item.at,
          'quality signature reference',
        );
    }
    requireValue(
      item.revision ===
        warehouse.revision - warehouse.outbox.length + index + 1,
      'outbox must be an ordered suffix',
    );
    requireValue(
      warehouse.applied[item.revision - 1] === item.key,
      'outbox key missing from applied history',
    );
  });
  const available = new Map<string, number>();
  const products = new Map<string, StockLot>();
  for (const item of warehouse.stock) {
    const product = products.get(item.sku);
    requireValue(
      !product || sameLotProduct(product, item),
      'stock SKU mismatch',
    );
    products.set(item.sku, item);
    if (item.kind !== 'finished') continue;
    const total = (available.get(item.sku) ?? 0) + item.quantity;
    requireValue(
      Number.isSafeInteger(total),
      'stock total exceeds safe integer',
    );
    available.set(item.sku, total);
  }
  const reserved = new Map<string, number>();
  for (const job of warehouse.jobs) {
    for (const line of job.lines) {
      requireValue(
        available.has(line.sku),
        'job references missing finished stock',
      );
      if (job.stage !== 'queued' && job.stage !== 'dispatched') {
        const total = (reserved.get(line.sku) ?? 0) + line.picked;
        requireValue(
          Number.isSafeInteger(total) && total <= available.get(line.sku)!,
          'picked stock exceeds available pieces',
        );
        reserved.set(line.sku, total);
      }
    }
  }
  for (const job of warehouse.jobs) {
    if (job.dispatchedLots === undefined) continue;
    requireValue(job.stage === 'dispatched', 'lot debits before dispatch');
    list(job.dispatchedLots, 'job.dispatchedLots');
    const remaining = new Map<string, number>();
    for (const line of job.lines) {
      const total = (remaining.get(line.sku) ?? 0) + line.picked;
      integer(total, 'job shipped quantity');
      remaining.set(line.sku, total);
    }
    const seen = new Set<string>();
    for (const value of job.dispatchedLots) {
      const debit = record(value, 'job.dispatchedLots entry');
      text(debit.lotKey, 'job.dispatchedLots lotKey');
      integer(debit.quantity, 'job.dispatchedLots quantity', 1);
      requireValue(!seen.has(debit.lotKey), 'duplicate dispatch lot');
      seen.add(debit.lotKey);
      const lot = lotsByKey.get(debit.lotKey);
      requireValue(lot?.kind === 'finished', 'dispatch lot reference');
      const leftover = (remaining.get(lot.sku) ?? 0) - debit.quantity;
      requireValue(leftover >= 0, 'dispatch lot exceeds picked quantity');
      remaining.set(lot.sku, leftover);
    }
    requireValue(
      [...remaining.values()].every(quantity => quantity === 0),
      'dispatch lots do not cover picked quantity',
    );
  }
  return warehouse;
}
