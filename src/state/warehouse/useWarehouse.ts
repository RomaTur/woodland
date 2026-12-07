import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { Command } from '../../domain/types';
import { executeCommand, syncWarehouse } from './actions';
import { errorCleared } from './slice';
import type { AppDispatch, RootState } from './store';

const useWarehouseDispatch = useDispatch.withTypes<AppDispatch>();
const useWarehouseSelector = useSelector.withTypes<RootState>();

export function useWarehouse() {
  const { snapshot, pendingOperations, error } = useWarehouseSelector(
    s => s.warehouse,
  );
  const dispatch = useWarehouseDispatch();
  const clearError = useCallback(() => dispatch(errorCleared()), [dispatch]);
  const run = useCallback(
    async (command: Command) =>
      executeCommand.fulfilled.match(await dispatch(executeCommand(command))),
    [dispatch],
  );
  const sync = useCallback(async () => {
    await dispatch(syncWarehouse());
  }, [dispatch]);
  if (!snapshot) throw new Error('Warehouse data has not loaded');
  return {
    state: snapshot,
    busy: pendingOperations > 0,
    error,
    clearError,
    run,
    sync,
  };
}
