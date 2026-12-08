import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { execute } from '../src/domain/engine';
import { createSeed } from '../src/domain/seed';
import type { Warehouse } from '../src/domain/types';
import { Quality } from '../src/features/quality/QualityScreen';
import { DocumentCard } from '../src/features/quality/components/DocumentCard';
import { useWarehouse } from '../src/state/warehouse/useWarehouse';

jest.mock('../src/state/warehouse/useWarehouse', () => ({
  useWarehouse: jest.fn(),
}));
jest.mock('../src/features/session/AuthGate', () => ({
  useInspector: () => ({ name: 'Демо' }),
}));

let tree: ReactTestRenderer;
const run = jest.fn();
const onDirty = jest.fn();

async function render(state: Warehouse = createSeed()) {
  (useWarehouse as jest.Mock).mockReturnValue({ state, busy: false, run });
  await act(async () => {
    tree = create(<Quality onDirty={onDirty} />);
  });
}

function control(id: string, action: string) {
  const nodes = tree.root.findAll(
    node =>
      node.props.testID === id && typeof node.props[action] === 'function',
  );
  expect(nodes.length).toBeGreaterThan(0);
  return nodes.at(-1)!;
}

const tap = (id: string) =>
  act(async () => control(id, 'onPress').props.onPress());
const type = (id: string, value: string) =>
  act(async () => control(id, 'onChangeText').props.onChangeText(value));
const scan = (value: string) => type('quality-scan-input', value);
const feedback = () =>
  tree.root.findByProps({ testID: 'quality-scan-feedback' }).props.children;

beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await act(async () => tree?.unmount());
});

test('a lot scan from the orders tab offers the matching card without starting an inspection', async () => {
  await render();
  await type('quality-search', 'WL-102');
  await tap('quality-scan-open');
  await scan('  raw-oak-50\r\n');
  await scan('\n');
  expect(feedback()).toMatch(/код относится к партии/i);
  expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);
  await tap('quality-scan-open-match');

  expect(tree.root.findByType(DocumentCard).props.lot.key).toBe('lot-oak-raw');
  expect(run).not.toHaveBeenCalled();
  expect(onDirty).not.toHaveBeenCalled();
  await tap('document-back');
  expect(
    control('quality-lots', 'onPress').props.accessibilityState.selected,
  ).toBe(true);
});

test('Enter opens the exact order from history even when its query hides the order', async () => {
  await render();
  await tap('quality-history');
  await type('history-search', 'Другое');
  await tap('quality-scan-open');
  await scan('WL-10');
  await act(async () => {
    control('quality-scan-input', 'onSubmitEditing').props.onSubmitEditing({
      nativeEvent: { text: 'WL-102' },
    });
  });

  expect(tree.root.findByType(DocumentCard).props.job.key).toBe('job-102');
  expect(run).not.toHaveBeenCalled();
  await tap('document-back');
  expect(
    control('quality-jobs', 'onPress').props.accessibilityState.selected,
  ).toBe(true);
  await tap('quality-history');
  expect(control('history-search', 'onChangeText').props.value).toBe('Другое');
});

test('an unknown code gives feedback and leaves the typed search intact', async () => {
  await render();
  await type('quality-search', 'WL-103');
  await tap('quality-scan-open');
  await scan('WL-10');
  await tap('quality-scan-submit');

  expect(feedback()).toMatch(/не найден/i);
  expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);
  expect(run).not.toHaveBeenCalled();
  await tap('quality-scan-close');
  expect(control('quality-search', 'onChangeText').props.value).toBe('WL-103');
  expect(control('inspect-job-103', 'onPress')).toBeDefined();
});

test('matching an inactive document explains why it cannot open in the register', async () => {
  const state = createSeed();
  state.jobs[0].stage = 'dispatched';
  state.stock[0].quantity = 0;
  await render(state);
  await tap('quality-scan-open');
  await scan('WL-101\n');
  expect(feedback()).toMatch(/отгружен/i);
  await scan('lot-oak-raw\r');
  expect(feedback()).toMatch(/нет остатка/i);

  expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);
  expect(run).not.toHaveBeenCalled();
});

test('confirming a match checks that the document is still available', async () => {
  const state = createSeed();
  await render(state);
  await tap('quality-scan-open');
  await scan('RAW-OAK-50\n');

  const updated = {
    ...state,
    stock: state.stock.map((lot, i) =>
      i === 0 ? { ...lot, quantity: 0 } : lot,
    ),
  };
  (useWarehouse as jest.Mock).mockReturnValue({
    state: updated,
    busy: false,
    run,
  });
  await act(async () => tree.update(<Quality onDirty={onDirty} />));
  await tap('quality-scan-open-match');

  expect(feedback()).toMatch(/нет остатка/i);
  expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);
  expect(run).not.toHaveBeenCalled();
});

test('an ambiguous SKU waits for an exact lot code instead of opening the first match', async () => {
  const state = createSeed();
  state.stock.push({
    ...state.stock[0],
    key: 'lot-oak-raw-2',
    location: 'С-07',
  });
  await render(state);
  await tap('quality-lots');
  await tap('quality-scan-open');
  await scan('RAW-OAK-50\n');
  expect(feedback()).toMatch(/нескольк/i);
  expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);

  await scan('lot-oak-raw-2\n');
  expect(tree.root.findByType(DocumentCard).props.lot.key).toBe(
    'lot-oak-raw-2',
  );
  expect(run).not.toHaveBeenCalled();
});

test.each(['lot-oak-raw', 'lot-scan-receipt'])(
  'a received SKU colliding with another lot key lets the operator select %s',
  async key => {
    await render(receive('lot-oak-raw'));
    await tap('quality-lots');
    await tap('quality-scan-open');
    await scan('LOT-OAK-RAW\n');

    expect(feedback()).toMatch(/нескольк/i);
    expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);
    await tap(`quality-scan-candidate-lot-${key}`);

    expect(tree.root.findByType(DocumentCard).props.lot.key).toBe(key);
    expect(run).not.toHaveBeenCalled();
  },
);

test('one lot matching both its key and SKU opens directly', async () => {
  await render(receive('lot-scan-receipt'));
  await tap('quality-lots');
  await tap('quality-scan-open');
  await scan('LOT-SCAN-RECEIPT\n');

  expect(tree.root.findByType(DocumentCard).props.lot.key).toBe(
    'lot-scan-receipt',
  );
  expect(run).not.toHaveBeenCalled();
});

test('a malformed scanner frame gives feedback without opening a document', async () => {
  await render();
  await tap('quality-scan-open');
  await scan('WL-101\t\r');

  expect(feedback()).toMatch(/формат/i);
  expect(tree.root.findAllByType(DocumentCard)).toHaveLength(0);
  expect(run).not.toHaveBeenCalled();
});

function receive(sku: string) {
  return execute(
    createSeed(),
    {
      type: 'receive',
      lot: {
        sku,
        label: 'Берёзовая доска',
        kind: 'raw',
        species: 'Берёза',
        size: '25 × 150 × 2000 мм',
        location: 'С-09',
        quantity: 8,
      },
    },
    {
      key: 'scan-receipt',
      at: '2026-11-16T09:00:00.000Z',
      expectedRevision: 0,
    },
  );
}
