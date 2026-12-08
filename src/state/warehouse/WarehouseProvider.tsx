import React, { useEffect, useMemo } from 'react';
import { Provider, useSelector } from 'react-redux';
import { loadWarehouse } from './actions';
import type { WarehouseRuntime } from './runtime.types';
import {
  connectWarehouse,
  createWarehouseStore,
  type RootState,
} from './store';

interface WarehouseReadyProps {
  children: React.ReactNode;
  onLoadError: (message: string) => void;
}

interface WarehouseProviderProps extends WarehouseReadyProps {
  runtime: WarehouseRuntime;
}

const useWarehouseSelector = useSelector.withTypes<RootState>();

export function WarehouseProvider({
  children,
  onLoadError,
  runtime,
}: WarehouseProviderProps) {
  const store = useMemo(() => createWarehouseStore(runtime), [runtime]);
  useEffect(() => {
    const disconnect = connectWarehouse(store, runtime);
    store.dispatch(loadWarehouse());
    return disconnect;
  }, [store, runtime]);

  return (
    <Provider store={store}>
      <WarehouseReady onLoadError={onLoadError}>{children}</WarehouseReady>
    </Provider>
  );
}

function WarehouseReady({ children, onLoadError }: WarehouseReadyProps) {
  const ready = useWarehouseSelector(
    state => state.warehouse.snapshot !== null,
  );
  const loadError = useWarehouseSelector(state => state.warehouse.loadError);
  useEffect(() => {
    if (loadError) onLoadError(loadError);
  }, [loadError, onLoadError]);
  return ready ? children : null;
}
