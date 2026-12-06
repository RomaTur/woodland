import type { DocumentCardProps } from './DocumentCard.types';

export function describeDocument({
  job,
  lot,
  last,
}: Pick<DocumentCardProps, 'job' | 'lot' | 'last'>) {
  const reference = job?.reference || lot?.sku;
  const title = job ? 'Заказ на отгрузку' : 'Партия материала';
  const rows = job
    ? job.lines.map(line => ({
        key: line.key,
        sku: line.sku,
        label: line.label,
        location: line.location,
        quantity: line.counted ? line.picked : line.requested,
      }))
    : lot
    ? [{ ...lot, quantity: lot.quantity }]
    : [];
  const quantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const picked =
    !!job && ['packing', 'ready', 'dispatched'].includes(job.stage);
  const status =
    last?.status === 'released'
      ? 'Допуск подписан'
      : last?.status === 'hold'
      ? 'Отгрузка задержана'
      : last
      ? 'Осмотр в работе'
      : 'Ожидает осмотра';
  const details = job
    ? [
        ['Получатель', job.recipient],
        ['Направление', job.destination],
        ['Срок отгрузки', job.due],
        ['Состав', `${rows.length} поз. · ${quantity} шт.`],
      ]
    : [
        ['Материал', lot?.label || ''],
        ['Порода', lot?.species || ''],
        ['Размер', lot?.size || ''],
        ['Ячейка', lot?.location || ''],
      ];
  return { reference, title, rows, quantity, picked, status, details };
}
