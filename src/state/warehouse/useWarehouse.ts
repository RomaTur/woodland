import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { Command, Warehouse } from '../../domain/types';
import { executeCommand, syncWarehouse } from './actions';
import { errorCleared } from './slice';
import type { AppDispatch, RootState } from './store';

const useWarehouseDispatch = useDispatch.withTypes<AppDispatch>();
const useWarehouseSelector = useSelector.withTypes<RootState>();

export function useWarehouseData<T>(select: (snapshot: Warehouse) => T): T {
  return useWarehouseSelector(({ warehouse: { snapshot } }) => {
    if (!snapshot) throw new Error('Warehouse data has not loaded');
    return select(snapshot);
  });
}

export function useWarehouseBusy() {
  return useWarehouseSelector(state => state.warehouse.pendingOperations > 0);
}

export function useWarehouseError() {
  return useWarehouseSelector(state => state.warehouse.error);
}

export function useClearWarehouseError() {
  const dispatch = useWarehouseDispatch();
  return useCallback(() => dispatch(errorCleared()), [dispatch]);
}

export function useWarehouseCommand() {
  const dispatch = useWarehouseDispatch();
  const busy = useWarehouseBusy();
  const run = useCallback(
    async (command: Command) =>
      executeCommand.fulfilled.match(await dispatch(executeCommand(command))),
    [dispatch],
  );
  return { busy, run };
}

export function useWarehouseSync() {
  const dispatch = useWarehouseDispatch();
  return useCallback(async () => {
    await dispatch(syncWarehouse());
  }, [dispatch]);
}

export function useWarehouse() {
  const state = useWarehouseData(snapshot => snapshot);
  const { busy, run } = useWarehouseCommand();
  return { state, busy, run };
}
