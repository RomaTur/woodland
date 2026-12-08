export type RecordValue = Record<string, unknown>;

export const measurementNames = [
  'moisture',
  'length',
  'width',
  'thickness',
] as const;
export function requireValue(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
export function record(value: unknown, name: string): RecordValue {
  requireValue(
    typeof value === 'object' && value !== null && !Array.isArray(value),
    `Некорректное поле «${name}».`,
  );
  return value as RecordValue;
}
export function keys(
  value: RecordValue,
  allowed: string[],
  name: string,
  all = true,
) {
  requireValue(
    Object.keys(value).every(key => allowed.includes(key)) &&
      (!all || allowed.every(key => Object.hasOwn(value, key))),
    `Некорректный состав полей «${name}».`,
  );
}
export function text(
  value: unknown,
  name: string,
  empty = false,
): asserts value is string {
  requireValue(
    typeof value === 'string' && (empty || value.trim().length > 0),
    `Заполните поле «${name}».`,
  );
}
export function whole(
  value: unknown,
  name: string,
  minimum = 0,
): asserts value is number {
  requireValue(
    typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= minimum,
    `${name}: укажите целое число от ${minimum}.`,
  );
}
export function finite(
  value: unknown,
  name: string,
  minimum = 0,
): asserts value is number {
  requireValue(
    typeof value === 'number' && Number.isFinite(value) && value >= minimum,
    `Некорректное измерение «${name}».`,
  );
}
export function timestamp(
  value: unknown,
  name: string,
): asserts value is string {
  text(value, name);
  requireValue(
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    ) &&
      dateValid(value.slice(0, 10)) &&
      Number.isFinite(Date.parse(value)),
    `Некорректное время «${name}».`,
  );
}
export function dateValid(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function commandDay(at: string): string {
  return new Date(Date.parse(at) + 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}
