import React, { useCallback, useMemo } from 'react';
import {
  FlatList,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
} from 'react-native';
import type { Inspection } from '../../../domain/quality/types';
import { Button, Field, Tag, palette, styles } from '../../../shared/ui';
import { Icon } from '../../../shared/ui/Icon';
import type { RegisterRow } from '../register';
import { list } from './QualityRegister.styles';
import type { QualityRegisterProps } from './QualityRegister.types';
import { RegisterScanner } from './RegisterScanner';

export function QualityRegister({
  kind,
  history,
  query,
  rows,
  total,
  busy,
  scanner,
  onTabChange,
  onQueryChange,
  onDocument,
  onReport,
  onMore,
}: QualityRegisterProps) {
  const wide = useWindowDimensions().width >= 840;
  // The title scrolls away, so the sticky columns need their own list cell.
  const tableHeader = wide && rows.length > 0;
  const items = useMemo(
    () => (tableHeader ? [null, ...rows] : rows),
    [rows, tableHeader],
  );
  const renderItem = useCallback(
    ({ item: row }: ListRenderItemInfo<RegisterRow | null>) => {
      if (row === null) {
        return (
          <View style={list.tableHeader}>
            <View style={list.grid}>
              <Text style={[styles.muted, list.reference]}>Документ</Text>
              <Text style={[styles.muted, list.status]}>Статус</Text>
              <Text style={[styles.muted, list.description]}>
                {history
                  ? 'Объект / инспектор'
                  : kind === 'job'
                  ? 'Получатель / продукция'
                  : 'Материал'}
              </Text>
              <Text style={[styles.muted, list.quantity]}>Штук</Text>
              <View style={list.rowEnd} />
            </View>
          </View>
        );
      }
      const status = row.last ? statusName(row.last) : 'Ожидает';
      return (
        <View style={list.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${row.reference}. ${row.title}. ${row.detail}. ${status}. ${row.count} шт.`}
            accessibilityState={{ disabled: busy }}
            testID={(history ? 'history-' : 'inspect-') + row.key}
            disabled={busy}
            onPress={() => (history ? onReport(row.key) : onDocument(row.key))}
            style={({ pressed }) => [
              list.grid,
              list.record,
              !wide && list.recordCompact,
              pressed && list.recordPressed,
            ]}
          >
            <Text style={[list.recordNumber, wide && list.reference]}>
              {row.reference}
            </Text>
            <View style={wide && list.status}>
              <Tag
                tone={
                  row.last?.status === 'hold'
                    ? 'danger'
                    : row.last
                    ? 'positive'
                    : 'neutral'
                }
              >
                {status}
              </Tag>
            </View>
            <View style={[list.description, !wide && list.descriptionCompact]}>
              <Text style={list.recordText} numberOfLines={2}>
                {row.title}
              </Text>
              <Text
                numberOfLines={history ? undefined : 1}
                style={styles.muted}
              >
                {row.detail}
              </Text>
            </View>
            <Text style={[list.recordText, list.quantity]}>
              {row.count}
              {wide ? '' : ' шт.'}
            </Text>
            <View style={list.rowEnd}>
              <Icon name="chevron-right" size={18} color={palette.accent} />
            </View>
          </Pressable>
          {!history && row.last && (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              testID={'report-' + row.key}
              onPress={() => row.last && onReport(row.last.key)}
              style={({ pressed }) => [
                list.reportLink,
                pressed && list.recordPressed,
              ]}
            >
              <Text style={list.partitionText}>
                {row.last.status === 'draft'
                  ? 'Открыть черновик'
                  : 'Открыть заключение'}
              </Text>
            </Pressable>
          )}
        </View>
      );
    },
    [busy, history, kind, onDocument, onReport, wide],
  );
  return (
    <View style={list.screen}>
      <View style={list.toolbar}>
        <View style={list.partitions} accessibilityRole="tablist">
          {(
            [
              ['job', 'Заказы', !history && kind === 'job'],
              ['lot', 'Партии', !history && kind === 'lot'],
              ['history', 'История', history],
            ] as const
          ).map(([key, label, active]) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              testID={
                'quality-' +
                (key === 'job' ? 'jobs' : key === 'lot' ? 'lots' : key)
              }
              style={({ pressed }) => [
                list.partition,
                (active || pressed) && list.activePartition,
              ]}
              onPress={() => onTabChange(key)}
            >
              <Text style={[list.partitionText, active && list.activeText]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={[list.search, !wide && list.searchCompact]}>
          <Field
            testID={history ? 'history-search' : 'quality-search'}
            label={history ? 'Поиск в истории' : 'Номер документа или название'}
            placeholder={
              history ? 'Документ или инспектор' : 'Например, WL-101'
            }
            value={query}
            onChangeText={onQueryChange}
          />
        </View>
        {scanner && (
          <RegisterScanner
            actions={scanner}
            disabled={busy}
            expectedKind={history ? undefined : kind}
          />
        )}
      </View>
      <FlatList
        testID="workspace-scroll"
        data={items}
        renderItem={renderItem}
        keyExtractor={item => (item ? 'record-' + item.key : 'table-header')}
        stickyHeaderIndices={tableHeader ? [1] : undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={list.content}
        ListHeaderComponent={
          <View style={list.listTitle}>
            <Text accessibilityRole="header" style={styles.heading}>
              {history
                ? 'История осмотров'
                : kind === 'job'
                ? 'Заказы к осмотру'
                : 'Партии материалов'}
            </Text>
            <Text style={styles.muted}>{total} в списке</Text>
          </View>
        }
        ListFooterComponent={
          history && total > rows.length ? (
            <Button secondary testID="history-more" onPress={onMore}>
              Ещё отчёты
            </Button>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={list.empty}>
            <Text style={styles.heading}>
              {history && !query ? 'Отчётов пока нет' : 'Ничего не найдено'}
            </Text>
            <Text style={styles.muted}>
              {history && !query
                ? 'Здесь появятся сохранённые осмотры.'
                : 'Проверьте номер или измените запрос.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}
function statusName(item: Inspection) {
  return item.status === 'draft'
    ? 'В работе'
    : item.status === 'released'
    ? 'Допуск'
    : 'Задержка';
}
