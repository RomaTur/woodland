import type { CommandContext, Warehouse } from '../types';
import { CRITERIA } from './catalogue';
import { requireValue, timestamp } from './fieldValidation';
import {
  inspectionCompletenessIssues,
  inspectionDeviationIssues,
} from './eligibility';
import { assertReportFits, toNativeReport } from './report';
import { getSubject, profileForLot, subjectFingerprint } from './subject';
import type { Inspection, InspectionFields, QualityCommand } from './types';
import { validateQualityCommand } from './validation';

export function transitionQuality(
  state: Warehouse,
  command: QualityCommand,
  context: CommandContext,
): {
  inspections: Inspection[];
  command: QualityCommand;
  subjectKey: string;
  description: string;
} {
  validateQualityCommand(command);
  timestamp(context.at, 'Время операции');
  if (command.type === 'quality.start') {
    const inspector = command.inspector.trim();
    const data = getSubject(state, command.subjectKind, command.subjectKey);
    requireValue(
      data.quantity > 0,
      'Нельзя осмотреть пустую партию или пустой заказ.',
    );
    const job =
      command.subjectKind === 'job'
        ? state.jobs.find(item => item.key === command.subjectKey)
        : undefined;
    requireValue(
      job?.stage !== 'dispatched',
      'Отгруженное задание нельзя осматривать заново.',
    );
    requireValue(
      !state.inspections.some(
        item =>
          item.subjectKind === command.subjectKind &&
          item.subjectKey === command.subjectKey &&
          item.status === 'draft' &&
          item.subjectFingerprint === JSON.stringify(data),
      ),
      'Для объекта уже открыт актуальный черновик осмотра.',
    );
    const key = `inspection-${context.key}`;
    requireValue(
      !state.inspections.some(item => item.key === key),
      'Идентификатор осмотра уже существует.',
    );
    const inspection: Inspection = {
      key,
      subjectKind: command.subjectKind,
      subjectKey: command.subjectKey,
      title: job ? job.recipient : data.lots[0].label,
      reference: job ? job.reference : data.lots[0].sku,
      inspector,
      openedAt: context.at,
      updatedAt: context.at,
      profile: profileForLot(data.lots[0], command.subjectKind === 'job'),
      subjectFingerprint: JSON.stringify(data),
      status: 'draft',
      signedAt: null,
      inspectedQuantity: 0,
      processedOn: '',
      marking: '',
      moisture: null,
      length: null,
      width: null,
      thickness: null,
      checks: Object.fromEntries(
        CRITERIA.map(item => [
          item.id,
          { verdict: 'pending', reasons: [], comment: '' },
        ]),
      ) as unknown as Inspection['checks'],
      photos: [],
      summary: '',
    };
    return {
      inspections: [...state.inspections, inspection],
      command: { ...command, inspector },
      subjectKey: command.subjectKey,
      description: `${inspection.reference} · Начат контроль качества · ${inspector}`,
    };
  }
  const current = state.inspections.find(
    item => item.key === command.inspectionKey,
  );
  requireValue(current, 'Осмотр не найден.');
  requireValue(
    current.status === 'draft',
    'Подписанный осмотр нельзя изменять. Создайте новый осмотр.',
  );
  requireValue(
    Date.parse(context.at) >= Date.parse(current.updatedAt),
    'Время операции раньше последнего изменения осмотра.',
  );
  let next: Inspection;
  let normalized: QualityCommand;
  if (command.type === 'quality.update') {
    const patch = JSON.parse(
      JSON.stringify(command.patch),
    ) as Partial<InspectionFields>;
    next = { ...current, ...patch, updatedAt: context.at };
    normalized = {
      ...command,
      patch: JSON.parse(JSON.stringify(patch)) as Partial<InspectionFields>,
    };
  } else {
    requireValue(
      current.subjectFingerprint ===
        subjectFingerprint(state, current.subjectKind, current.subjectKey),
      'Состав или количество объекта изменились. Начните повторный осмотр.',
    );
    const issues = inspectionCompletenessIssues(current, context.at);
    if (command.decision === 'released')
      issues.push(...inspectionDeviationIssues(current));
    else if (!current.summary.trim())
      issues.push('Укажите итоговое заключение задержки.');
    requireValue(issues.length === 0, issues.join('\n'));
    next = {
      ...JSON.parse(JSON.stringify(current)),
      status: command.decision,
      signedAt: context.at,
      updatedAt: context.at,
    } as Inspection;
    assertReportFits(toNativeReport(next));
    normalized = { ...command };
  }
  const inspections =
    command.type === 'quality.sign'
      ? [...state.inspections.filter(item => item.key !== current.key), next]
      : state.inspections.map(item => (item.key === current.key ? next : item));
  return {
    inspections,
    command: normalized,
    subjectKey: current.subjectKey,
    description: `${current.reference} · ${
      command.type === 'quality.update'
        ? 'Осмотр сохранён'
        : command.decision === 'released'
        ? 'Контроль качества: допуск'
        : 'Контроль качества: задержка'
    }`,
  };
}
