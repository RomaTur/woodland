import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Tag, styles } from '../../../shared/ui';
import { doc } from './DocumentCard.styles';
import { describeDocument } from './documentCardData';
import type { DocumentCardProps } from './DocumentCard.types';

/** A document overview precedes the focused inspection workspace. */
export function DocumentCard({
  job,
  lot,
  last,
  busy,
  onBack,
  onStart,
  onReport,
}: DocumentCardProps) {
  const { reference, title, rows, quantity, picked, status, details } =
    describeDocument({ job, lot, last });
  return (
    <View style={doc.screen}>
      <ScrollView testID="workspace-scroll" contentContainerStyle={doc.content}>
        <View style={doc.passport}>
          <View style={styles.spread}>
            <Text style={doc.title}>
              {title} <Text style={doc.reference}>{reference}</Text>
            </Text>
            <View style={doc.documentActions}>
              <Tag
                tone={
                  last?.status === 'hold'
                    ? 'danger'
                    : last
                    ? 'positive'
                    : 'neutral'
                }
              >
                {status}
              </Tag>
              <Button secondary testID="document-back" onPress={onBack}>
                К документам
              </Button>
            </View>
          </View>
          <View style={doc.details}>
            {details.map(([label, value]) => (
              <View key={label} style={doc.detail}>
                <Text style={doc.label}>{label}</Text>
                <Text style={doc.value}>{value}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={doc.process}>
          <View style={[doc.processItem, doc.processReady]}>
            <Text style={doc.processTitle}>
              {job ? 'Комплектация' : 'Учёт партии'}
            </Text>
            <Text style={styles.muted}>
              {job
                ? picked
                  ? 'Количество подтверждено складом'
                  : 'Количество по заданию'
                : 'Материал зарегистрирован на складе'}
            </Text>
            <Text style={doc.processState}>{quantity} шт. в документе</Text>
          </View>
          <View style={[doc.processItem, doc.activeProcess]}>
            <Text style={doc.processTitle}>Контроль качества</Text>
            <Text style={styles.muted}>
              Осмотр, измерения, фото и заключение
            </Text>
            <Button testID="document-start" disabled={busy} onPress={onStart}>
              {last?.status === 'draft' ? 'Продолжить осмотр' : 'Начать осмотр'}
            </Button>
          </View>
          <View style={[doc.processItem, !last && doc.processWaiting]}>
            <Text style={doc.processTitle}>Заключение</Text>
            <Text style={styles.muted}>
              {last
                ? 'Сохранённая проверка и PDF'
                : 'Появится после проверки продукции'}
            </Text>
            {last ? (
              <Button
                secondary
                testID="document-report"
                disabled={busy}
                onPress={onReport}
              >
                Открыть проверку
              </Button>
            ) : (
              <Text style={doc.processState}>Ожидает проверки</Text>
            )}
          </View>
        </View>
        <View style={doc.table}>
          <View style={doc.tableTitle}>
            <Text style={styles.heading}>Продукция к осмотру</Text>
            <Text style={styles.muted}>
              Измерения — для первого артикула, количество — для задания.
            </Text>
          </View>
          <View style={doc.tableHeader}>
            <Text style={[doc.label, doc.sku]}>Артикул</Text>
            <Text style={[doc.label, doc.product]}>Наименование</Text>
            <Text style={[doc.label, doc.location]}>Ячейка</Text>
            <Text style={[doc.label, doc.count]}>Кол-во</Text>
          </View>
          {rows.map((row, index) => (
            <View key={row.key} style={doc.tableRow}>
              <Text style={[styles.text, doc.sku]}>{row.sku}</Text>
              <View style={doc.product}>
                <Text style={styles.text}>{row.label}</Text>
                {index === 0 && (
                  <Text style={doc.sample}>
                    Контрольный образец для измерений
                  </Text>
                )}
              </View>
              <Text style={[styles.text, doc.location]}>{row.location}</Text>
              <Text style={[styles.text, doc.count]}>{row.quantity} шт.</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
