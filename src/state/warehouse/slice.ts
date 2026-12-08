import { createSlice, isAnyOf, type PayloadAction } from '@reduxjs/toolkit';
import type { Warehouse } from '../../domain/types';
import { executeCommand, loadWarehouse, syncWarehouse } from './actions';

type WarehouseState = {
  snapshot: Warehouse | null;
  pendingOperations: number;
  loadError: string;
  error: string;
};
const initialState: WarehouseState = {
  snapshot: null,
  pendingOperations: 0,
  loadError: '',
  error: '',
};

const warehouseSlice = createSlice({
  name: 'warehouse',
  initialState,
  reducers: {
    snapshotSaved(state, action: PayloadAction<Warehouse>) {
      state.snapshot = action.payload;
    },
    errorCleared(state) {
      state.error = '';
    },
  },
  extraReducers(builder) {
    builder
      .addCase(loadWarehouse.fulfilled, (state, action) => {
        state.snapshot = action.payload;
        state.loadError = '';
      })
      .addCase(loadWarehouse.rejected, (state, action) => {
        state.loadError = action.payload ?? 'Не удалось открыть данные';
      })
      .addMatcher(
        isAnyOf(executeCommand.pending, syncWarehouse.pending),
        state => {
          state.pendingOperations++;
          state.error = '';
        },
      )
      .addMatcher(
        isAnyOf(executeCommand.fulfilled, syncWarehouse.fulfilled),
        state => {
          state.pendingOperations--;
        },
      )
      .addMatcher(
        isAnyOf(executeCommand.rejected, syncWarehouse.rejected),
        (state, action) => {
          state.pendingOperations--;
          state.error = action.payload ?? 'Не удалось выполнить операцию';
        },
      );
  },
});

export const { errorCleared, snapshotSaved } = warehouseSlice.actions;
export const warehouseReducer = warehouseSlice.reducer;
