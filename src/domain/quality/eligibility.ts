import type { Job, StockLot, Warehouse } from '../types';
import type { LotAllocation } from '../lots';
import { CRITERIA } from './catalogue';
import { commandDay, dateValid, measurementNames } from './fieldValidation';
import { parseSubjectFingerprint, subjectFingerprint } from './subject';
import type { Inspection } from './types';

export function inspectionDataIssues(
  inspection: Inspection,
  at = inspection.updatedAt,
): string[] {
  const issues: string[] = [];
  const frozen = parseSubjectFingerprint(inspection.subjectFingerprint);
  if (
    !Number.isSafeInteger(inspection.inspectedQuantity) ||
    inspection.inspectedQuantity < 1 ||
    inspection.inspectedQuantity > frozen.quantity
  )
    issues.push(
      `Проверенное количество должно быть от 1 до ${frozen.quantity}.`,
    );
  if (
    !dateValid(inspection.processedOn) ||
    inspection.processedOn > commandDay(at)
  )
    issues.push('Укажите действительную дату обработки не позже даты осмотра.');
  if (!inspection.marking.trim()) issues.push('Укажите маркировку.');
  for (const name of measurementNames)
    if (inspection[name] === null)
      issues.push(
        name === 'moisture'
          ? 'Введите влажность.'
          : 'Введите все размеры образца.',
      );
  return [...new Set(issues)];
}

export function inspectionCompletenessIssues(
  inspection: Inspection,
  at = inspection.updatedAt,
): string[] {
  const issues = inspectionDataIssues(inspection, at);
  if (!inspection.inspector.trim()) issues.push('Укажите инспектора.');
  if (!inspection.photos.length) issues.push('Добавьте хотя бы одно фото.');
  if (
    inspection.photos.some(
      photo => Date.parse(photo.capturedAt) > Date.parse(at),
    )
  )
    issues.push('Дата фото не может быть позже осмотра.');
  for (const criterion of CRITERIA) {
    const check = inspection.checks[criterion.id];
    if (check.verdict === 'pending')
      issues.push(`Ответьте на критерий «${criterion.title}».`);
    if (
      check.verdict === 'fail' &&
      !check.reasons.length &&
      !check.comment.trim()
    )
      issues.push(`Укажите причину или пояснение: ${criterion.title}.`);
  }
  return [...new Set(issues)];
}
export function inspectionDeviationIssues(inspection: Inspection): string[] {
  const issues: string[] = [];
  for (const criterion of CRITERIA)
    if (inspection.checks[criterion.id].verdict === 'fail')
      issues.push(`Несоответствие: ${criterion.title}.`);
  const { profile } = inspection;
  if (
    inspection.moisture !== null &&
    (inspection.moisture < profile.moistureMin ||
      inspection.moisture > profile.moistureMax)
  )
    issues.push(
      `Влажность вне демонстрационного диапазона ${profile.moistureMin}–${profile.moistureMax}%.`,
    );
  if (
    (
      [
        ['length', 'nominalLength'],
        ['width', 'nominalWidth'],
        ['thickness', 'nominalThickness'],
      ] as const
    ).some(
      ([field, nominal]) =>
        inspection[field] !== null &&
        Math.abs(inspection[field]! - profile[nominal]) > profile.tolerance,
    )
  )
    issues.push('Размеры вне допуска демонстрационного профиля.');
  return issues;
}
export function inspectionIssues(inspection: Inspection): string[] {
  return [
    ...inspectionCompletenessIssues(inspection),
    ...inspectionDeviationIssues(inspection),
  ];
}

function latestSignedDecision(
  state: Warehouse,
  kind: Inspection['subjectKind'],
  key: string,
): Inspection | undefined {
  for (let index = state.inspections.length - 1; index >= 0; index--) {
    const item = state.inspections[index];
    if (
      item.subjectKind === kind &&
      item.subjectKey === key &&
      item.status !== 'draft'
    ) {
      return item;
    }
  }
}

export function latestRelease(
  state: Warehouse,
  job: Job,
): Inspection | undefined {
  const latest = latestSignedDecision(state, 'job', job.key);
  return latest?.status === 'released' &&
    latest.subjectFingerprint === subjectFingerprint(state, 'job', job.key)
    ? latest
    : undefined;
}

export function lotQualityIssue(
  state: Warehouse,
  lot: StockLot,
): string | undefined {
  const latest = latestSignedDecision(state, 'lot', lot.key);
  if (latest?.status === 'hold') {
    return 'Партия задержана контролем качества. Нужен подписанный допуск по партии.';
  }
  if (latest?.status !== 'released') return;

  const signed = parseSubjectFingerprint(latest.subjectFingerprint).lots[0];
  if (
    lot.quantity > signed.quantity ||
    lot.key !== signed.key ||
    lot.sku !== signed.sku ||
    lot.kind !== signed.kind ||
    lot.label !== signed.label ||
    lot.species !== signed.species ||
    lot.size !== signed.size ||
    lot.location !== signed.location
  ) {
    return 'Допуск партии устарел после изменения остатка или данных партии. Нужен новый подписанный допуск.';
  }
}

export function dispatchQualityIssue(
  state: Warehouse,
  job: Job,
  allocations: readonly LotAllocation[],
): string | undefined {
  for (const { lot } of allocations) {
    const issue = lotQualityIssue(state, lot);
    if (issue) {
      return `Отгрузка приостановлена. ${lot.key} · ${lot.location}. ${issue}`;
    }
  }
  if (!latestRelease(state, job)) {
    return 'Для отгрузки требуется действующее заключение контроля качества.';
  }
}
