import React from 'react';
import { Alert } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Workspace } from '../src/app/navigation/Workspace';
import {
  useClearWarehouseError,
  useWarehouse,
  useWarehouseData,
} from '../src/state/warehouse/useWarehouse';
import { createSeed } from '../src/domain/seed';
import { execute } from '../src/domain/engine';
import { Command } from '../src/domain/types';

jest.mock('../src/state/warehouse/useWarehouse', () => ({
  useClearWarehouseError: jest.fn(),
  useWarehouse: jest.fn(),
  useWarehouseBusy: () => false,
  useWarehouseData: jest.fn(),
  useWarehouseError: () => '',
}));
jest.mock('../src/features/session/AuthGate', () => ({
  useInspector: () => ({ name: 'Демо инспектор', lock: jest.fn() }),
}));
jest.mock('../src/device/native', () => ({ device: {} }));
let tree: ReactTestRenderer;
let state = createSeed();
const clearError = jest.fn();
const control = (id: string, prop = 'onPress') =>
  tree.root
    .findAll(n => n.props.testID === id && typeof n.props[prop] === 'function')
    .at(-1)!;
const tap = async (id: string) =>
  act(async () => {
    await control(id).props.onPress();
  });

beforeEach(async () => {
  state = createSeed();
  (useWarehouseData as jest.Mock).mockImplementation(select => select(state));
  (useClearWarehouseError as jest.Mock).mockReturnValue(clearError);
  (useWarehouse as jest.Mock).mockImplementation(() => ({
    state,
    busy: false,
    run: async (command: Command) => {
      state = execute(state, command, {
        key: 'workspace-' + (state.revision + 1),
        at: '2026-01-10T12:00:00.000Z',
        expectedRevision: state.revision,
      });
      tree.update(<Workspace />);
      return true;
    },
  }));
  await act(async () => {
    tree = create(<Workspace />);
  });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.restoreAllMocks();
});

test('choosing the active section preserves draft protection for the next navigation', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await tap('inspect-job-101');
  await tap('document-start');
  await act(async () =>
    control('inspection-marking', 'onChangeText').props.onChangeText(
      'UNSAVED-DEMO',
    ),
  );
  await tap('app-menu');
  await tap('nav-quality');
  expect(alert).not.toHaveBeenCalled();
  expect(control('inspection-marking', 'onChangeText').props.value).toBe(
    'UNSAVED-DEMO',
  );
  await tap('app-menu');
  await tap('nav-stock');
  expect(alert).toHaveBeenCalledTimes(1);
  expect(control('inspection-marking', 'onChangeText').props.value).toBe(
    'UNSAVED-DEMO',
  );
  await act(async () =>
    alert.mock.calls[0][2]
      ?.find(button => button.style === 'destructive')
      ?.onPress?.(),
  );
  expect(
    tree.root.findAllByProps({ testID: 'inspection-marking' }),
  ).toHaveLength(0);
});

test('opening a document is read-only and starting its inspection creates one draft', async () => {
  await tap('inspect-job-101');
  expect(state.inspections).toHaveLength(0);
  expect(control('document-start')).toBeDefined();
  await tap('document-back');
  expect(state.inspections).toHaveLength(0);
  await tap('inspect-job-101');
  await tap('document-start');
  expect(state.inspections).toHaveLength(1);
  await tap('inspection-back');
  await tap('document-start');
  expect(state.inspections).toHaveLength(1);
  expect(control('inspection-marking', 'onChangeText')).toBeDefined();
});

test('finds a specific stock lot by code even when it shares an article', async () => {
  const original = state.stock.find(lot => lot.key === 'lot-tabletop-oak')!;
  state = execute(
    state,
    {
      type: 'receive',
      lot: { ...original, location: 'Г-04', quantity: 4 },
    },
    {
      key: 'stock-lot-test',
      at: '2026-01-10T12:00:00.000Z',
      expectedRevision: state.revision,
    },
  );
  const added = state.stock.at(-1)!;
  await tap('app-menu');
  await tap('nav-stock');
  const newLotId = `stock-${added.sku}-${added.key}`;
  expect(control(newLotId)).toBeDefined();

  await act(async () =>
    control('stock-search', 'onChangeText').props.onChangeText(added.key),
  );
  expect(control(`stock-${original.sku}-${original.key}`)).toBeUndefined();
  await tap(newLotId);
  expect(control('inventory-count', 'onChangeText').props.value).toBe('4');
});
