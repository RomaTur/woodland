import type { Command, Warehouse } from '../../domain/types';

export interface WarehouseRuntime {
  load(): Promise<Warehouse>;
  execute(command: Command): Promise<void>;
  sync(): Promise<void>;
  subscribe(listener: () => void): () => void;
  getSnapshot(): Warehouse;
}
