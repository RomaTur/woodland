export type RecordValue = Record<string, unknown>;

export function requireValue(
  condition: unknown,
  path: string,
): asserts condition {
  if (!condition) throw new Error(`Invalid snapshot: ${path}`);
}
export function record(value: unknown, path: string): RecordValue {
  requireValue(
    typeof value === 'object' && value !== null && !Array.isArray(value),
    path,
  );
  return value as RecordValue;
}
export function text(
  value: unknown,
  path: string,
  empty = false,
): asserts value is string {
  requireValue(
    typeof value === 'string' && (empty || value.trim().length > 0),
    path,
  );
}
export function integer(
  value: unknown,
  path: string,
  minimum = 0,
): asserts value is number {
  requireValue(
    typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= minimum,
    path,
  );
}
export function list(value: unknown, path: string): asserts value is unknown[] {
  requireValue(Array.isArray(value), path);
}
export function timestamp(
  value: unknown,
  path: string,
): asserts value is string {
  text(value, path);
  requireValue(Number.isFinite(Date.parse(value)), path);
}
export function unique(values: string[], path: string) {
  requireValue(
    new Set(values).size === values.length,
    `${path} contains duplicate keys`,
  );
}
export function validateLot(value: unknown, path: string, includeKey: boolean) {
  const item = record(value, path);
  if (includeKey) text(item.key, `${path}.key`);
  for (const field of ['sku', 'label', 'species', 'size', 'location'])
    text(item[field], `${path}.${field}`);
  requireValue(item.kind === 'raw' || item.kind === 'finished', `${path}.kind`);
  integer(item.quantity, `${path}.quantity`, includeKey ? 0 : 1);
}
