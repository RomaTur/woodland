import { CRITERIA } from './catalogue';
import {
  dateValid,
  finite,
  keys,
  measurementNames,
  record,
  type RecordValue,
  requireValue,
  text,
  timestamp,
  whole,
} from './fieldValidation';
import {
  inspectionCompletenessIssues,
  inspectionDeviationIssues,
} from './eligibility';
import { assertReportFits, toNativeReport } from './report';
import { parseSubjectFingerprint, profileForLot } from './subject';
import type {
  Inspection,
  InspectionFields,
  QualityCommand,
  QualityProfile,
} from './types';

const fieldNames = [
  'inspectedQuantity',
  'processedOn',
  'marking',
  'moisture',
  'length',
  'width',
  'thickness',
  'checks',
  'photos',
  'summary',
];
const profileNames = [
  'label',
  'moistureMin',
  'moistureMax',
  'nominalLength',
  'nominalWidth',
  'nominalThickness',
  'tolerance',
];

function validateProfile(value: unknown): asserts value is QualityProfile {
  const profile = record(value, 'Профиль');
  keys(profile, profileNames, 'Профиль');
  text(profile.label, 'Название профиля');
  requireValue(
    profile.label.includes('ДЕМО'),
    'Профиль должен быть обозначен как ДЕМО.',
  );
  for (const name of profileNames.filter(item => item !== 'label'))
    finite(profile[name], name);
  requireValue(
    (profile.moistureMin as number) <= (profile.moistureMax as number) &&
      (profile.moistureMax as number) <= 100,
    'Некорректный диапазон влажности.',
  );
  for (const name of ['nominalLength', 'nominalWidth', 'nominalThickness'])
    requireValue(
      (profile[name] as number) > 0,
      'Номинальные размеры должны быть больше нуля.',
    );
}

