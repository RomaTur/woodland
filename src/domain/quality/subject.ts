import type { StockLot, Warehouse } from '../types';
import { allocateFinishedLots, quantitiesBySku } from '../lots';
import {
  keys,
  record,
  requireValue,
  text,
  whole,
  type RecordValue,
} from './fieldValidation';
import type { QualityProfile } from './types';

const lotNames = [
  'key',
  'sku',
  'label',
  'kind',
  'species',
  'size',
  'location',
  'quantity',
];

export function getSubject(state: Warehouse, kind: 'job' | 'lot', key: string) {
  if (kind === 'lot') {
    const lot = state.stock.find(item => item.key === key);
    requireValue(lot, 'Партия не найдена.');
    return {
      kind,
      key,
      quantity: lot.quantity,
      lots: [{ ...lot }],
      lines: [] as {
        key: string;
        sku: string;
        label: string;
        location: string;
        quantity: number;
      }[],
    };
  }
  const job = state.jobs.find(item => item.key === key);
  requireValue(job, 'Задание не найдено.');
  const lines = job.lines.map(line => ({
    key: line.key,
    sku: line.sku,
    label: line.label,
    location: line.location,
    quantity: line.counted ? line.picked : line.requested,
  }));
  const allocations = allocateFinishedLots(state.stock, quantitiesBySku(lines));
  const lots = [...allocations].flatMap(([sku, sources]) => {
    if (sources.length > 0) return sources.map(({ lot }) => ({ ...lot }));

    // Keep the product descriptor for a zero-count line in existing fingerprints.
    const lot = state.stock.find(
      item => item.sku === sku && item.kind === 'finished',
    );
    requireValue(lot, 'Для заказа не найдена партия готовых изделий.');
    return [{ ...lot }];
  });
  const quantity = lines.reduce((total, line) => total + line.quantity, 0);
  whole(quantity, 'Количество объекта');
  return { kind, key, quantity, lines, lots };
}
export function subjectQuantity(
  state: Warehouse,
  kind: 'job' | 'lot',
  key: string,
): number {
  return getSubject(state, kind, key).quantity;
}
export function subjectFingerprint(
  state: Warehouse,
  kind: 'job' | 'lot',
  key: string,
): string {
  return JSON.stringify(getSubject(state, kind, key));
}
export function parseSubjectFingerprint(value: unknown) {
  text(value, 'Состав объекта');
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('Некорректный состав объекта контроля.');
  }
  const item = record(parsed, 'Состав объекта');
  keys(item, ['kind', 'key', 'quantity', 'lots', 'lines'], 'Состав объекта');
  requireValue(
    item.kind === 'job' || item.kind === 'lot',
    'Некорректный тип объекта контроля.',
  );
  text(item.key, 'Ключ объекта');
  whole(item.quantity, 'Количество объекта', 1);
  requireValue(
    Array.isArray(item.lots) && item.lots.length > 0,
    'Не указан состав партий.',
  );
  item.lots.forEach(valueLot => {
    const lot = record(valueLot, 'Партия');
    keys(lot, lotNames, 'Партия');
    for (const name of lotNames.filter(
      field => !['kind', 'quantity'].includes(field),
    ))
      text(lot[name], name);
    requireValue(
      lot.kind === 'raw' || lot.kind === 'finished',
      'Некорректный вид партии.',
    );
    whole(lot.quantity, 'Количество партии');
  });
  requireValue(Array.isArray(item.lines), 'Не указан состав заказа.');
  let quantity = 0;
  item.lines.forEach(valueLine => {
    const line = record(valueLine, 'Строка');
    keys(line, ['key', 'sku', 'label', 'location', 'quantity'], 'Строка');
    for (const name of ['key', 'sku', 'label', 'location'])
      text(line[name], name);
    whole(line.quantity, 'Количество строки');
    quantity += line.quantity;
    requireValue(
      (item.lots as RecordValue[]).some(
        lot => lot.sku === line.sku && lot.kind === 'finished',
      ),
      'Строка осмотра не соответствует партии.',
    );
  });
  if (item.kind === 'job')
    requireValue(
      item.lines.length > 0 && quantity === item.quantity,
      'Некорректное количество заказа.',
    );
  else
    requireValue(
      item.lines.length === 0 &&
        item.lots.length === 1 &&
        (item.lots[0] as RecordValue).key === item.key &&
        (item.lots[0] as RecordValue).quantity === item.quantity,
      'Некорректная партия осмотра.',
    );
  return item as unknown as ReturnType<typeof getSubject>;
}
export function profileForLot(lot: StockLot, job: boolean): QualityProfile {
  const sizes = lot.size
    .match(/\d+(?:[.,]\d+)?/g)
    ?.map(value => Number(value.replace(',', '.')));
  requireValue(
    sizes && sizes.length === 3 && sizes.every(value => value > 0),
    'Для материала нужны три корректных номинальных размера.',
  );
  const [nominalLength, nominalWidth, nominalThickness] =
    lot.kind === 'raw' ? [sizes[2], sizes[1], sizes[0]] : sizes;
  return {
    label: `ДЕМО · ${lot.sku} · ${
      job ? 'контрольный образец первого артикула' : 'партия'
    }; не норматив`,
    moistureMin: lot.kind === 'raw' ? 8 : 6,
    moistureMax: lot.kind === 'raw' ? 18 : 12,
    nominalLength,
    nominalWidth,
    nominalThickness,
    tolerance: lot.kind === 'raw' ? 3 : 2,
  };
}
export function qualityProfile(
  state: Warehouse,
  kind: 'job' | 'lot',
  key: string,
): QualityProfile {
  return profileForLot(getSubject(state, kind, key).lots[0], kind === 'job');
}
