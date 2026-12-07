import { snapshotStore } from '../data/asyncStorageSnapshot';
import { WarehouseController } from '../data/controller';
import { LocalSyncSimulator } from '../data/simulator';
import { createSeed } from '../domain/seed';

export const simulator = new LocalSyncSimulator(
  snapshotStore('woodland.remote.v1'),
);
export const controller = new WarehouseController(
  snapshotStore('woodland.warehouse.v1'),
  simulator,
  createSeed,
);
