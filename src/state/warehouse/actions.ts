import { createAsyncThunk } from '@reduxjs/toolkit';
import type { Command } from '../../domain/types';
import type { WarehouseRuntime } from './runtime.types';

const createWarehouseThunk = createAsyncThunk.withTypes<{
  extra: WarehouseRuntime;
  rejectValue: string;
}>();

export const loadWarehouse = createWarehouseThunk(
  'warehouse/load',
  async (_, { extra, rejectWithValue }) => {
    try {
      return await extra.load();
    } catch (error) {
      return rejectWithValue(errorMessage(error, 'Не удалось открыть данные'));
    }
  },
);

export const executeCommand = createWarehouseThunk(
  'warehouse/execute',
  async (command: Command, { extra, rejectWithValue }) => {
    try {
      await extra.execute(command);
    } catch (error) {
      return rejectWithValue(
        errorMessage(error, 'Не удалось сохранить изменение'),
      );
    }
  },
);

export const syncWarehouse = createWarehouseThunk(
  'warehouse/sync',
  async (_, { extra, rejectWithValue }) => {
    try {
      await extra.sync();
    } catch (error) {
      return rejectWithValue(errorMessage(error, 'Обмен прерван'));
    }
  },
);

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message || fallback : fallback;
}
