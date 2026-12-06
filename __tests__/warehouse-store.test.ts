import {
  executeCommand,
  loadWarehouse,
  syncWarehouse,
} from '../src/state/warehouse/actions';
import type { WarehouseRuntime } from '../src/state/warehouse/runtime.types';
import {
  connectWarehouse,
  createWarehouseStore,
} from '../src/state/warehouse/store';

import { createSeed } from '../src/domain/seed';

test('screens receive saved snapshots and stay busy until all outstanding operations settle', async () => {
  const seed = createSeed();
  const saved = { ...seed, revision: seed.revision + 1 };
  let current = seed;
  let notify = () => {};
  let finishSync = () => {};
  const unsubscribe = jest.fn();
  const runtime: WarehouseRuntime = {
    load: async () => seed,
    getSnapshot: () => current,
    subscribe: listener => {
      notify = listener;
      return unsubscribe;
    },
    execute: async () => {
      current = saved;
      notify();
    },
    sync: () => new Promise<void>(resolve => (finishSync = resolve)),
  };
  const store = createWarehouseStore(runtime);
  const disconnect = connectWarehouse(store, runtime);
  await store.dispatch(loadWarehouse());
  expect(store.getState().warehouse.snapshot).toBe(seed);

  const exchange = store.dispatch(syncWarehouse());
  const edit = store.dispatch(
    executeCommand({ type: 'begin', jobKey: seed.jobs[0].key }),
  );
  expect(store.getState().warehouse.pendingOperations).toBe(2);
  await edit;
  expect(store.getState().warehouse.snapshot).toBe(saved);
  expect(store.getState().warehouse.pendingOperations).toBe(1);
  finishSync();
  await exchange;
  expect(store.getState().warehouse.pendingOperations).toBe(0);
  disconnect();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});

test('a failed write keeps the persisted snapshot and releases the busy state', async () => {
  const seed = createSeed();
  const runtime: WarehouseRuntime = {
    load: async () => seed,
    getSnapshot: () => seed,
    subscribe: () => () => {},
    execute: async () => {
      throw new Error('Запись недоступна');
    },
    sync: async () => {},
  };
  const store = createWarehouseStore(runtime);
  await store.dispatch(loadWarehouse());

  const result = await store.dispatch(
    executeCommand({ type: 'begin', jobKey: seed.jobs[0].key }),
  );

  expect(executeCommand.rejected.match(result)).toBe(true);
  expect(store.getState().warehouse.snapshot).toBe(seed);
  expect(store.getState().warehouse.pendingOperations).toBe(0);
  expect(store.getState().warehouse.error).toBe('Запись недоступна');
});
