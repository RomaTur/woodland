import { configureStore } from '@reduxjs/toolkit';
import type { WarehouseRuntime } from './runtime.types';
import { snapshotSaved, warehouseReducer } from './slice';

export function createWarehouseStore(runtime: WarehouseRuntime) {
  return configureStore({
    reducer: { warehouse: warehouseReducer },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware({ thunk: { extraArgument: runtime } }),
  });
}

export type WarehouseStore = ReturnType<typeof createWarehouseStore>;
export type RootState = ReturnType<WarehouseStore['getState']>;
export type AppDispatch = WarehouseStore['dispatch'];

/** The controller emits only after the durable write succeeds. */
export function connectWarehouse(
  store: WarehouseStore,
  runtime: WarehouseRuntime,
) {
  return runtime.subscribe(() => {
    store.dispatch(snapshotSaved(runtime.getSnapshot()));
  });
}