/** Only application-owned photo identities cross the domain boundary. Native code verifies ownership on disk. */
function validateFields(
  value: unknown,
  partial: boolean,
): asserts value is InspectionFields {
  const fields = record(value, 'Данные осмотра');
  keys(fields, fieldNames, 'Данные осмотра', !partial);
  if (Object.hasOwn(fields, 'inspectedQuantity'))
    whole(fields.inspectedQuantity, 'Проверенное количество');
  for (const name of ['processedOn', 'marking', 'summary'])
    if (Object.hasOwn(fields, name)) text(fields[name], name, true);
  if (fields.processedOn)
    requireValue(
      dateValid(fields.processedOn as string),
      'Укажите действительную дату обработки.',
    );
  for (const name of measurementNames)
    if (Object.hasOwn(fields, name) && fields[name] !== null) {
      finite(fields[name], name);
      requireValue(
        name === 'moisture'
          ? (fields[name] as number) <= 100
          : (fields[name] as number) > 0,
        'Некорректное измерение.',
      );
    }
  if (Object.hasOwn(fields, 'checks')) {
    const checks = record(fields.checks, 'Критерии');
    keys(
      checks,
      CRITERIA.map(item => item.id),
      'Критерии',
    );
    for (const criterion of CRITERIA) {
      const check = record(checks[criterion.id], criterion.title);
      keys(check, ['verdict', 'reasons', 'comment'], criterion.title);
      requireValue(
        ['pending', 'pass', 'fail'].includes(check.verdict as string),
        'Неизвестный результат проверки.',
      );
      requireValue(
        Array.isArray(check.reasons) &&
          check.reasons.every(
            reason =>
              typeof reason === 'string' && criterion.reasons.includes(reason),
          ),
        'Выберите причину из справочника критерия.',
      );
      requireValue(
        new Set(check.reasons).size === check.reasons.length,
        'Причины не должны повторяться.',
      );
      text(check.comment, 'Комментарий', true);
      requireValue(
        check.verdict !== 'pass' || check.reasons.length === 0,
        'Удалите причины несоответствия перед положительной оценкой.',
      );
    }
  }
  if (Object.hasOwn(fields, 'photos')) {
    requireValue(Array.isArray(fields.photos), 'Некорректный список фото.');
    requireValue(
      fields.photos.length <= 20,
      'К осмотру можно приложить не более 20 фото.',
    );
    for (const valuePhoto of fields.photos) {
      const photo = record(valuePhoto, 'Фото');
      keys(
        photo,
        ['fileName', 'uri', 'category', 'caption', 'capturedAt'],
        'Фото',
      );
      text(photo.fileName, 'Файл фото');
      requireValue(
        /^photo_[a-f0-9-]{16,64}\.jpg$/.test(photo.fileName),
        'Фото должно быть снято камерой приложения.',
      );
      text(photo.uri, 'Путь фото');
      requireValue(
        photo.uri.startsWith('file:///') &&
          photo.uri.endsWith(`/${photo.fileName}`) &&
          !/[\\%?#]/.test(photo.uri) &&
          !photo.uri.split('/').some(part => part === '.' || part === '..'),
        'Недопустимый путь фото.',
      );
      requireValue(
        CRITERIA.some(item => item.id === photo.category),
        'Выберите критерий для фото.',
      );
      text(photo.caption, 'Подпись фото', true);
      timestamp(photo.capturedAt, 'Съёмка фото');
    }
    requireValue(
      new Set(fields.photos.map(item => (item as RecordValue).fileName))
        .size === fields.photos.length,
      'Фото не должны повторяться.',
    );
  }
}

export function validateQualityCommand(
  value: unknown,
): asserts value is QualityCommand {
  const command = record(value, 'Команда контроля');
  switch (command.type) {
    case 'quality.start':
      keys(
        command,
        ['type', 'subjectKind', 'subjectKey', 'inspector'],
        'Команда контроля',
      );
      requireValue(
        command.subjectKind === 'job' || command.subjectKind === 'lot',
        'Выберите заказ или партию.',
      );
      text(command.subjectKey, 'Объект контроля');
      text(command.inspector, 'Инспектор');
      break;
    case 'quality.update':
      keys(command, ['type', 'inspectionKey', 'patch'], 'Команда контроля');
      text(command.inspectionKey, 'Осмотр');
      validateFields(command.patch, true);
      break;
    case 'quality.sign':
      keys(command, ['type', 'inspectionKey', 'decision'], 'Команда контроля');
      text(command.inspectionKey, 'Осмотр');
      requireValue(
        command.decision === 'released' || command.decision === 'hold',
        'Выберите допуск или задержку.',
      );
      break;
    default:
      throw new Error('Неизвестная операция контроля качества.');
  }
}

/** Checks every nested persisted field without requiring an old signed subject to remain current. */
export function validateInspection(
  value: unknown,
): asserts value is Inspection {
  const item = record(value, 'Осмотр');
  keys(
    item,
    [
      ...fieldNames,
      'key',
      'subjectKind',
      'subjectKey',
      'title',
      'reference',
      'inspector',
      'openedAt',
      'updatedAt',
      'profile',
      'subjectFingerprint',
      'status',
      'signedAt',
    ],
    'Осмотр',
  );
  const fields = Object.fromEntries(fieldNames.map(name => [name, item[name]]));
  validateFields(fields, false);
  for (const name of ['key', 'subjectKey', 'title', 'reference', 'inspector'])
    text(item[name], name);
  requireValue(
    item.subjectKind === 'job' || item.subjectKind === 'lot',
    'Неизвестный вид объекта осмотра.',
  );
  timestamp(item.openedAt, 'Начало осмотра');
  timestamp(item.updatedAt, 'Изменение осмотра');
  requireValue(
    Date.parse(item.openedAt) <= Date.parse(item.updatedAt),
    'Время изменения раньше создания осмотра.',
  );
  validateProfile(item.profile);
  const storedProfile = item.profile;
  const frozen = parseSubjectFingerprint(item.subjectFingerprint);
  requireValue(
    frozen.kind === item.subjectKind && frozen.key === item.subjectKey,
    'Состав осмотра относится к другому объекту.',
  );
  const expectedProfile = profileForLot(frozen.lots[0], frozen.kind === 'job');
  requireValue(
    (Object.keys(expectedProfile) as (keyof QualityProfile)[]).every(
      key => storedProfile[key] === expectedProfile[key],
    ),
    'Профиль осмотра не соответствует контрольному образцу.',
  );
  requireValue(
    ['draft', 'released', 'hold'].includes(item.status as string),
    'Неизвестное состояние осмотра.',
  );
  if (item.status === 'draft')
    requireValue(item.signedAt === null, 'Черновик не может иметь подпись.');
  else {
    timestamp(item.signedAt, 'Подпись');
    requireValue(
      item.signedAt === item.updatedAt,
      'Подписанный осмотр изменён после подписи.',
    );
    const inspection = value as Inspection;
    assertReportFits(toNativeReport(inspection));
    requireValue(
      inspectionCompletenessIssues(inspection).length === 0,
      'Подписанный осмотр не заполнен.',
    );
    if (item.status === 'released')
      requireValue(
        inspectionDeviationIssues(inspection).length === 0,
        'Допуск содержит несоответствия.',
      );
    else text(item.summary, 'Итоговое заключение задержки');
  }
}
